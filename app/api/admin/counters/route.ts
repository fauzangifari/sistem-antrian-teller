import { ActorRole, UserRole } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireUser } from "@/lib/api/auth";
import { forbidden, invalidPayload, unauthorized } from "@/lib/api/responses";
import { parseServiceTypeCode, queueErrorResponse } from "@/lib/api/queue";
import { prisma } from "@/lib/prisma";
import { getCounters } from "@/lib/queue/engine";

type CounterPayload = {
  code?: unknown;
  name?: unknown;
  serviceTypeCode?: unknown;
};

export async function GET() {
  const auth = await requireUser([UserRole.ADMIN]);

  if (auth.status === "unauthorized") return unauthorized();
  if (auth.status === "forbidden") return forbidden();

  const counters = await getCounters();

  return NextResponse.json({
    counters: counters.map((counter) => ({
      id: counter.id,
      code: counter.code,
      name: counter.name,
      isOpen: counter.isOpen,
      serviceTypeCode: counter.serviceType.code,
      currentTicket: counter.currentTicket
        ? {
            id: counter.currentTicket.id,
            ticketNo: counter.currentTicket.ticketNo,
            status: counter.currentTicket.status,
          }
        : null,
    })),
  });
}

export async function POST(request: Request) {
  const auth = await requireUser([UserRole.ADMIN]);

  if (auth.status === "unauthorized") return unauthorized();
  if (auth.status === "forbidden") return forbidden();

  try {
    const payload = (await request.json()) as CounterPayload;
    const code = typeof payload.code === "string" ? payload.code.trim().toUpperCase() : "";
    const name = typeof payload.name === "string" ? payload.name.trim() : "";
    const serviceTypeCode = parseServiceTypeCode(payload.serviceTypeCode);

    if (!code || !name || !serviceTypeCode) {
      return invalidPayload("code, name, dan serviceTypeCode wajib diisi.");
    }

    const serviceType = await prisma.serviceType.findUnique({
      where: { code: serviceTypeCode },
    });

    if (!serviceType) {
      return invalidPayload("Jenis layanan tidak ditemukan.");
    }

    const existing = await prisma.counter.findUnique({ where: { code } });

    if (existing) {
      return invalidPayload("Kode loket sudah dipakai.");
    }

    const counter = await prisma.counter.create({
      data: {
        code,
        name,
        serviceTypeId: serviceType.id,
        isOpen: true,
      },
      include: { serviceType: true },
    });

    await prisma.auditLog.create({
      data: {
        actorRole: ActorRole.ADMIN,
        action: "counter.created",
        payload: {
          actorId: auth.user.id,
          counterId: counter.id,
          counterCode: counter.code,
          serviceTypeCode,
        },
      },
    });

    return NextResponse.json(
      {
        counter: {
          id: counter.id,
          code: counter.code,
          name: counter.name,
          isOpen: counter.isOpen,
          serviceTypeCode: counter.serviceType.code,
          currentTicket: null,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return queueErrorResponse(error);
  }
}
