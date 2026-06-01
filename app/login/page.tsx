import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth/session";

import LoginForm from "./login-form";

export default async function LoginPage() {
  const user = await getCurrentUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <main className="flex min-h-screen flex-col lg:flex-row">
      {/* Brand Side */}
      <section className="relative hidden w-full items-center justify-center bg-primary p-12 lg:flex lg:w-1/2">
        <div className="relative z-10 max-w-lg text-white">
          <div className="mb-10 flex items-center gap-4">
            <div className="flex size-14 items-center justify-center rounded-xl bg-white font-bold text-primary shadow-lg text-xl">
              BRI
            </div>
            <div>
              <p className="text-xl font-bold tracking-tight">Sistem Antrian Teller</p>
              <p className="text-blue-200/80 font-medium">Operational Excellence</p>
            </div>
          </div>
          <h1 className="text-5xl font-extrabold tracking-tight leading-[1.1] text-white">
            Solusi Manajemen Antrian Real-time.
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-blue-50/90 font-medium">
            Kelola layanan loket dengan efisien. Pantau status antrian, panggil nasabah, 
            dan pantau performa layanan dalam satu dashboard terintegrasi.
          </p>
          <div className="mt-12 flex gap-12 border-t border-white/20 pt-8">
            <div>
              <p className="text-3xl font-black text-white">Real-time</p>
              <p className="text-sm font-semibold text-blue-200">Monitoring Status</p>
            </div>
            <div>
              <p className="text-3xl font-black text-white">Integrated</p>
              <p className="text-sm font-semibold text-blue-200">Staff & Admin Panel</p>
            </div>
          </div>
        </div>
        {/* Subtle background decoration */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.12),transparent_60%)]" />
      </section>

      {/* Form Side */}
      <section className="flex w-full items-center justify-center bg-background p-6 lg:w-1/2 lg:p-12">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-primary font-bold text-primary-foreground">
                BRI
              </div>
              <p className="font-bold text-foreground">Sistem Antrian</p>
            </div>
          </div>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
