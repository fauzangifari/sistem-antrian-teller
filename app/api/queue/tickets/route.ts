import { ActorRole } from "@prisma/client";
import { NextResponse } from "next/server";

import { rateLimit, rateLimitHeaders } from "@/lib/api/rate-limit";
import { invalidPayload, tooManyRequests } from "@/lib/api/responses";
import { parseServiceTypeCode, queueErrorResponse } from "@/lib/api/queue";
import { prisma } from "@/lib/prisma";
import { issueQueueTicket } from "@/lib/queue/engine";

type TicketPayload = {
  serviceTypeCode?: unknown;
  requestId?: unknown;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const ticketLimit = rateLimit(request, "queue:tickets:create", {
    limit: 10,
    windowMs: 60 * 1000,
  });

  if (!ticketLimit.allowed) {
    return tooManyRequests(rateLimitHeaders(ticketLimit));
  }

  try {
    const payload = (await request.json()) as TicketPayload;
    const serviceTypeCode = parseServiceTypeCode(payload.serviceTypeCode);
    const requestId = typeof payload.requestId === "string" ? payload.requestId.trim() : undefined;

    if (!serviceTypeCode) {
      return invalidPayload("serviceTypeCode wajib TELLER atau CS.");
    }

    if (requestId !== undefined && !UUID_PATTERN.test(requestId)) {
      return invalidPayload("requestId harus berupa UUID yang valid.");
    }

    const { ticket, reused } = await issueQueueTicket(serviceTypeCode, requestId);

    if (!reused) {
      await prisma.auditLog.create({
        data: {
          actorRole: ActorRole.PUBLIC,
          action: "ticket.created",
          payload: { ticketId: ticket.id, ticketNo: ticket.ticketNo, serviceTypeCode, requestId: requestId ?? null },
        },
      });
    }

    return NextResponse.json(
      {
        ticket: {
          id: ticket.id,
          ticketNo: ticket.ticketNo,
          serviceTypeCode,
          status: ticket.status,
          issuedAt: ticket.issuedAt.toISOString(),
        },
        reused,
      },
      { status: reused ? 200 : 201 }
    );
  } catch (error) {
    return queueErrorResponse(error);
  }
}
