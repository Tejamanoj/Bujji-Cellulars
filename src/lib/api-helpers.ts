import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/lib/auth";

export class HttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const INTERNAL_ERROR_PATTERN =
  /EROFS|EACCES|ENOENT|\/var\/task|Prisma|Can't reach database|P10\d\d|P20\d\d|ECONNREFUSED|ETIMEDOUT|sslmode/i;

export function handleApiError(error: unknown) {
  if (error instanceof AuthError || error instanceof HttpError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: error.issues[0]?.message || "Invalid input provided." },
      { status: 400 }
    );
  }
  if (error instanceof Error) {
    if (INTERNAL_ERROR_PATTERN.test(error.message)) {
      console.error("[api] Sanitized internal error:", error.name);
      return NextResponse.json(
        { error: "Service is temporarily unavailable. Please try again in a moment." },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  console.error("[api] Unexpected non-Error failure.");
  return NextResponse.json(
    { error: "An unexpected server error occurred." },
    { status: 500 }
  );
}
