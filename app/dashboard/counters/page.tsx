import { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth/session";

import DashboardClient from "../dashboard-client";

export default async function DashboardCountersPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role !== UserRole.ADMIN) {
    redirect("/dashboard");
  }

  return <DashboardClient user={user} adminView="counters" />;
}
