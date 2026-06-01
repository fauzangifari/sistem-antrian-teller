import { ActorRole, UserRole } from "@prisma/client";
import { hash } from "bcryptjs";
import { NextResponse } from "next/server";

import { requireUser } from "@/lib/api/auth";
import { forbidden, invalidPayload, unauthorized } from "@/lib/api/responses";
import { prisma } from "@/lib/prisma";

type UserPayload = {
  email?: unknown;
  password?: unknown;
  fullName?: unknown;
  role?: unknown;
  counterId?: unknown;
};

function parseRole(value: unknown) {
  if (value === UserRole.ADMIN || value === UserRole.STAFF) return value;
  return null;
}

function parseCounterId(value: unknown) {
  if (value === null || value === "") return null;
  return typeof value === "string" ? value : undefined;
}

function userResponse(user: Awaited<ReturnType<typeof getUsers>>[number]) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    counterId: user.counterId,
    isActive: user.isActive,
    counter: user.counter
      ? {
          id: user.counter.id,
          code: user.counter.code,
          name: user.counter.name,
          serviceTypeCode: user.counter.serviceType.code,
        }
      : null,
  };
}

async function getUsers() {
  return prisma.user.findMany({
    include: {
      counter: {
        include: {
          serviceType: true,
        },
      },
    },
    orderBy: [{ role: "asc" }, { fullName: "asc" }],
  });
}

export async function GET() {
  const auth = await requireUser([UserRole.ADMIN]);

  if (auth.status === "unauthorized") return unauthorized();
  if (auth.status === "forbidden") return forbidden();

  const users = await getUsers();
  return NextResponse.json({ users: users.map(userResponse) });
}

export async function POST(request: Request) {
  const auth = await requireUser([UserRole.ADMIN]);

  if (auth.status === "unauthorized") return unauthorized();
  if (auth.status === "forbidden") return forbidden();

  const payload = (await request.json()) as UserPayload;
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const fullName = typeof payload.fullName === "string" ? payload.fullName.trim() : "";
  const password = typeof payload.password === "string" ? payload.password : "";
  const role = parseRole(payload.role);
  const counterId = parseCounterId(payload.counterId);

  if (!email || !fullName || !password || !role) {
    return invalidPayload("email, fullName, password, dan role wajib diisi.");
  }

  if (password.length < 8) {
    return invalidPayload("Password minimal 8 karakter.");
  }

  if (role === UserRole.STAFF && !counterId) {
    return invalidPayload("counterId wajib dipilih untuk staff.");
  }

  if (role === UserRole.ADMIN && counterId) {
    return invalidPayload("Admin tidak perlu diassign ke loket.");
  }

  if (counterId) {
    const counter = await prisma.counter.findUnique({ where: { id: counterId } });
    if (!counter) return invalidPayload("Loket tidak ditemukan.");
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return invalidPayload("Email sudah terdaftar.");

  const user = await prisma.user.create({
    data: {
      email,
      fullName,
      role,
      counterId: role === UserRole.STAFF ? counterId : null,
      passwordHash: await hash(password, 12),
      isActive: true,
    },
    include: {
      counter: {
        include: {
          serviceType: true,
        },
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      actorRole: ActorRole.ADMIN,
      action: "user.created",
      payload: { actorId: auth.user.id, userId: user.id, role: user.role, counterId: user.counterId },
    },
  });

  return NextResponse.json({ user: userResponse(user) }, { status: 201 });
}
