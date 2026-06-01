import { NextResponse } from "next/server";

import { queueErrorResponse } from "@/lib/api/queue";
import { getQueuePosition } from "@/lib/queue/engine";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ ticketId: string }> }
) {
  try {
    const { ticketId } = await params;
    const ticket = await getQueuePosition(ticketId);
    return NextResponse.json(ticket);
  } catch (error) {
    return queueErrorResponse(error);
  }
}

