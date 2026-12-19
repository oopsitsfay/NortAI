// Telegram webhook: POST /v1/telegram/webhook. Telegram sends every message the bot receives here, with the
// secret set at setWebhook time in the X-Telegram-Bot-Api-Secret-Token header. Requests without the right
// secret are refused before anything is read, so nobody else can make the bot speak.
import { timingSafeEqual } from "node:crypto";
import type { Env, Hono } from "hono";
import type { TelegramBot, TelegramUpdate } from "../bot/telegram";
import type { UsageTracker } from "../store/usage";

export const TELEGRAM_WEBHOOK_PATH = "/v1/telegram/webhook";

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function registerTelegramRoutes<E extends Env>(
  app: Hono<E>,
  bot: TelegramBot | null | undefined,
  opts: { secret?: string | null; usage?: UsageTracker } = {},
): void {
  const secret = opts.secret !== undefined ? opts.secret : process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || null;

  app.post(TELEGRAM_WEBHOOK_PATH, async (c) => {
    if (!bot || !secret) {
      return c.json({ error: { code: "telegram_off", message: "The Telegram bot isn't set up on this server." } }, 503);
    }
    const given = c.req.header("x-telegram-bot-api-secret-token") ?? "";
    if (!sameSecret(given, secret)) return c.json({ error: { code: "unauthorized" } }, 401);

    let update: TelegramUpdate;
    try {
      update = (await c.req.json()) as TelegramUpdate;
    } catch {
      // Telegram retries anything that isn't a 2xx, so a bad body is acknowledged and dropped.
      return c.json({ ok: true });
    }
    const chatId = await bot.handleUpdate(update).catch((err) => {
      console.warn(`[nortai] telegram update failed: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    });
    // Each chat counts as one caller (by a salted hash of its chat id, like IPs elsewhere).
    if (chatId && opts.usage) {
      await opts.usage.recordCall({ method: "POST", route: "telegram", source: "telegram", ip: `tg:${chatId}` }).catch(() => undefined);
    }
    return c.json({ ok: true });
  });
}
