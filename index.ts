import { bot, dp, onShutdown } from "./orion/bot.js";
import { createServer } from "node:http";
import { config } from "./orion/config.js";
import { registerHandlers } from "./orion/handlers/router.js";
import { rateLimitMiddleware } from "./orion/middlewares/rate_limit.js";
import { loggingMiddleware } from "./orion/middlewares/logging.js";
import { loadRoles, OWNER_IDS } from "./orion/utils/permissions.js";
import { initDb } from "./orion/database/engine.js";
import { ERROR_TEXTS, pick } from "./orion/utils/texts.js";

async function main(): Promise<void> {
  await initDb();

  OWNER_IDS.clear();
  for (const id of config.ownerIds) {
    OWNER_IDS.add(id);
  }
  await loadRoles();

  dp.use(rateLimitMiddleware());
  dp.use(loggingMiddleware);

  await registerHandlers(dp);
  bot.use(dp);

  bot.catch((err) => {
    console.error("Exception occurred:", err.error);
    try {
      err.ctx.reply(pick(ERROR_TEXTS));
    } catch {
      // ignore
    }
  });

  console.log("Orion rises — the hunt begins.");

  const allowedUpdates = [
    "message",
    "callback_query",
    "inline_query",
    "chat_member",
    "my_chat_member",
  ] as const;

  if (config.webhook) {
    if (!config.webhookUrl) {
      console.error(
        "Webhook mode enabled but ORION_WEBHOOK_URL is not set. Falling back to polling.",
      );
      await bot.start({ allowed_updates: allowedUpdates, drop_pending_updates: config.dropPendingUpdates });
    } else {
      const path = config.webhookPath || `/${config.token.split(":")[0]}/webhook`;
      await bot.api.setWebhook(config.webhookUrl, {
        allowed_updates: allowedUpdates,
        drop_pending_updates: config.dropPendingUpdates,
        secret_token: process.env.ORION_WEBHOOK_SECRET || undefined,
      });
      const secretToken = config.webhookSecret || undefined;
      const server = createServer(async (req, res) => {
        const chunks: Buffer[] = [];
        req.on("data", (chunk) => chunks.push(chunk));
        req.on("end", async () => {
          const body = Buffer.concat(chunks).toString("utf-8");
          res.statusCode = 200;
          res.setHeader("Content-Type", "text/plain");
          res.end("ok");
          const raw = body.trim();
          if (raw) {
            try {
              const update = JSON.parse(raw);
              await bot.handleUpdate(update);
            } catch (err) {
              console.error("Webhook update error:", err);
            }
          }
        });
      });
      server.listen(config.webhookPort, () => {
        console.log(`Webhook receiver listening on :${config.webhookPort}${path}`);
      });
      process.once("exit", () => server.close());
    }
  } else {
    await bot.start({
      allowed_updates: allowedUpdates,
      drop_pending_updates: config.dropPendingUpdates,
    });
  }
}

process.once("SIGINT", async () => {
  await onShutdown();
  process.exit(0);
});
process.once("SIGTERM", async () => {
  await onShutdown();
  process.exit(0);
});

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
