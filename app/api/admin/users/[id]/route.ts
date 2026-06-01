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
  isActive?: unknown;
};

function parseRole(value: unknown) {
  if (value === undefined) return undefined;
  if (value === UserRole.ADMIN || value === UserRole.STAFF) return value;
  return null;
}

function parseCounterId(value: unknown) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  return typeof value === "string" ? value : false;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser([UserRole.ADMIN]);

  if (auth.status === "unauthorized") return unauthorized();
  if (auth.status === "forbidden") return forbidden();

  const { id } = await params;
  const payload = (await request.json()) as UserPayload;
  const existing = await prisma.user.findUnique({ where: { id } });

  if (!existing) {
    return invalidPayload("User tidak ditemukan.");
  }

  const email =
    payload.email === undefined
      ? undefined
      : typeof payload.email === "string"
        ? payload.email.trim().toLowerCase()
        : "";
  const fullName =
    payload.fullName === undefined
      ? undefined
      : typeof payload.fullName === "string"
        ? payload.fullName.trim()
        : "";
  const role = parseRole(payload.role);
  const counterId = parseCounterId(payload.counterId);
  const password =
    payload.password === undefined
      ? undefined
      : typeof payload.password === "string"
        ? payload.password
        : "";

  if (email === "" || fullName === "" || role === null || counterId === false || password === "") {
    return invalidPayload();
  }

  if (payload.isActive !== undefined && typeof payload.isActive !== "boolean") {
    return invalidPayload("isActive harus boolean.");
  }

  if (password !== undefined && password.length < 8) {
    return invalidPayload("Password minimal 8 karakter.");
  }

  const nextRole = role ?? existing.role;
  const nextCounterId = counterId === undefined ? existing.counterId : counterId;

  if (nextRole === UserRole.ADMIN && nextCounterId) {
    return invalidPayload("Admin tidak perlu diassign ke loket.");
  }

  if (nextRole === UserRole.STAFF && !nextCounterId) {
    return invalidPayload("counterId wajib dipilih untuk staff.");
  }

  if (nextCounterId) {
    const counter = await prisma.counter.findUnique({ where: { id: nextCounterId } });
    if (!counter) return invalidPayload("Loket tidak ditemukan.");
  }

  if (email && email !== existing.email) {
    const emailOwner = await prisma.user.findUnique({ where: { email } });
    if (emailOwner) return invalidPayload("Email sudah terdaftar.");
  }

  const user = await prisma.user.update({
    where: { id },
    data: {
      email,
      fullName,
      role: role ?? undefined,
      counterId: nextRole === UserRole.STAFF ? nextCounterId : null,
      isActive: payload.isActive,
      passwordHash: password ? await hash(password, 12) : undefined,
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
      action: "user.updated",
      payload: { actorId: auth.user.id, userId: user.id, role: user.role, counterId: user.counterId },
    },
  });

  return NextResponse.json({
    user: {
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
    },
  });
}
