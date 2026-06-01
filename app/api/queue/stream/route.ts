import { getCounters, getServiceQueueStatus } from "@/lib/queue/engine";
import { getRecentQueueEvents, subscribeQueueEvents } from "@/lib/queue/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const encoder = new TextEncoder();

function encodeEvent(event: { type: string; timestamp: string; data: Record<string, unknown> }) {
  return encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
}

function encodeMessage(type: string, data: Record<string, unknown>) {
  return encodeEvent({ type, timestamp: new Date().toISOString(), data });
}

export async function GET() {
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      const [teller, cs, counters] = await Promise.all([
        getServiceQueueStatus("TELLER"),
        getServiceQueueStatus("CS"),
        getCounters(),
      ]);

      controller.enqueue(
        encodeMessage("snapshot", {
          services: [teller, cs],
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
        })
      );

      for (const event of getRecentQueueEvents()) {
        controller.enqueue(encodeEvent(event));
      }

      unsubscribe = subscribeQueueEvents((event) => {
        try {
          controller.enqueue(encodeEvent(event));
        } catch {
          unsubscribe?.();
        }
      });

      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": heartbeat\n\n"));
        } catch {
          unsubscribe?.();
        }
      }, 15000);
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
