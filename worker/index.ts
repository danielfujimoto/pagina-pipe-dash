import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { runScheduled } from "./cron.ts";
import type { AppEnv, Env } from "./env.ts";
import { MAX_JSON_BYTES, Refusal, sameOrigin, securityHeaders } from "./lib/http.ts";
import { api } from "./routes/api.ts";
import { auth } from "./routes/auth.ts";
import { publicApi } from "./routes/public.ts";

const app = new Hono<AppEnv>();

app.onError((error, c) => {
  if (error instanceof Refusal) return c.json({ error: error.message }, error.status);
  const requestId = crypto.randomUUID();
  console.error(`[${requestId}] Unhandled error:`, error.message, error.stack);
  return c.json({ error: "Erro interno", request_id: requestId }, 500);
});

app.use("*", securityHeaders);
app.use("*", sameOrigin);
app.use("*", bodyLimit({
  maxSize: MAX_JSON_BYTES,
  onError: (c) => c.json({ error: "Envio grande demais." }, 413),
}));

// The pages are static assets (wrangler.jsonc "assets"); only these paths reach the Worker first.
app.route("/api/public", publicApi);
app.route("/auth", auth);
app.route("/api", api);
app.notFound((c) => c.json({ error: "Not found" }, 404));

export default {
  fetch: app.fetch,
  scheduled(controller, env) {
    return runScheduled(controller.scheduledTime, env);
  },
} satisfies ExportedHandler<Env>;
