export type QueueEventType =
  | "ticket.created"
  | "ticket.called"
  | "ticket.serving"
  | "ticket.done"
  | "ticket.skipped"
  | "counter.updated";

export type QueueEvent = {
  type: QueueEventType;
  timestamp: string;
  data: Record<string, unknown>;
};

type Listener = (event: QueueEvent) => void;

const listeners = new Set<Listener>();
const recentEvents: QueueEvent[] = [];

export function publishQueueEvent(type: QueueEventType, data: Record<string, unknown>) {
  const event = { type, timestamp: new Date().toISOString(), data };

  recentEvents.push(event);
  if (recentEvents.length > 20) {
    recentEvents.shift();
  }

  for (const listener of listeners) {
    listener(event);
  }

  return event;
}

export function subscribeQueueEvents(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getRecentQueueEvents() {
  return [...recentEvents];
}
