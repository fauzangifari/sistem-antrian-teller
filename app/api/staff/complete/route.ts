import { ActorRole, UserRole } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireUser } from "@/lib/api/auth";
import { forbidden, invalidPayload, unauthorized } from "@/lib/api/responses";
import { queueErrorResponse } from "@/lib/api/queue";
import { prisma } from "@/lib/prisma";
import { completeQueueService } from "@/lib/queue/engine";

type CompletePayload = {
  ticketId?: unknown;
  counterId?: unknown;
};

export async function POST(request: Request) {
  const auth = await requireUser([UserRole.STAFF, UserRole.ADMIN]);

  if (auth.status === "unauthorized") return unauthorized();
  if (auth.status === "forbidden") return forbidden();

  try {
    const payload = (await request.json()) as CompletePayload;
    const ticketId = typeof payload.ticketId === "string" ? payload.ticketId : "";
    const counterId =
      typeof payload.counterId === "string" && payload.counterId
        ? payload.counterId
        : auth.user.counterId;

    if (!ticketId || !counterId) {
      return invalidPayload("ticketId dan counterId wajib diisi.");
    }

    if (auth.user.role === UserRole.STAFF && auth.user.counterId !== counterId) {
      return forbidden();
    }

    const ticket = await completeQueueService(ticketId, counterId);

    await prisma.auditLog.create({
      data: {
        actorRole: auth.user.role === UserRole.ADMIN ? ActorRole.ADMIN : ActorRole.STAFF,
        action: "ticket.done",
        payload: { actorId: auth.user.id, counterId, ticketId },
      },
    });

    return NextResponse.json({ ticketId: ticket.id, status: ticket.status });
  } catch (error) {
    return queueErrorResponse(error);
  }
}

