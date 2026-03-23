import { handlers } from "@/lib/auth"
import { rateLimit, getClientIp } from "@/lib/rate-limit"

export const GET = handlers.GET

export async function POST(req: Request) {
  // Rate limit login attempts (credentials callback only)
  if (new URL(req.url).pathname.includes("callback/credentials")) {
    const ip = getClientIp(req);
    const result = rateLimit(`login:${ip}`, 5, 15 * 60 * 1000); // 5 attempts / 15 min
    if (!result.success) {
      return Response.json(
        { error: "Muitas tentativas de login. Tente novamente em alguns minutos." },
        {
          status: 429,
          headers: { "Retry-After": String(Math.ceil(result.retryAfterMs / 1000)) },
        }
      );
    }
  }
  return handlers.POST(req);
}
