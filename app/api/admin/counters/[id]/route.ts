import { ActorRole, UserRole } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireUser } from "@/lib/api/auth";
import { forbidden, invalidPayload, unauthorized } from "@/lib/api/responses";
import { parseServiceTypeCode, queueErrorResponse } from "@/lib/api/queue";
import { prisma } from "@/lib/prisma";
import { updateCounter } from "@/lib/queue/engine";

type CounterPayload = {
  isOpen?: unknown;
  serviceTypeCode?: unknown;
};

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser([UserRole.ADMIN]);

  if (auth.status === "unauthorized") return unauthorized();
  if (auth.status === "forbidden") return forbidden();

  try {
    const { id } = await params;
    const payload = (await request.json()) as CounterPayload;
    const serviceTypeCode =
      payload.serviceTypeCode === undefined
        ? undefined
        : parseServiceTypeCode(payload.serviceTypeCode);

    if (payload.isOpen !== undefined && typeof payload.isOpen !== "boolean") {
      return invalidPayload("isOpen harus boolean.");
    }

    if (payload.serviceTypeCode !== undefined && !serviceTypeCode) {
      return invalidPayload("serviceTypeCode wajib TELLER atau CS.");
    }

    const counter = await updateCounter(id, {
      isOpen: payload.isOpen,
      serviceTypeCode: serviceTypeCode ?? undefined,
    });

    await prisma.auditLog.create({
      data: {
        actorRole: ActorRole.ADMIN,
        action: "counter.updated",
        payload: {
          actorId: auth.user.id,
          counterId: counter.id,
          isOpen: counter.isOpen,
          serviceTypeCode: counter.serviceType.code,
        },
      },
    });

    return NextResponse.json({
      counterId: counter.id,
      isOpen: counter.isOpen,
      serviceTypeCode: counter.serviceType.code,
    });
  } catch (error) {
    return queueErrorResponse(error);
  }
}
