import { UserRole } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

import { requireUser } from "@/lib/api/auth";
import { forbidden, unauthorized } from "@/lib/api/responses";
import { queueErrorResponse } from "@/lib/api/queue";
import { getDailyReport } from "@/lib/queue/engine";

export async function GET(request: NextRequest) {
  const auth = await requireUser([UserRole.ADMIN]);

  if (auth.status === "unauthorized") return unauthorized();
  if (auth.status === "forbidden") return forbidden();

  try {
    const report = await getDailyReport(request.nextUrl.searchParams.get("date") ?? undefined);
    return NextResponse.json(report);
  } catch (error) {
    return queueErrorResponse(error);
  }
}

