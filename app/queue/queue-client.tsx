"use client";

import { AlertCircle, ArrowRight, Clock3, LogIn, Printer, RotateCcw, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getToastErrorMessage } from "@/lib/toast";
import { toast } from "sonner";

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
type IssuedTicket = {
  id: string;
  ticketNo: string;
  serviceTypeCode: ServiceCode;
  status: string;
  issuedAt: string;
};
type TicketPosition = {
  ticketId: string;
  ticketNo: string;
  status: string;
  queuePosition: number;
};
type TicketResponse = {
  ticket: IssuedTicket;
  reused: boolean;
};
type StoredKioskTicket = {
  requestId: string;
  serviceTypeCode: ServiceCode;
  ticketId?: string;
  ticketNo?: string;
  issuedAt?: string;
  displayUntil: number;
};

const serviceLabels: Record<ServiceCode, string> = {
  TELLER: "Teller",
  CS: "Customer Service",
};
const KIOSK_TICKET_STORAGE_KEY = "queue:kiosk-ticket";
const KIOSK_DISPLAY_MS = 2 * 60 * 1000;

function isServiceCode(value: unknown): value is ServiceCode {
  return value === "TELLER" || value === "CS";
}

function readStoredKioskTicket(): StoredKioskTicket | null {
  try {
    const raw = window.sessionStorage.getItem(KIOSK_TICKET_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<StoredKioskTicket>;
    if (
      typeof parsed.requestId !== "string" ||
      !isServiceCode(parsed.serviceTypeCode) ||
      typeof parsed.displayUntil !== "number"
    ) {
      return null;
    }

    return {
      requestId: parsed.requestId,
      serviceTypeCode: parsed.serviceTypeCode,
      ticketId: typeof parsed.ticketId === "string" ? parsed.ticketId : undefined,
      ticketNo: typeof parsed.ticketNo === "string" ? parsed.ticketNo : undefined,
      issuedAt: typeof parsed.issuedAt === "string" ? parsed.issuedAt : undefined,
      displayUntil: parsed.displayUntil,
    };
  } catch {
    return null;
  }
}

function writeStoredKioskTicket(ticket: StoredKioskTicket) {
  window.sessionStorage.setItem(KIOSK_TICKET_STORAGE_KEY, JSON.stringify(ticket));
}

function clearStoredKioskTicket() {
  window.sessionStorage.removeItem(KIOSK_TICKET_STORAGE_KEY);
}

function isTerminalTicketStatus(status: string) {
  return status === "DONE" || status === "SKIPPED";
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json();

  if (!response.ok) {
    throw new Error(body.error?.message ?? "Request gagal.");
  }

  return body as T;
}

export default function QueueClient() {
  const [statuses, setStatuses] = useState<Record<ServiceCode, QueueStatus | null>>({
    TELLER: null,
    CS: null,
  });
  const [lastTicket, setLastTicket] = useState<IssuedTicket | null>(null);
  const [ticketStatus, setTicketStatus] = useState<TicketPosition | null>(null);
  const [loadingService, setLoadingService] = useState<ServiceCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const announcedTicketsRef = useRef<Set<string>>(new Set());
  const clearTicketState = useCallback(() => {
    clearStoredKioskTicket();
    setLastTicket(null);
    setTicketStatus(null);
    setLoadingService(null);
  }, []);

  const refreshStatus = useCallback(async () => {
    const [teller, cs] = await Promise.all([
      fetchJson<QueueStatus>("/api/queue/status?serviceTypeCode=TELLER"),
      fetchJson<QueueStatus>("/api/queue/status?serviceTypeCode=CS"),
    ]);
    setStatuses({ TELLER: teller, CS: cs });
  }, []);

  const refreshTicket = useCallback(async (ticketId: string) => {
    const body = await fetchJson<TicketPosition>(`/api/queue/status/${ticketId}`);
    if (isTerminalTicketStatus(body.status)) {
      clearTicketState();
      return;
    }
    setTicketStatus(body);
  }, [clearTicketState]);

  async function issueTicket(serviceTypeCode: ServiceCode) {
    if (lastTicket) {
      toast.info("Nomor antrian masih tampil.", {
        description: "Tekan Ambil Antrian Berikutnya jika layar sudah siap untuk nasabah berikutnya.",
      });
      return;
    }

    setLoadingService(serviceTypeCode);
    setError(null);

    const requestId = crypto.randomUUID();
    const displayUntil = Date.now() + KIOSK_DISPLAY_MS;
    writeStoredKioskTicket({ requestId, serviceTypeCode, displayUntil });

    try {
      const body = await fetchJson<TicketResponse>("/api/queue/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceTypeCode, requestId }),
      });
      writeStoredKioskTicket({
        requestId,
        serviceTypeCode,
        ticketId: body.ticket.id,
        ticketNo: body.ticket.ticketNo,
        issuedAt: body.ticket.issuedAt,
        displayUntil,
      });
      setLastTicket(body.ticket);
      await Promise.all([refreshStatus(), refreshTicket(body.ticket.id)]);
      toast.success(body.reused ? `Nomor ${body.ticket.ticketNo} dipulihkan` : `Nomor ${body.ticket.ticketNo} berhasil diambil`, {
        description: `${serviceLabels[serviceTypeCode]} - harap standby di area tunggu.`,
      });
    } catch (requestError) {
      clearStoredKioskTicket();
      const message = getToastErrorMessage(requestError, "Gagal ambil nomor.");
      setError(message);
    } finally {
      setLoadingService(null);
    }
  }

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
        }
      } catch (requestError) {
        if (mounted) {
          setError(requestError instanceof Error ? requestError.message : "Gagal memuat status.");
        }
      }
    }

    void loadInitialStatus();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function restoreStoredTicket() {
      const storedTicket = readStoredKioskTicket();
      if (!storedTicket) {
        clearStoredKioskTicket();
        return;
      }

      if (storedTicket.displayUntil <= Date.now()) {
        clearStoredKioskTicket();
        return;
      }

      setLoadingService(storedTicket.serviceTypeCode);

      try {
        if (storedTicket.ticketId && storedTicket.ticketNo && storedTicket.issuedAt) {
          if (!mounted) return;

          setLastTicket({
            id: storedTicket.ticketId,
            ticketNo: storedTicket.ticketNo,
            serviceTypeCode: storedTicket.serviceTypeCode,
            status: "WAITING",
            issuedAt: storedTicket.issuedAt,
          });
          await refreshTicket(storedTicket.ticketId);
          return;
        }

        const body = await fetchJson<TicketResponse>("/api/queue/tickets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            serviceTypeCode: storedTicket.serviceTypeCode,
            requestId: storedTicket.requestId,
          }),
        });

        writeStoredKioskTicket({
          ...storedTicket,
          ticketId: body.ticket.id,
          ticketNo: body.ticket.ticketNo,
          issuedAt: body.ticket.issuedAt,
        });

        if (!mounted) return;

        setLastTicket(body.ticket);
        await Promise.all([refreshStatus(), refreshTicket(body.ticket.id)]);
      } catch {
        clearStoredKioskTicket();
      } finally {
        if (mounted) setLoadingService(null);
      }
    }

    void restoreStoredTicket();

    return () => {
      mounted = false;
    };
  }, [refreshStatus, refreshTicket]);

  useEffect(() => {
    const storedTicket = readStoredKioskTicket();
    if (!lastTicket || !storedTicket) return;

    const timeoutMs = Math.max(0, storedTicket.displayUntil - Date.now());
    const timeout = setTimeout(() => {
      clearTicketState();
    }, timeoutMs);

    return () => clearTimeout(timeout);
  }, [clearTicketState, lastTicket]);

  useEffect(() => {
    if (!lastTicket) return;

    const interval = setInterval(() => {
      refreshTicket(lastTicket.id).catch(() => undefined);
    }, 5000);

    return () => clearInterval(interval);
  }, [lastTicket, refreshTicket]);

  useEffect(() => {
    const source = new EventSource("/api/queue/stream");

    source.addEventListener("snapshot", () => {
      refreshStatus().catch(() => undefined);
    });

    for (const eventName of [
      "ticket.created",
      "ticket.called",
      "ticket.serving",
      "ticket.done",
      "ticket.skipped",
      "counter.updated",
    ]) {
      source.addEventListener(eventName, () => {
        refreshStatus().catch(() => undefined);
        if (lastTicket) refreshTicket(lastTicket.id).catch(() => undefined);
      });
    }

    return () => source.close();
  }, [lastTicket, refreshStatus, refreshTicket]);

  useEffect(() => {
    const calledTickets = [statuses.TELLER?.currentlyCalled, statuses.CS?.currentlyCalled].filter(
      (ticket): ticket is NonNullable<QueueStatus["currentlyCalled"]> =>
        ticket !== null && ticket !== undefined && ticket.status === "CALLED"
    );
    const latest = calledTickets.find(
      (ticket) => !announcedTicketsRef.current.has(`${ticket.counterCode}:${ticket.ticketNo}`)
    );

    if (latest && "speechSynthesis" in window) {
      announcedTicketsRef.current.add(`${latest.counterCode}:${latest.ticketNo}`);
      const utterance = new SpeechSynthesisUtterance(
        `Nomor antrian ${latest.ticketNo}, silakan ke loket ${latest.counterCode}`
      );
      utterance.lang = "id-ID";
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }
  }, [statuses]);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card shadow-sm sticky top-0 z-50">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <div className="flex size-12 items-center justify-center rounded-xl bg-primary font-bold text-white shadow-md text-lg">
              BRI
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Layar Antrian</h1>
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                </span>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Sistem Real-time Aktif</p>
              </div>
            </div>
          </div>
          <Button asChild variant="ghost" className="gap-2">
            <a href="/login">
              <LogIn className="size-4" />
              <span className="hidden sm:inline">Portal Petugas</span>
            </a>
          </Button>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_400px] lg:px-8">
        {/* Left Column: Status Display */}
        <div className="space-y-8">
          {error ? (
            <Alert className="border-red-200 bg-red-50 text-red-700 animate-in fade-in slide-in-from-top-4">
              <AlertCircle className="size-4 shrink-0" />
              <AlertDescription className="text-red-700">{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-6 md:grid-cols-2">
            {(["TELLER", "CS"] as ServiceCode[]).map((serviceCode) => {
              const status = statuses[serviceCode];
              const isAccent = serviceCode === "CS";
              const label = serviceLabels[serviceCode];

              return (
                <Card key={serviceCode} className={`overflow-hidden border-2 ${isAccent ? "border-accent/30" : "border-primary/30"}`}>
                  <CardHeader className={`${isAccent ? "bg-accent" : "bg-primary"} pb-8 pt-6`}>
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-black uppercase tracking-[0.2em] text-white/90">{label}</p>
                      <Badge variant="outline" className="border-white/40 text-white bg-white/10 font-bold">
                        {status ? "ONLINE" : "OFFLINE"}
                      </Badge>
                    </div>
                    <CardTitle className="mt-4 text-lg font-bold text-white/90">Panggilan Saat Ini</CardTitle>
                  </CardHeader>
                  <CardContent className="relative -mt-6 rounded-t-[2rem] bg-card px-6 pb-8 pt-10 text-center shadow-sm">
                    {status ? (
                      <div className="animate-in zoom-in-95 duration-500">
                        <p className={`text-8xl font-black tracking-tighter sm:text-9xl ${isAccent ? "text-accent" : "text-primary"}`}>
                          {status.currentlyCalled?.ticketNo ?? "---"}
                        </p>
                      </div>
                    ) : (
                      <Skeleton className="mx-auto h-32 w-48 rounded-2xl" />
                    )}
                    
                    <div className="mt-10 flex flex-col items-center justify-center gap-2 border-t border-slate-100 pt-8">
                      <p className="text-xs font-black uppercase tracking-widest text-slate-400">Silakan Ke Loket</p>
                      <div className={`mt-2 flex size-20 items-center justify-center rounded-2xl border-4 ${isAccent ? "border-accent text-accent" : "border-primary text-primary"} bg-slate-50 text-4xl font-black shadow-inner`}>
                        {status?.currentlyCalled?.counterCode ?? "-"}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="rounded-2xl border bg-muted/30 p-6">
            <div className="flex items-start gap-4">
              <div className="flex size-12 items-center justify-center rounded-xl bg-card text-primary shadow-sm border">
                <Volume2 className="size-6" />
              </div>
              <div>
                <p className="font-bold text-foreground">Informasi Panggilan Suara</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Sistem akan menyebutkan nomor antrian Anda secara otomatis melalui speaker. 
                  Pastikan volume perangkat Anda aktif jika memantau dari perangkat pribadi.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Kiosk & Receipt */}
        <div className="space-y-8">
          <Card className="shadow-lg border-2 border-primary/10">
            <CardHeader className="border-b bg-muted/30">
              <CardTitle className="flex items-center gap-2">
                <Printer className="size-5 text-primary" />
                Ambil Antrian
              </CardTitle>
              <CardDescription>Pilih layanan yang Anda perlukan untuk mendapatkan nomor antrian.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 pt-6">
              <Button
                size="lg"
                className="h-20 justify-between px-6 text-lg font-bold shadow-md hover:scale-[1.02] transition-transform"
                onClick={() => issueTicket("TELLER")}
                disabled={loadingService !== null || lastTicket !== null}
              >
                <div className="flex flex-col items-start">
                  <span>Layanan Teller</span>
                  <span className="text-xs font-normal opacity-80">{statuses.TELLER?.waitingCount ?? 0} orang menunggu</span>
                </div>
                {loadingService === "TELLER" ? <Skeleton className="h-6 w-6 rounded-full" /> : <ArrowRight className="size-6" />}
              </Button>
              <Button
                size="lg"
                variant="accent"
                className="h-20 justify-between px-6 text-lg font-bold shadow-md hover:scale-[1.02] transition-transform"
                onClick={() => issueTicket("CS")}
                disabled={loadingService !== null || lastTicket !== null}
              >
                <div className="flex flex-col items-start">
                  <span>Customer Service</span>
                  <span className="text-xs font-normal opacity-80">{statuses.CS?.waitingCount ?? 0} orang menunggu</span>
                </div>
                {loadingService === "CS" ? <Skeleton className="h-6 w-6 rounded-full" /> : <ArrowRight className="size-6" />}
              </Button>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden border-2 border-dashed border-primary/20 bg-primary/[0.02]">
            <CardHeader>
              <CardTitle className="text-base">Nomor Antrian Anda</CardTitle>
            </CardHeader>
            <CardContent>
              {lastTicket ? (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
                  <div className="relative rounded-2xl bg-white p-8 text-center shadow-xl border border-primary/10">
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-4 py-1 text-[10px] font-bold uppercase tracking-widest text-white">
                      {serviceLabels[lastTicket.serviceTypeCode]}
                    </div>
                    <p className="text-7xl font-black tracking-tighter text-primary">{lastTicket.ticketNo}</p>
                    <div className="mt-6 grid grid-cols-2 gap-4 border-t pt-6">
                      <div className="text-left">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Status</p>
                        <p className="mt-1 font-bold text-foreground">{ticketStatus?.status ?? lastTicket.status}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Sisa Antrian</p>
                        <p className="mt-1 font-bold text-foreground">{ticketStatus?.queuePosition ?? "-"}</p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl bg-orange-50 p-4 text-orange-800 border border-orange-100">
                    <Clock3 className="mt-0.5 size-4 shrink-0" />
                    <p className="text-xs leading-relaxed font-medium">
                      Simpan nomor ini. Petugas akan memanggil nomor Anda sesuai urutan. 
                      Harap standby di area tunggu.
                    </p>
                  </div>
                  <Button variant="outline" className="w-full gap-2" onClick={clearTicketState}>
                    <RotateCcw className="size-4" />
                    Ambil Antrian Berikutnya
                  </Button>
                </div>
              ) : (
                <div className="py-12 text-center">
                  <Printer className="mx-auto size-12 text-muted-foreground/30" />
                  <p className="mt-4 font-bold text-muted-foreground">Belum ada nomor</p>
                  <p className="mt-2 text-xs text-muted-foreground px-4 leading-relaxed">
                    Silakan pilih salah satu layanan di atas untuk mulai mengantri.
                  </p>
                </div>
              )}
            </CardContent>
            {/* Background pattern for receipt card */}
            <div className="absolute inset-0 -z-10 bg-[radial-gradient(#00529c_1px,transparent_1px)] [background-size:16px_16px] opacity-[0.03]" />
          </Card>
        </div>
      </div>
    </main>
  );
}
