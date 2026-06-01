-- Allow human-readable ticket numbers such as A001/B001 to repeat on different days.
ALTER TABLE "queue_tickets" ADD COLUMN "ticket_date" DATE;

UPDATE "queue_tickets"
SET "ticket_date" = "issued_at"::date;

ALTER TABLE "queue_tickets" ALTER COLUMN "ticket_date" SET NOT NULL;

DROP INDEX IF EXISTS "queue_tickets_ticket_no_key";

CREATE UNIQUE INDEX "queue_tickets_ticket_date_service_type_id_queue_number_key"
ON "queue_tickets"("ticket_date", "service_type_id", "queue_number");
