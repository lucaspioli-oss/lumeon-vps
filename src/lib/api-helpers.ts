import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";
import type { Session } from "next-auth";

export type AuthedHandler<T> = (
  data: T,
  session: Session,
  request: NextRequest,
) => Promise<NextResponse>;

export type AuthedQueryHandler<T> = (
  data: T,
  session: Session,
  request: NextRequest,
) => Promise<NextResponse>;

/**
 * Wraps a route handler that requires auth + Zod validation of the JSON body.
 * - 401 if no session
 * - 400 if body is invalid JSON or fails the schema
 * - calls handler(data, session, request) on success
 */
export function withValidation<T>(
  schema: z.ZodSchema<T>,
  handler: AuthedHandler<T>,
) {
  return async (request: NextRequest) => {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
        { status: 400 },
      );
    }

    return handler(parsed.data, session, request);
  };
}

/**
 * Variant for routes with dynamic params (e.g. /[id]).
 */
export function withValidationAndParams<T, P>(
  schema: z.ZodSchema<T>,
  handler: (
    data: T,
    session: Session,
    request: NextRequest,
    params: P,
  ) => Promise<NextResponse>,
) {
  return async (
    request: NextRequest,
    context: { params: Promise<P> },
  ) => {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
        { status: 400 },
      );
    }

    const params = await context.params;
    return handler(parsed.data, session, request, params);
  };
}

/**
 * Validates query string params against a Zod schema.
 * Returns either { data } on success or a NextResponse on failure.
 */
export function parseQuery<T>(
  request: NextRequest,
  schema: z.ZodSchema<T>,
): { ok: true; data: T } | { ok: false; response: NextResponse } {
  const { searchParams } = new URL(request.url);
  const params: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    params[key] = value;
  });

  const parsed = schema.safeParse(params);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Invalid query params",
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
        { status: 400 },
      ),
    };
  }
  return { ok: true, data: parsed.data };
}

/**
 * Standard authenticated wrapper for GET handlers (no body validation).
 */
export async function requireAuth(): Promise<
  { ok: true; session: Session } | { ok: false; response: NextResponse }
> {
  const session = await auth();
  if (!session?.user?.id) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return { ok: true, session };
}

/**
 * Igual a `requireAuth`, mas também exige plano ativo — para handlers de
 * ESCRITA. Mesma forma de retorno, então dá para trocar `requireAuth()` por
 * `requireAuthWithPlan()` sem mexer no resto do handler.
 *
 * Leitura continua com `requireAuth`: quem perdeu o plano ainda vê os próprios
 * dados, só não grava mais.
 */
export async function requireAuthWithPlan(): Promise<
  { ok: true; session: Session } | { ok: false; response: NextResponse }
> {
  const result = await requireActivePlan();
  if (result.blocked) return { ok: false, response: result.response };
  return { ok: true, session: result.session };
}

/**
 * Standard error response for unexpected failures. Logs server-side
 * but does not leak internals to the client.
 */
export function serverError(operation: string, error: unknown): NextResponse {
  console.error(`[${operation}]`, error);
  return NextResponse.json(
    { error: `Failed to ${operation}` },
    { status: 500 },
  );
}
