import { createMiddleware } from "@tanstack/react-start";
import { getRequest, setResponseStatus } from "@tanstack/react-start/server";
import { supabase } from "@/lib/supabase";

// Both middlewares hand handlers a lazy `context.getDb()` (server-side data access).

async function withServerDb(next) {
  const { getServerDb } = await import("@/lib/db.server");
  return next({ context: { getDb: getServerDb } });
}

// Sends the signed-in visitor's Supabase access token with every server-function call.
export const authMiddleware = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    let token = null;
    if (typeof window !== "undefined") {
      const { data } = await supabase.auth.getSession();
      token = data.session?.access_token ?? null;
    }
    return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
  })
  .server(({ next }) => withServerDb(next));

// Gives server routes (src/routes/api/*) the same `context.getDb()`.
export const dbRequestMiddleware = createMiddleware({ type: "request" }).server(({ next }) => withServerDb(next));

// Add to a server function that needs a signed-in caller; sets `context.user`:
//   createServerFn().middleware([requireUser]).handler(({ context }) => context.user.id)
export const requireUser = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { authenticate } = await import("@/lib/db.server");
  const user = await authenticate(getRequest());
  if (!user) {
    setResponseStatus(401);
    throw Object.assign(new Error("Unauthorized"), { status: 401, code: "UNAUTHORIZED" });
  }
  const { apiLimiter } = await import("@/lib/rate-limit");
  const limit = apiLimiter.check(`user:${user.id}`);
  if (!limit.allowed) {
    setResponseStatus(429);
    throw Object.assign(new Error("Too many requests. Please slow down."), { status: 429, code: "RATE_LIMITED", retryAfter: limit.retryAfterSeconds });
  }
  return next({ context: { user } });
});

export const requireUserRoute = createMiddleware({ type: "request" }).server(async ({ next, request }) => {
  const { authenticate } = await import("@/lib/db.server");
  const user = await authenticate(request);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return next({ context: { user } });
});
