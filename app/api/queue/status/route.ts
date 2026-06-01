import { NextRequest, NextResponse } from "next/server";

import { invalidPayload } from "@/lib/api/responses";
import { parseServiceTypeCode, queueErrorResponse } from "@/lib/api/queue";
import { getServiceQueueStatus } from "@/lib/queue/engine";

export async function GET(request: NextRequest) {
  try {
    const serviceTypeCode = parseServiceTypeCode(
      request.nextUrl.searchParams.get("serviceTypeCode")
    );

    if (!serviceTypeCode) {
      return invalidPayload("Query serviceTypeCode wajib TELLER atau CS.");
    }

    const status = await getServiceQueueStatus(serviceTypeCode);
    return NextResponse.json(status);
  } catch (error) {
    return queueErrorResponse(error);
  }
}

