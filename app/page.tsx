import { LayoutDashboard, MonitorSpeaker } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import HomeClient from "./home-client";

export default function Home() {
  return (
    <main className="min-h-screen bg-[linear-gradient(135deg,#f7f9fc_0%,#eef4fb_48%,#fff7f0_100%)]">
      <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground shadow-sm">
              BRI
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Sistem Antrian Teller</p>
              <p className="text-xs text-muted-foreground">Single Branch Queue Console</p>
            </div>
          </div>
          <Badge variant="secondary" className="hidden sm:inline-flex">
            MVP Realtime
          </Badge>
        </header>

        <section className="grid flex-1 items-center gap-8 py-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="max-w-2xl">
            <Badge variant="accent" className="mb-5">
              Bank BRI Queue Experience
            </Badge>
            <h1 className="text-4xl font-bold tracking-normal text-foreground sm:text-5xl">
              Portal antrian yang rapi untuk nasabah, petugas, dan admin.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground">
              Kelola pengambilan nomor, pemanggilan loket, dan monitoring harian dalam satu
              pengalaman yang bersih dan mudah dipindai.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <a href="/queue">
                  <MonitorSpeaker />
                  Layar Antrian
                </a>
              </Button>
              <Button asChild variant="outline" size="lg">
                <a href="/login">
                  <LayoutDashboard />
                  Login Dashboard
                </a>
              </Button>
            </div>
          </div>

          <HomeClient />
        </section>
      </div>
    </main>
  );
}
