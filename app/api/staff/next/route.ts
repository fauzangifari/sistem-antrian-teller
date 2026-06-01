import { ActorRole, UserRole } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireUser } from "@/lib/api/auth";
import { forbidden, invalidPayload, unauthorized } from "@/lib/api/responses";
import { queueErrorResponse } from "@/lib/api/queue";
import { prisma } from "@/lib/prisma";
import { callNextQueueTicket } from "@/lib/queue/engine";

type NextPayload = {
  counterId?: unknown;
};

export async function POST(request: Request) {
  const auth = await requireUser([UserRole.STAFF, UserRole.ADMIN]);

  if (auth.status === "unauthorized") return unauthorized();
  if (auth.status === "forbidden") return forbidden();

  try {
    const payload = (await request.json()) as NextPayload;
    const counterId =
      typeof payload.counterId === "string" && payload.counterId
        ? payload.counterId
        : auth.user.counterId;

    if (!counterId) {
      return invalidPayload("counterId wajib diisi.");
    }

    if (auth.user.role === UserRole.STAFF && auth.user.counterId !== counterId) {
      return forbidden();
    }

    const ticket = await callNextQueueTicket(counterId);

    await prisma.auditLog.create({
      data: {
        actorRole: auth.user.role === UserRole.ADMIN ? ActorRole.ADMIN : ActorRole.STAFF,
        action: "ticket.called",
        payload: { actorId: auth.user.id, counterId, ticketId: ticket?.id ?? null },
      },
    });

    return NextResponse.json({
      ticket: ticket
        ? {
            id: ticket.id,
            ticketNo: ticket.ticketNo,
            status: ticket.status,
            counterId: ticket.counterId,
          }
        : null,
    });
  } catch (error) {
    return queueErrorResponse(error);
  }
}

