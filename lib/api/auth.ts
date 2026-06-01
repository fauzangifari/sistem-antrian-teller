import { UserRole } from "@prisma/client";

import { getCurrentUser } from "@/lib/auth/session";

export async function requireUser(allowedRoles?: UserRole[]) {
  const user = await getCurrentUser();

  if (!user) {
    return { user: null, status: "unauthorized" as const };
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return { user: null, status: "forbidden" as const };
  }

  return { user, status: "ok" as const };
}

