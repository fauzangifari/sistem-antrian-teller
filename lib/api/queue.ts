import { ServiceTypeCode } from "@prisma/client";
import { NextResponse } from "next/server";

import { errorResponse } from "@/lib/api/responses";
import { QueueEngineError } from "@/lib/queue/errors";

export function parseServiceTypeCode(value: unknown): ServiceTypeCode | null {
  if (value === ServiceTypeCode.TELLER || value === ServiceTypeCode.CS) {
    return value;
  }

  return null;
}

export function queueErrorResponse(error: unknown) {
  if (error instanceof QueueEngineError) {
    const status = error.code === "STATE_CONFLICT" ? 409 : 400;
    return errorResponse(error.code, error.message, status);
  }

  console.error(error);
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Terjadi kesalahan server." } },
    { status: 500 }
  );
}

