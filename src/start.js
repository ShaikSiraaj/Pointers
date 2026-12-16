import { createStart } from "@tanstack/react-start";
import { authMiddleware, dbRequestMiddleware } from "@/lib/auth-middleware";

// Every server function and server route gets `context.getDb()`.
export const startInstance = createStart(() => ({
  requestMiddleware: [dbRequestMiddleware],
  functionMiddleware: [authMiddleware],
}));
