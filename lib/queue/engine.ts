import { Prisma, ServiceTypeCode, TicketStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { QueueEngineError } from "@/lib/queue/errors";
import { publishQueueEvent } from "@/lib/queue/events";

const JAKARTA_TZ = "Asia/Jakarta";

function getJakartaDateKey(now = new Date()): Date {
  const dateString = new Intl.DateTimeFormat("en-CA", {
    timeZone: JAKARTA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  return new Date(`${dateString}T00:00:00.000Z`);
}

export function getQueueDateRange(dateInput?: string) {
  const dateKey = dateInput ? new Date(`${dateInput}T00:00:00.000Z`) : getJakartaDateKey();

  if (Number.isNaN(dateKey.getTime())) {
    throw new QueueEngineError("STATE_CONFLICT", "Format tanggal tidak valid.");
  }

  return {
    start: dateKey,
    end: new Date(dateKey.getTime() + 24 * 60 * 60 * 1000),
    date: dateKey.toISOString().slice(0, 10),
  };
}

function ticketPrefix(serviceTypeCode: ServiceTypeCode): string {
  return serviceTypeCode === ServiceTypeCode.TELLER ? "A" : "B";
}

function formatTicketNo(serviceTypeCode: ServiceTypeCode, queueNumber: number): string {
  return `${ticketPrefix(serviceTypeCode)}${queueNumber.toString().padStart(3, "0")}`;
}

export async function issueQueueTicket(serviceTypeCode: ServiceTypeCode, clientRequestId?: string) {
  let result;

  try {
    result = await prisma.$transaction(
      async (tx) => {
        if (clientRequestId) {
          const existingTicket = await tx.queueTicket.findUnique({
            where: { clientRequestId },
          });

          if (existingTicket) {
            return { ticket: existingTicket, reused: true };
          }
        }

        const serviceType = await tx.serviceType.findUnique({
          where: { code: serviceTypeCode },
        });

        if (!serviceType) {
          throw new QueueEngineError("SERVICE_TYPE_NOT_FOUND", "Jenis layanan tidak ditemukan.");
        }

        if (!serviceType.isActive) {
          throw new QueueEngineError("SERVICE_TYPE_INACTIVE", "Jenis layanan sedang tidak aktif.");
        }

        const dateKey = getJakartaDateKey();
        const sequence = await tx.dailySequence.upsert({
          where: {
            dateKey_serviceTypeId: {
              dateKey,
              serviceTypeId: serviceType.id,
            },
          },
          update: {
            lastNumber: { increment: 1 },
          },
          create: {
            dateKey,
            serviceTypeId: serviceType.id,
            lastNumber: 1,
          },
        });

        const ticketNo = formatTicketNo(serviceTypeCode, sequence.lastNumber);
        const ticket = await tx.queueTicket.create({
          data: {
            ticketNo,
            ticketDate: dateKey,
            queueNumber: sequence.lastNumber,
            serviceTypeId: serviceType.id,
            status: TicketStatus.WAITING,
            clientRequestId,
            issuedAt: new Date(),
          },
        });

        return { ticket, reused: false };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
  } catch (error) {
    if (clientRequestId && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const ticket = await prisma.queueTicket.findUnique({ where: { clientRequestId } });

      if (ticket) {
        return { ticket, reused: true };
      }
    }

    throw error;
  }

  if (!result.reused) {
    publishQueueEvent("ticket.created", {
      ticketId: result.ticket.id,
      ticketNo: result.ticket.ticketNo,
      serviceTypeCode,
      status: result.ticket.status,
    });
  }

  return result;
}

export async function callNextQueueTicket(counterId: string) {
  const ticket = await prisma.$transaction(
    async (tx) => {
      const counter = await tx.counter.findUnique({
        where: { id: counterId },
      });

      if (!counter) {
        throw new QueueEngineError("COUNTER_NOT_FOUND", "Loket tidak ditemukan.");
      }

      if (!counter.isOpen) {
        throw new QueueEngineError("COUNTER_CLOSED", "Loket sedang ditutup.");
      }

      const activeTicket = await tx.queueTicket.findFirst({
        where: {
          counterId,
          status: { in: [TicketStatus.CALLED, TicketStatus.SERVING] },
        },
      });

      if (activeTicket) {
        throw new QueueEngineError(
          "STATE_CONFLICT",
          "Selesaikan atau skip tiket aktif sebelum memanggil tiket berikutnya."
        );
      }

      const nextTicket = await tx.queueTicket.findFirst({
        where: {
          serviceTypeId: counter.serviceTypeId,
          status: TicketStatus.WAITING,
        },
        orderBy: [{ issuedAt: "asc" }, { queueNumber: "asc" }],
      });

      if (!nextTicket) {
        return null;
      }

      const calledTicket = await tx.queueTicket.update({
        where: { id: nextTicket.id },
        data: {
          status: TicketStatus.CALLED,
          calledAt: new Date(),
          counterId,
        },
      });

      await tx.counter.update({
        where: { id: counterId },
        data: {
          currentTicketId: calledTicket.id,
        },
      });

      return calledTicket;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );

  if (ticket) {
    publishQueueEvent("ticket.called", {
      ticketId: ticket.id,
      ticketNo: ticket.ticketNo,
      counterId,
      status: ticket.status,
    });
  }

  return ticket;
}

export async function startQueueService(ticketId: string, counterId: string) {
  const ticket = await prisma.queueTicket.findUnique({
    where: { id: ticketId },
  });

  if (!ticket) {
    throw new QueueEngineError("QUEUE_TICKET_NOT_FOUND", "Tiket antrian tidak ditemukan.");
  }

  if (ticket.status !== TicketStatus.CALLED || ticket.counterId !== counterId) {
    throw new QueueEngineError("STATE_CONFLICT", "Tiket tidak bisa masuk ke status SERVING.");
  }

  const updatedTicket = await prisma.queueTicket.update({
    where: { id: ticketId },
    data: {
      status: TicketStatus.SERVING,
      serviceStartedAt: new Date(),
    },
  });

  publishQueueEvent("ticket.serving", {
    ticketId: updatedTicket.id,
    ticketNo: updatedTicket.ticketNo,
    counterId,
    status: updatedTicket.status,
  });

  return updatedTicket;
}

export async function completeQueueService(ticketId: string, counterId: string) {
  const ticket = await prisma.$transaction(async (tx) => {
    const ticket = await tx.queueTicket.findUnique({
      where: { id: ticketId },
    });

    if (!ticket) {
      throw new QueueEngineError("QUEUE_TICKET_NOT_FOUND", "Tiket antrian tidak ditemukan.");
    }

    if (ticket.status !== TicketStatus.SERVING || ticket.counterId !== counterId) {
      throw new QueueEngineError("STATE_CONFLICT", "Tiket tidak bisa ditandai selesai.");
    }

    const doneTicket = await tx.queueTicket.update({
      where: { id: ticketId },
      data: {
        status: TicketStatus.DONE,
        serviceEndedAt: new Date(),
      },
    });

    await tx.counter.update({
      where: { id: counterId },
      data: {
        currentTicketId: null,
      },
    });

    return doneTicket;
  });

  publishQueueEvent("ticket.done", {
    ticketId: ticket.id,
    ticketNo: ticket.ticketNo,
    counterId,
    status: ticket.status,
  });

  return ticket;
}

export async function skipQueueTicket(ticketId: string, counterId: string) {
  const ticket = await prisma.$transaction(async (tx) => {
    const ticket = await tx.queueTicket.findUnique({
      where: { id: ticketId },
    });

    if (!ticket) {
      throw new QueueEngineError("QUEUE_TICKET_NOT_FOUND", "Tiket antrian tidak ditemukan.");
    }

    if (ticket.status !== TicketStatus.CALLED || ticket.counterId !== counterId) {
      throw new QueueEngineError("STATE_CONFLICT", "Tiket hanya bisa diskip saat status CALLED.");
    }

    const skippedTicket = await tx.queueTicket.update({
      where: { id: ticketId },
      data: {
        status: TicketStatus.SKIPPED,
        serviceEndedAt: new Date(),
      },
    });

    await tx.counter.update({
      where: { id: counterId },
      data: {
        currentTicketId: null,
      },
    });

    return skippedTicket;
  });

  publishQueueEvent("ticket.skipped", {
    ticketId: ticket.id,
    ticketNo: ticket.ticketNo,
    counterId,
    status: ticket.status,
  });

  return ticket;
}

export async function getQueuePosition(ticketId: string) {
  const ticket = await prisma.queueTicket.findUnique({
    where: { id: ticketId },
  });

  if (!ticket) {
    throw new QueueEngineError("QUEUE_TICKET_NOT_FOUND", "Tiket antrian tidak ditemukan.");
  }

  if (ticket.status !== TicketStatus.WAITING) {
    return {
      ticketId: ticket.id,
      ticketNo: ticket.ticketNo,
      status: ticket.status,
      queuePosition: 0,
    };
  }

  const aheadCount = await prisma.queueTicket.count({
    where: {
      serviceTypeId: ticket.serviceTypeId,
      status: TicketStatus.WAITING,
      OR: [
        {
          issuedAt: { lt: ticket.issuedAt },
        },
        {
          issuedAt: ticket.issuedAt,
          queueNumber: { lt: ticket.queueNumber },
        },
      ],
    },
  });

  return {
    ticketId: ticket.id,
    ticketNo: ticket.ticketNo,
    status: ticket.status,
    queuePosition: aheadCount + 1,
  };
}

export async function getCurrentCalledTicket(serviceTypeCode: ServiceTypeCode) {
  const active = await prisma.counter.findFirst({
    where: {
      isOpen: true,
      serviceType: { code: serviceTypeCode },
      currentTicket: {
        status: { in: [TicketStatus.CALLED, TicketStatus.SERVING] },
      },
    },
    include: {
      currentTicket: true,
    },
    orderBy: { updatedAt: "desc" },
  });

  if (!active?.currentTicket) {
    return null;
  }

  return {
    counterId: active.id,
    counterCode: active.code,
    ticketId: active.currentTicket.id,
    ticketNo: active.currentTicket.ticketNo,
    status: active.currentTicket.status,
  };
}

export async function getWaitingCount(serviceTypeCode: ServiceTypeCode) {
  const serviceType = await prisma.serviceType.findUnique({
    where: { code: serviceTypeCode },
    select: { id: true },
  });

  if (!serviceType) {
    throw new QueueEngineError("SERVICE_TYPE_NOT_FOUND", "Jenis layanan tidak ditemukan.");
  }

  return prisma.queueTicket.count({
    where: {
      serviceTypeId: serviceType.id,
      status: TicketStatus.WAITING,
    },
  });
}

export async function getServiceQueueStatus(serviceTypeCode: ServiceTypeCode) {
  const [currentlyCalled, waitingCount] = await Promise.all([
    getCurrentCalledTicket(serviceTypeCode),
    getWaitingCount(serviceTypeCode),
  ]);

  return {
    serviceTypeCode,
    currentlyCalled,
    waitingCount,
  };
}

export async function getStaffQueues(counterId: string) {
  const counter = await prisma.counter.findUnique({
    where: { id: counterId },
    include: { serviceType: true, currentTicket: true },
  });

  if (!counter) {
    throw new QueueEngineError("COUNTER_NOT_FOUND", "Loket tidak ditemukan.");
  }

  const { start, end } = getQueueDateRange();
  const [waiting, active, doneToday, skippedToday] = await Promise.all([
    prisma.queueTicket.findMany({
      where: {
        serviceTypeId: counter.serviceTypeId,
        status: TicketStatus.WAITING,
      },
      orderBy: [{ issuedAt: "asc" }, { queueNumber: "asc" }],
      take: 20,
    }),
    prisma.queueTicket.findMany({
      where: {
        counterId,
        status: { in: [TicketStatus.CALLED, TicketStatus.SERVING] },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.queueTicket.findMany({
      where: {
        counterId,
        status: TicketStatus.DONE,
        serviceEndedAt: { gte: start, lt: end },
      },
      orderBy: { serviceEndedAt: "desc" },
      take: 20,
    }),
    prisma.queueTicket.findMany({
      where: {
        counterId,
        status: TicketStatus.SKIPPED,
        serviceEndedAt: { gte: start, lt: end },
      },
      orderBy: { serviceEndedAt: "desc" },
      take: 20,
    }),
  ]);

  return {
    counter: {
      id: counter.id,
      code: counter.code,
      name: counter.name,
      isOpen: counter.isOpen,
      serviceTypeCode: counter.serviceType.code,
      currentTicketId: counter.currentTicketId,
    },
    waiting,
    active,
    doneToday,
    skippedToday,
  };
}

export async function updateCounter(
  counterId: string,
  data: { isOpen?: boolean; serviceTypeCode?: ServiceTypeCode }
) {
  const counter = await prisma.counter.findUnique({ where: { id: counterId } });

  if (!counter) {
    throw new QueueEngineError("COUNTER_NOT_FOUND", "Loket tidak ditemukan.");
  }

  const serviceType = data.serviceTypeCode
    ? await prisma.serviceType.findUnique({ where: { code: data.serviceTypeCode } })
    : null;

  if (data.serviceTypeCode && !serviceType) {
    throw new QueueEngineError("SERVICE_TYPE_NOT_FOUND", "Jenis layanan tidak ditemukan.");
  }

  const updatedCounter = await prisma.counter.update({
    where: { id: counterId },
    data: {
      isOpen: data.isOpen,
      serviceTypeId: serviceType?.id,
      currentTicketId: data.isOpen === false ? null : undefined,
    },
    include: { serviceType: true },
  });

  publishQueueEvent("counter.updated", {
    counterId: updatedCounter.id,
    counterCode: updatedCounter.code,
    isOpen: updatedCounter.isOpen,
    serviceTypeCode: updatedCounter.serviceType.code,
  });

  return updatedCounter;
}

export async function getCounters() {
  return prisma.counter.findMany({
    include: {
      serviceType: true,
      currentTicket: true,
    },
    orderBy: { code: "asc" },
  });
}

export async function getDailyReport(dateInput?: string) {
  const { start, end, date } = getQueueDateRange(dateInput);
  const serviceTypes = await prisma.serviceType.findMany({ orderBy: { code: "asc" } });
  const tickets = await prisma.queueTicket.findMany({
    where: {
      issuedAt: { gte: start, lt: end },
    },
    select: {
      serviceTypeId: true,
      issuedAt: true,
      calledAt: true,
    },
  });

  const summaryByService = serviceTypes.map((serviceType) => {
    const serviceTickets = tickets.filter((ticket) => ticket.serviceTypeId === serviceType.id);
    const waitedTickets = serviceTickets.filter((ticket) => ticket.calledAt);
    const totalWaitingSeconds = waitedTickets.reduce((total, ticket) => {
      return total + Math.max(0, Math.round((ticket.calledAt!.getTime() - ticket.issuedAt.getTime()) / 1000));
    }, 0);

    return {
      serviceTypeCode: serviceType.code,
      totalTickets: serviceTickets.length,
      avgWaitingSeconds: waitedTickets.length
        ? Math.round(totalWaitingSeconds / waitedTickets.length)
        : 0,
    };
  });

  return {
    date,
    summaryByService,
    grandTotalTickets: tickets.length,
  };
}
