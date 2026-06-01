export class QueueEngineError extends Error {
  constructor(
    public readonly code:
      | "SERVICE_TYPE_NOT_FOUND"
      | "SERVICE_TYPE_INACTIVE"
      | "COUNTER_NOT_FOUND"
      | "COUNTER_CLOSED"
      | "QUEUE_TICKET_NOT_FOUND"
      | "STATE_CONFLICT",
    message: string
  ) {
    super(message);
    this.name = "QueueEngineError";
  }
}
