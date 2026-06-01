import { UserRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

import { requireUser } from "@/lib/api/auth";
import { forbidden, invalidPayload, unauthorized } from "@/lib/api/responses";
import { queueErrorResponse } from "@/lib/api/queue";
import { getStaffQueues } from "@/lib/queue/engine";

export async function GET(request: NextRequest) {
  const auth = await requireUser([UserRole.STAFF, UserRole.ADMIN]);

  if (auth.status === "unauthorized") return unauthorized();
  if (auth.status === "forbidden") return forbidden();

  try {
    const counterId = request.nextUrl.searchParams.get("counterId") ?? auth.user.counterId;

    if (!counterId) {
      return invalidPayload("counterId wajib diisi.");
    }

    if (auth.user.role === UserRole.STAFF && auth.user.counterId !== counterId) {
      return forbidden();
    }

    const queues = await getStaffQueues(counterId);
    return NextResponse.json(queues);
  } catch (error) {
    return queueErrorResponse(error);
  }
}

