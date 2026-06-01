import { compare } from "bcryptjs";
import { NextResponse } from "next/server";

import { rateLimit, rateLimitHeaders } from "@/lib/api/rate-limit";
import { invalidPayload, tooManyRequests } from "@/lib/api/responses";
import { SESSION_COOKIE_NAME } from "@/lib/auth/constants";
import { createSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

type LoginPayload = {
  email?: string;
  password?: string;
};

export async function POST(request: Request) {
  const loginLimit = rateLimit(request, "auth:login", {
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });

  if (!loginLimit.allowed) {
    return tooManyRequests(rateLimitHeaders(loginLimit));
  }

  const payload = (await request.json()) as LoginPayload;
  const email = payload.email?.trim().toLowerCase();
  const password = payload.password ?? "";

  if (!email || !password) {
    return invalidPayload("Email dan password wajib diisi.");
  }

  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user || !user.isActive) {
    return NextResponse.json(
      { error: { code: "INVALID_CREDENTIALS", message: "Email atau password salah." } },
      { status: 401 }
    );
  }

  const isValid = await compare(password, user.passwordHash);

  if (!isValid) {
    return NextResponse.json(
      { error: { code: "INVALID_CREDENTIALS", message: "Email atau password salah." } },
      { status: 401 }
    );
  }

  const { sessionToken, expiresAt } = await createSession(user.id);
  const response = NextResponse.json({
    user: {
      id: user.id,
      fullName: user.fullName,
      role: user.role,
      counterId: user.counterId,
    },
  });

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: sessionToken,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires: expiresAt,
    path: "/",
  });

  return response;
}
