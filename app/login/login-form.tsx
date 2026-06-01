"use client";

import { AlertCircle, ArrowRight, LockKeyhole, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

async function getLoginErrorMessage(response: Response) {
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    return body.error?.message ?? "Login gagal.";
  } catch {
    return "Login gagal. Server tidak mengirim response yang valid.";
  }
}

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const message = await getLoginErrorMessage(response);
        setError(message);
        setLoading(false);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      const message = "Login gagal. Periksa koneksi aplikasi atau database.";
      setError(message);
      setLoading(false);
    }
  }

  return (
    <Card className="border-none bg-transparent shadow-none">
      <CardHeader className="px-0 pt-0">
        <CardTitle className="text-3xl font-bold tracking-tight text-foreground">
          Selamat Datang
        </CardTitle>
        <CardDescription className="text-base">
          Silakan masuk dengan akun petugas atau admin Anda.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="h-11 pl-9"
                placeholder="nama@bank.local"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="h-11 pl-9"
                placeholder="••••••••"
              />
            </div>
          </div>
          {error ? (
            <Alert className="border-red-200 bg-red-50 text-red-700 py-2">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-red-700">{error}</AlertDescription>
            </Alert>
          ) : null}
          <Button type="submit" disabled={loading} className="h-11 w-full text-base font-semibold">
            {loading ? "Memproses..." : "Masuk ke Dashboard"}
            {!loading && <ArrowRight className="ml-2 size-4" />}
          </Button>
          <div className="mt-6 rounded-lg bg-muted/50 p-4 text-xs text-muted-foreground border">
            <p className="font-semibold text-foreground mb-1">Butuh bantuan?</p>
            Hubungi administrator sistem jika Anda lupa kredensial atau mengalami kendala akses.
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
