ALTER TABLE "queue_tickets" ADD COLUMN "client_request_id" TEXT;

CREATE UNIQUE INDEX "queue_tickets_client_request_id_key"
ON "queue_tickets"("client_request_id");
