"use client";

import {
  Activity,
  Building2,
  CheckCircle2,
  MonitorCog,
  Plus,
  RefreshCw,
  Save,
  SkipForward,
  TicketCheck,
  UserCog,
  UserPlus,
  UsersRound,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getToastErrorMessage } from "@/lib/toast";
import { toast } from "sonner";

import LogoutButton from "./logout-button";

type UserRole = "STAFF" | "ADMIN";
type AuthUser = {
  id: string;
  fullName: string;
  role: UserRole;
  counterId: string | null;
};
type Ticket = {
  id: string;
  ticketNo: string;
  status: "WAITING" | "CALLED" | "SERVING" | "DONE" | "SKIPPED";
};
type StaffQueues = {
  counter: {
    id: string;
    code: string;
    name: string;
    isOpen: boolean;
    serviceTypeCode: "TELLER" | "CS";
  };
  waiting: Ticket[];
  active: Ticket[];
  doneToday: Ticket[];
  skippedToday: Ticket[];
};
type Counter = {
  id: string;
  code: string;
  name: string;
  isOpen: boolean;
  serviceTypeCode: "TELLER" | "CS";
  currentTicket: Ticket | null;
};
type ManagedUser = {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  counterId: string | null;
  isActive: boolean;
  counter: {
    id: string;
    code: string;
    name: string;
    serviceTypeCode: "TELLER" | "CS";
  } | null;
};
type NewUserForm = {
  email: string;
  fullName: string;
  password: string;
  role: UserRole;
  counterId: string;
};
type NewCounterForm = {
  code: string;
  name: string;
  serviceTypeCode: "TELLER" | "CS";
};
type AdminView = "dashboard" | "users" | "counters";

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json();

  if (!response.ok) {
    throw new Error(body.error?.message ?? "Request gagal.");
  }

  return body as T;
}

function statusVariant(status: Ticket["status"]): BadgeProps["variant"] {
  if (status === "CALLED") return "default";
  if (status === "SERVING") return "warning";
  if (status === "DONE") return "success";
  if (status === "SKIPPED") return "muted";
  return "secondary";
}

function staffActionLabel(action: "next" | "start-service" | "complete" | "skip") {
  if (action === "next") return "Panggil berikutnya";
  if (action === "start-service") return "Mulai layanan";
  if (action === "complete") return "Selesaikan layanan";
  return "Skip tiket";
}

function TicketList({ title, tickets }: { title: string; tickets: Ticket[] }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{tickets.length} tiket</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {tickets.length ? (
          tickets.map((ticket) => (
            <div
              key={ticket.id}
              className="flex items-center justify-between rounded-md border bg-card px-3 py-2 text-sm transition-colors hover:bg-muted/40"
            >
              <span className="font-semibold">{ticket.ticketNo}</span>
              <Badge variant={statusVariant(ticket.status)}>{ticket.status}</Badge>
            </div>
          ))
        ) : (
          <div className="rounded-md border border-dashed p-5 text-center">
            <p className="text-sm font-medium text-muted-foreground">Tidak ada data</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function StaffPanel({ user }: { user: AuthUser }) {
  const [queues, setQueues] = useState<StaffQueues | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const activeTicket = queues?.active[0] ?? null;

  const refreshQueues = useCallback(async () => {
    if (!user.counterId) return;
    const body = await fetchJson<StaffQueues>(`/api/staff/queues?counterId=${user.counterId}`);
    setQueues(body);
  }, [user.counterId]);

  async function runAction(action: "next" | "start-service" | "complete" | "skip") {
    if (!user.counterId) {
      const message = "Staff belum diassign ke loket.";
      setError(message);
      return;
    }

    setLoadingAction(action);
    setError(null);

    try {
      const ticketId = activeTicket?.id;
      const payload =
        action === "next" ? { counterId: user.counterId } : { counterId: user.counterId, ticketId };

      if (action !== "next" && !ticketId) {
        throw new Error("Tidak ada tiket aktif.");
      }

      const body = await fetchJson<{ ticket?: Ticket | null; ticketId?: string; status?: Ticket["status"] }>(
        `/api/staff/${action}`,
        {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        }
      );
      await refreshQueues();
      if (action === "next" && body.ticket === null) {
        toast.info("Tidak ada antrian menunggu.");
      } else {
        toast.success(`${staffActionLabel(action)} berhasil.`);
      }
    } catch (requestError) {
      const message = getToastErrorMessage(requestError, "Aksi gagal.");
      setError(message);
    } finally {
      setLoadingAction(null);
    }
  }

  useEffect(() => {
    if (!user.counterId) return;
    let mounted = true;

    async function loadQueues() {
      try {
        const body = await fetchJson<StaffQueues>(`/api/staff/queues?counterId=${user.counterId}`);
        if (mounted) setQueues(body);
      } catch (requestError) {
        if (mounted) {
          setError(requestError instanceof Error ? requestError.message : "Gagal memuat antrian.");
        }
      }
    }

    void loadQueues();

    return () => {
      mounted = false;
    };
  }, [user.counterId]);

  useEffect(() => {
    const source = new EventSource("/api/queue/stream");
    const events = [
      "snapshot",
      "ticket.created",
      "ticket.called",
      "ticket.serving",
      "ticket.done",
      "ticket.skipped",
      "counter.updated",
    ];

    for (const eventName of events) {
      source.addEventListener(eventName, () => refreshQueues().catch(() => undefined));
    }

    return () => source.close();
  }, [refreshQueues]);

  return (
    <div className="space-y-6">
      {error ? (
        <Alert className="border-red-200 bg-red-50 text-red-700">
          <AlertDescription className="text-red-700">{error}</AlertDescription>
        </Alert>
      ) : null}

      <section className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <Card className="overflow-hidden">
          <CardHeader className="border-b bg-secondary">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <CardDescription>Loket aktif</CardDescription>
                <CardTitle className="mt-1 text-3xl">
                  {queues?.counter.code ?? "-"} {queues ? `(${queues.counter.serviceTypeCode})` : ""}
                </CardTitle>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Badge variant={queues?.counter.isOpen ? "success" : "muted"}>
                    {queues?.counter.isOpen ? "Buka" : "Tutup"}
                  </Badge>
                  <span className="text-sm text-muted-foreground">{queues?.counter.name ?? "Memuat data loket"}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => runAction("next")} disabled={loadingAction !== null}>
                  <UsersRound />
                  Panggil Berikutnya
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => runAction("start-service")}
                  disabled={loadingAction !== null || activeTicket?.status !== "CALLED"}
                >
                  <Activity />
                  Mulai
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => runAction("skip")}
                  disabled={loadingAction !== null || activeTicket?.status !== "CALLED"}
                >
                  <SkipForward />
                  Skip
                </Button>
                <Button
                  type="button"
                  variant="accent"
                  onClick={() => runAction("complete")}
                  disabled={loadingAction !== null || activeTicket?.status !== "SERVING"}
                >
                  <CheckCircle2 />
                  Selesai
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-5">
            <div className="rounded-lg border bg-card p-5">
              <p className="text-sm text-muted-foreground">Tiket aktif</p>
              {queues ? (
                <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-6xl font-bold tracking-normal text-primary">{activeTicket?.ticketNo ?? "-"}</p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {activeTicket?.status ?? "Belum ada tiket aktif"}
                    </p>
                  </div>
                  {activeTicket ? <Badge variant={statusVariant(activeTicket.status)}>{activeTicket.status}</Badge> : null}
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <Skeleton className="h-14 w-44" />
                  <Skeleton className="h-4 w-56" />
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Ringkasan hari ini</CardDescription>
            <CardTitle>Aktivitas Loket</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {[
              { label: "Menunggu", value: queues?.waiting.length ?? 0, icon: UsersRound, color: "text-primary" },
              { label: "Aktif", value: queues?.active.length ?? 0, icon: Activity, color: "text-accent" },
              { label: "Selesai", value: queues?.doneToday.length ?? 0, icon: TicketCheck, color: "text-emerald-600" },
              { label: "Skip", value: queues?.skippedToday.length ?? 0, icon: SkipForward, color: "text-slate-500" },
            ].map(({ label, value, icon: Icon, color }) => (
              <div key={label} className="flex items-center justify-between rounded-lg bg-muted/60 p-4">
                <div className="flex items-center gap-3">
                  <div className={`flex size-10 items-center justify-center rounded-lg bg-card ${color}`}>
                    <Icon className="size-5" />
                  </div>
                  <p className="text-sm font-medium">{label}</p>
                </div>
                <p className="text-2xl font-bold">{value}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      <div className="grid gap-4 xl:grid-cols-4">
        <TicketList title="Menunggu" tickets={queues?.waiting ?? []} />
        <TicketList title="Aktif" tickets={queues?.active ?? []} />
        <TicketList title="Selesai Hari Ini" tickets={queues?.doneToday ?? []} />
        <TicketList title="Skip Hari Ini" tickets={queues?.skippedToday ?? []} />
      </div>
    </div>
  );
}

function AdminPanel({ view }: { view: AdminView }) {
  const [counters, setCounters] = useState<Counter[]>([]);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [savingCounterId, setSavingCounterId] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [creatingUser, setCreatingUser] = useState(false);
  const [creatingCounter, setCreatingCounter] = useState(false);
  const [newUser, setNewUser] = useState<NewUserForm>({
    email: "",
    fullName: "",
    password: "",
    role: "STAFF",
    counterId: "",
  });
  const [newCounter, setNewCounter] = useState<NewCounterForm>({
    code: "",
    name: "",
    serviceTypeCode: "TELLER",
  });

  const refreshAdminData = useCallback(async () => {
    const [counterBody, userBody] = await Promise.all([
      fetchJson<{ counters: Counter[] }>("/api/admin/counters"),
      fetchJson<{ users: ManagedUser[] }>("/api/admin/users"),
    ]);
    setCounters(counterBody.counters);
    setUsers(userBody.users);
  }, []);

  async function updateCounter(counter: Counter, patch: Partial<Counter>) {
    setSavingCounterId(counter.id);
    setError(null);

    try {
      await fetchJson(`/api/admin/counters/${counter.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isOpen: patch.isOpen ?? counter.isOpen,
          serviceTypeCode: patch.serviceTypeCode ?? counter.serviceTypeCode,
        }),
      });
      await refreshAdminData();
      toast.success("Loket berhasil diperbarui.");
    } catch (requestError) {
      const message = getToastErrorMessage(requestError, "Gagal update loket.");
      setError(message);
    } finally {
      setSavingCounterId(null);
    }
  }

  async function createCounter() {
    setCreatingCounter(true);
    setError(null);

    try {
      await fetchJson("/api/admin/counters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newCounter),
      });
      setNewCounter({ code: "", name: "", serviceTypeCode: "TELLER" });
      await refreshAdminData();
      toast.success("Loket berhasil ditambahkan.");
    } catch (requestError) {
      const message = getToastErrorMessage(requestError, "Gagal membuat loket.");
      setError(message);
    } finally {
      setCreatingCounter(false);
    }
  }

  async function createUser() {
    setCreatingUser(true);
    setError(null);

    try {
      await fetchJson("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newUser,
          counterId: newUser.role === "STAFF" ? newUser.counterId : null,
        }),
      });
      setNewUser({ email: "", fullName: "", password: "", role: "STAFF", counterId: "" });
      await refreshAdminData();
      toast.success("User berhasil ditambahkan.");
    } catch (requestError) {
      const message = getToastErrorMessage(requestError, "Gagal membuat user.");
      setError(message);
    } finally {
      setCreatingUser(false);
    }
  }

  async function updateUser(user: ManagedUser, patch: Partial<ManagedUser> & { password?: string }) {
    setSavingUserId(user.id);
    setError(null);

    try {
      await fetchJson(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: patch.role ?? user.role,
          counterId: (patch.role ?? user.role) === "STAFF" ? patch.counterId ?? user.counterId : null,
          isActive: patch.isActive ?? user.isActive,
          password: patch.password,
        }),
      });
      await refreshAdminData();
      toast.success(patch.password ? "Password berhasil direset." : "User berhasil diperbarui.");
    } catch (requestError) {
      const message = getToastErrorMessage(requestError, "Gagal update user.");
      setError(message);
    } finally {
      setSavingUserId(null);
    }
  }

  useEffect(() => {
    let mounted = true;

    async function loadAdminData() {
      try {
        const [counterBody, userBody] = await Promise.all([
          fetchJson<{ counters: Counter[] }>("/api/admin/counters"),
          fetchJson<{ users: ManagedUser[] }>("/api/admin/users"),
        ]);
        if (mounted) {
          setCounters(counterBody.counters);
          setUsers(userBody.users);
        }
      } catch (requestError) {
        if (mounted) {
          setError(requestError instanceof Error ? requestError.message : "Gagal memuat dashboard.");
        }
      }
    }

    void loadAdminData();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const source = new EventSource("/api/queue/stream");
    const events = [
      "snapshot",
      "ticket.created",
      "ticket.called",
      "ticket.serving",
      "ticket.done",
      "ticket.skipped",
      "counter.updated",
    ];

    for (const eventName of events) {
      source.addEventListener(eventName, () => refreshAdminData().catch(() => undefined));
    }

    return () => source.close();
  }, [refreshAdminData]);

  return (
    <div className="space-y-6">
      {error ? (
        <Alert className="border-red-200 bg-red-50 text-red-700">
          <AlertDescription className="text-red-700">{error}</AlertDescription>
        </Alert>
      ) : null}

      {view === "users" ? (
      <section>
        <Card>
          <CardHeader className="border-b">
            <CardDescription>Staff dan administrator</CardDescription>
            <CardTitle className="flex items-center gap-2">
              <UserCog className="size-5 text-primary" />
              Manajemen User
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 pt-5">
            <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 md:grid-cols-2 xl:grid-cols-5">
              <div className="space-y-2 xl:col-span-1">
                <Label htmlFor="new-full-name">Nama</Label>
                <Input
                  id="new-full-name"
                  value={newUser.fullName}
                  onChange={(event) => setNewUser((value) => ({ ...value, fullName: event.target.value }))}
                  placeholder="Nama lengkap"
                />
              </div>
              <div className="space-y-2 xl:col-span-1">
                <Label htmlFor="new-email">Email</Label>
                <Input
                  id="new-email"
                  type="email"
                  value={newUser.email}
                  onChange={(event) => setNewUser((value) => ({ ...value, email: event.target.value }))}
                  placeholder="staff@bank.local"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-password">Password</Label>
                <Input
                  id="new-password"
                  type="password"
                  value={newUser.password}
                  onChange={(event) => setNewUser((value) => ({ ...value, password: event.target.value }))}
                  placeholder="Minimal 8 karakter"
                />
              </div>
              <div className="space-y-2">
                <Label>Role</Label>
                <Select
                  value={newUser.role}
                  onValueChange={(value) =>
                    setNewUser((user) => ({
                      ...user,
                      role: value as UserRole,
                      counterId: value === "STAFF" ? user.counterId : "",
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="STAFF">Staff</SelectItem>
                    <SelectItem value="ADMIN">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Loket</Label>
                <Select
                  value={newUser.counterId}
                  onValueChange={(value) => setNewUser((user) => ({ ...user, counterId: value }))}
                  disabled={newUser.role !== "STAFF" || !counters.length}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih loket" />
                  </SelectTrigger>
                  <SelectContent>
                    {counters.map((counter) => (
                      <SelectItem key={counter.id} value={counter.id}>
                        {counter.code} - {counter.serviceTypeCode}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="md:col-span-2 xl:col-span-5">
                <Button type="button" onClick={createUser} disabled={creatingUser}>
                  <UserPlus />
                  Tambah User
                </Button>
              </div>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Loket</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <div className="font-semibold">{user.fullName}</div>
                      <div className="text-xs text-muted-foreground">{user.email}</div>
                    </TableCell>
                    <TableCell className="min-w-32">
                      <Select
                        value={user.role}
                        onValueChange={(value) =>
                          updateUser(user, {
                            role: value as UserRole,
                            counterId: value === "STAFF" ? user.counterId ?? counters[0]?.id ?? null : null,
                          })
                        }
                        disabled={savingUserId === user.id}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="STAFF">Staff</SelectItem>
                          <SelectItem value="ADMIN">Admin</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="min-w-44">
                      {user.role === "STAFF" ? (
                        <Select
                          value={user.counterId ?? ""}
                          onValueChange={(value) => updateUser(user, { counterId: value })}
                          disabled={savingUserId === user.id || !counters.length}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Pilih loket" />
                          </SelectTrigger>
                          <SelectContent>
                            {counters.map((counter) => (
                              <SelectItem key={counter.id} value={counter.id}>
                                {counter.code} - {counter.serviceTypeCode}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className="text-sm text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.isActive ? "success" : "muted"}>
                        {user.isActive ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => updateUser(user, { isActive: !user.isActive })}
                          disabled={savingUserId === user.id}
                        >
                          {user.isActive ? "Nonaktifkan" : "Aktifkan"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const password = window.prompt("Password baru minimal 8 karakter");
                            if (password) void updateUser(user, { password });
                          }}
                          disabled={savingUserId === user.id}
                        >
                          <Save />
                          Reset
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </section>
      ) : null}

      {view === "counters" ? (
      <section className="space-y-6">
        <Card>
          <CardHeader className="border-b">
            <CardDescription>Registrasi loket operasional</CardDescription>
            <CardTitle className="flex items-center gap-2">
              <Plus className="size-5 text-primary" />
              Tambah Loket
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-5">
            <div className="space-y-2">
              <Label htmlFor="counter-code">Kode Loket</Label>
              <Input
                id="counter-code"
                value={newCounter.code}
                onChange={(event) => setNewCounter((counter) => ({ ...counter, code: event.target.value }))}
                placeholder="T2"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="counter-name">Nama Loket</Label>
              <Input
                id="counter-name"
                value={newCounter.name}
                onChange={(event) => setNewCounter((counter) => ({ ...counter, name: event.target.value }))}
                placeholder="Loket Teller 2"
              />
            </div>
            <div className="space-y-2">
              <Label>Layanan</Label>
              <Select
                value={newCounter.serviceTypeCode}
                onValueChange={(value) =>
                  setNewCounter((counter) => ({ ...counter, serviceTypeCode: value as "TELLER" | "CS" }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="TELLER">Teller</SelectItem>
                  <SelectItem value="CS">Customer Service</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="button" onClick={createCounter} disabled={creatingCounter}>
              <Plus />
              Tambah Loket
            </Button>
          </CardContent>
        </Card>

      </section>
      ) : null}

      {view !== "users" ? (
      <Card>
        <CardHeader className="flex flex-col gap-4 border-b sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardDescription>Monitoring realtime</CardDescription>
            <CardTitle>Manajemen Loket</CardTitle>
          </div>
          <Button type="button" variant="outline" onClick={() => refreshAdminData().catch(() => undefined)}>
            <RefreshCw />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Loket</TableHead>
                <TableHead>Layanan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Tiket Aktif</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {counters.map((counter) => (
                <TableRow key={counter.id}>
                  <TableCell>
                    <div className="font-semibold">{counter.code}</div>
                    <div className="text-xs text-muted-foreground">{counter.name}</div>
                  </TableCell>
                  <TableCell className="min-w-44">
                    <Select
                      value={counter.serviceTypeCode}
                      onValueChange={(value) =>
                        updateCounter(counter, { serviceTypeCode: value as "TELLER" | "CS" })
                      }
                      disabled={savingCounterId === counter.id}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih layanan" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="TELLER">Teller</SelectItem>
                        <SelectItem value="CS">Customer Service</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <Badge variant={counter.isOpen ? "success" : "muted"}>{counter.isOpen ? "Buka" : "Tutup"}</Badge>
                  </TableCell>
                  <TableCell>
                    {counter.currentTicket ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{counter.currentTicket.ticketNo}</span>
                        <Badge variant={statusVariant(counter.currentTicket.status)}>{counter.currentTicket.status}</Badge>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant={counter.isOpen ? "outline" : "default"}
                      size="sm"
                      onClick={() => updateCounter(counter, { isOpen: !counter.isOpen })}
                      disabled={savingCounterId === counter.id}
                    >
                      {counter.isOpen ? "Tutup" : "Buka"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!counters.length ? (
                <TableRow>
                  <TableCell colSpan={5}>
                    <div className="p-8 text-center text-sm text-muted-foreground">Memuat data loket...</div>
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      ) : null}
    </div>
  );
}

export default function DashboardClient({
  user,
  adminView = "dashboard",
}: {
  user: AuthUser;
  adminView?: AdminView;
}) {
  const adminTitles: Record<AdminView, string> = {
    dashboard: "Manajemen Loket",
    users: "Manajemen User",
    counters: "Tambah Loket",
  };
  const roleLabel = user.role === "ADMIN" ? adminTitles[adminView] : "Staff Dashboard";
  const navItemClass = (active: boolean) =>
    active
      ? "flex items-center gap-3 rounded-lg bg-primary px-3 py-2.5 text-sm font-bold text-white shadow-sm shadow-primary/20"
      : "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-500 transition-all hover:bg-slate-100 hover:text-slate-900";

  return (
    <main className="min-h-screen bg-background">
      <div className="grid min-h-screen lg:grid-cols-[260px_1fr]">
        <aside className="hidden border-r bg-card lg:block">
          <div className="flex h-full flex-col p-5">
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-lg bg-primary font-bold text-primary-foreground">
                BRI
              </div>
              <div>
                <p className="font-semibold text-foreground">Queue Console</p>
                <p className="text-xs text-muted-foreground">Sistem Antrian Teller</p>
              </div>
            </div>
            <Separator className="my-5" />
            <nav className="space-y-1.5">
              {user.role === "ADMIN" ? (
                <>
                  <a href="/dashboard" className={navItemClass(adminView === "dashboard")}>
                    <MonitorCog className="size-4" />
                    Manajemen Loket
                  </a>
                  <a href="/dashboard/users" className={navItemClass(adminView === "users")}>
                    <UserCog className="size-4" />
                    Manajemen User
                  </a>
                  <a href="/dashboard/counters" className={navItemClass(adminView === "counters")}>
                    <Plus className="size-4" />
                    Tambah Loket
                  </a>
                </>
              ) : (
                <div className={navItemClass(true)}>
                  <Building2 className="size-4" />
                  {roleLabel}
                </div>
              )}
              <a
                href="/queue"
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-500 transition-all hover:bg-slate-100 hover:text-slate-900"
              >
                <MonitorCog className="size-4" />
                Layar Antrian
              </a>
            </nav>
            <div className="mt-auto rounded-xl bg-slate-50 p-4 border border-slate-100">
              <p className="text-[10px] font-black uppercase tracking-widest text-primary">Session Aktif</p>
              <p className="mt-2 text-sm font-bold text-slate-900">{user.fullName}</p>
              <p className="text-xs font-medium text-slate-500">{user.role}</p>
            </div>
          </div>
        </aside>

        <section className="flex min-w-0 flex-col">
          <header className="border-b bg-white">
            <div className="flex flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant={user.role === "ADMIN" ? "default" : "accent"} className="font-bold tracking-wider px-2.5">
                    {user.role}
                  </Badge>
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Realtime Operations</span>
                </div>
                <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-900">{roleLabel}</h1>
              </div>
              <LogoutButton />
            </div>
          </header>

          <div className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
            {user.role === "ADMIN" ? <AdminPanel view={adminView} /> : <StaffPanel user={user} />}
          </div>
        </section>
      </div>
    </main>
  );
}
