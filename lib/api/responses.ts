import { NextResponse } from "next/server";

export function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export function invalidPayload(message = "Payload tidak valid.") {
  return errorResponse("INVALID_PAYLOAD", message, 400);
}

export function unauthorized() {
  return errorResponse("UNAUTHORIZED", "Sesi tidak valid atau sudah habis.", 401);
}

export function forbidden() {
  return errorResponse("FORBIDDEN", "Akses tidak diizinkan untuk role ini.", 403);
}

export function tooManyRequests(headers?: HeadersInit) {
  return NextResponse.json(
    { error: { code: "RATE_LIMITED", message: "Terlalu banyak request. Coba lagi beberapa saat." } },
    { status: 429, headers }
  );
}
