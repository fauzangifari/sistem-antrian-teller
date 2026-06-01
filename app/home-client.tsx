"use client";

import { AlertCircle, ArrowRight, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type ServiceCode = "TELLER" | "CS";
type QueueStatus = {
  serviceTypeCode: ServiceCode;
  currentlyCalled: {
    counterCode: string;
    ticketNo: string;
    status: string;
  } | null;
  waitingCount: number;
};

const serviceLabels: Record<ServiceCode, string> = {
  TELLER: "Teller",
  CS: "Customer Service",
};

const serviceStyles: Record<ServiceCode, { panel: string; badge: string; number: string }> = {
  TELLER: {
    panel: "border-primary/20 bg-primary/[0.03]",
    badge: "bg-primary/10 text-primary",
    number: "text-primary",
  },
  CS: {
    panel: "border-accent/20 bg-accent/[0.04]",
    badge: "bg-accent/10 text-accent",
    number: "text-accent",
  },
};

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  const body = await response.json();

  if (!response.ok) {
    throw new Error(body.error?.message ?? "Request gagal.");
  }

  return body as T;
}

export default function HomeClient() {
  const [statuses, setStatuses] = useState<Record<ServiceCode, QueueStatus | null>>({
    TELLER: null,
    CS: null,
  });
  const [error, setError] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    const [teller, cs] = await Promise.all([
      fetchJson<QueueStatus>("/api/queue/status?serviceTypeCode=TELLER"),
      fetchJson<QueueStatus>("/api/queue/status?serviceTypeCode=CS"),
    ]);

    setStatuses({ TELLER: teller, CS: cs });
    setError(null);
  }, []);

  useEffect(() => {
    let mounted = true;

    async function loadInitialStatus() {
      try {
        const [teller, cs] = await Promise.all([
          fetchJson<QueueStatus>("/api/queue/status?serviceTypeCode=TELLER"),
          fetchJson<QueueStatus>("/api/queue/status?serviceTypeCode=CS"),
        ]);

        if (mounted) {
          setStatuses({ TELLER: teller, CS: cs });
          setError(null);
        }
      } catch (requestError) {
        if (mounted) {
          setError(requestError instanceof Error ? requestError.message : "Gagal memuat status antrian.");
        }
      }
    }

    void loadInitialStatus();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const source = new EventSource("/api/queue/stream");
    const eventNames = [
      "snapshot",
      "ticket.created",
      "ticket.called",
      "ticket.serving",
      "ticket.done",
      "ticket.skipped",
      "counter.updated",
    ];

    for (const eventName of eventNames) {
      source.addEventListener(eventName, () => {
        refreshStatus().catch((requestError) => {
          setError(requestError instanceof Error ? requestError.message : "Gagal memperbarui status antrian.");
        });
      });
    }

    source.onerror = () => {
      setError("Koneksi realtime terputus. Data akan diperbarui saat koneksi pulih.");
    };

    return () => source.close();
  }, [refreshStatus]);

  return (
    <Card className="overflow-hidden border-white/70 bg-white/90 shadow-xl shadow-primary/10">
      <CardContent className="p-0">
        <div className="border-b bg-primary p-5 text-primary-foreground">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm opacity-80">Status antrian</p>
              <p className="mt-1 text-3xl font-bold">Realtime Hari Ini</p>
            </div>
            <Badge variant="outline" className="w-fit border-white/40 bg-white/10 text-primary-foreground">
              Live
            </Badge>
          </div>
        </div>

        <div className="grid gap-3 p-5 sm:grid-cols-2">
          {(["TELLER", "CS"] as ServiceCode[]).map((serviceCode) => {
            const status = statuses[serviceCode];
            const styles = serviceStyles[serviceCode];
            const currentTicket = status?.currentlyCalled;

            return (
              <div key={serviceCode} className={`rounded-lg border p-4 ${styles.panel}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">{serviceLabels[serviceCode]}</p>
                    {status ? (
                      <p className={`mt-2 text-4xl font-bold tracking-normal ${styles.number}`}>
                        {currentTicket?.ticketNo ?? "---"}
                      </p>
                    ) : (
                      <Skeleton className="mt-3 h-10 w-28" />
                    )}
                  </div>
                  <div className="rounded-lg bg-card px-3 py-2 text-right shadow-sm">
                    <p className="text-xs text-muted-foreground">Loket</p>
                    <p className="text-xl font-semibold text-foreground">{currentTicket?.counterCode ?? "-"}</p>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 border-t pt-4">
                  <p className="text-sm text-muted-foreground">
                    {status ? `${status.waitingCount} menunggu` : "Memuat data"}
                  </p>
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles.badge}`}>
                    Realtime
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {error ? (
          <div className="px-5 pb-5">
            <Alert className="border-red-200 bg-red-50 text-red-700">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-red-700">{error}</AlertDescription>
            </Alert>
          </div>
        ) : null}

        <div className="flex items-center gap-3 border-t bg-muted/40 p-5 text-sm text-muted-foreground">
          <ShieldCheck className="size-4 text-primary" />
          Session dashboard memakai cookie httpOnly dan role guard.
          <ArrowRight className="ml-auto size-4" />
        </div>
      </CardContent>
    </Card>
  );
}
