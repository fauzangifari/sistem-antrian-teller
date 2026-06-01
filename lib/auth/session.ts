import { createHash, randomBytes } from "node:crypto";

import { UserRole } from "@prisma/client";
import { cookies } from "next/headers";

import { SESSION_COOKIE_NAME, SESSION_TTL_MS } from "@/lib/auth/constants";
import { prisma } from "@/lib/prisma";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export type AuthUser = {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  counterId: string | null;
};

export async function createSession(userId: string) {
  const sessionToken = randomBytes(48).toString("hex");
  const tokenHash = hashToken(sessionToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  return { sessionToken, expiresAt };
}

export async function deleteSessionByToken(sessionToken: string) {
  await prisma.session.deleteMany({
    where: {
      tokenHash: hashToken(sessionToken),
    },
  });
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!sessionToken) {
    return null;
  }

  const session = await prisma.session
    .findUnique({
      where: { tokenHash: hashToken(sessionToken) },
      include: { user: true },
    })
    .catch((error) => {
      console.error("Failed to read session.", error);
      return null;
    });

  if (!session) {
    return null;
  }

  if (session.expiresAt <= new Date()) {
    await prisma.session.delete({ where: { id: session.id } });
    return null;
  }

  if (!session.user.isActive) {
    return null;
  }

  return {
    id: session.user.id,
    email: session.user.email,
    fullName: session.user.fullName,
    role: session.user.role,
    counterId: session.user.counterId,
  };
}
