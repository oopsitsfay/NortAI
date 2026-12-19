# nort on Telegram

The bot does two things:

- **Answers questions.** Paste a contract address or name a token and the council checks it, the same as `/chat` on the site.
- **Sends alerts.** After each council run, nort compares the verdicts on Solana stock tokens with the last ones it announced. When one changes (for example NVDAx goes from "checks out" to "caution"), every subscribed chat gets a message with the reason, the run id and the Solana anchor link.

Commands: `/council` (latest verdicts), `/subscribe`, `/unsubscribe`, `/help`. Anything else is a question for the agents.

## Setup (once)

1. In Telegram, open **@BotFather**, send `/newbot`, pick a name and a username (it must end in `bot`). BotFather replies with a token like `123456:ABC...`. Keep it private.
2. Make up a webhook secret: any long random string of letters, numbers, `_` and `-` (for example from a password manager).
3. In Vercel → project → Settings → Environment Variables (Production), add:
   - `TELEGRAM_BOT_TOKEN`: the BotFather token
   - `TELEGRAM_WEBHOOK_SECRET`: the secret from step 2
   - `TELEGRAM_CHAT_ID` (optional): a channel for public alerts, e.g. `@nort_alerts`. Add the bot to the channel as an admin first.
   Then redeploy.
4. Point Telegram at nort. Open this URL in your browser once, with your token and secret filled in:

   ```
   https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://nortai.vercel.app/v1/telegram/webhook&secret_token=<SECRET>&allowed_updates=["message"]
   ```

   Telegram answers `{"ok":true,"result":true,"description":"Webhook was set"}`.
5. Message your bot `/start`, then `/subscribe`.

To check the webhook later: `https://api.telegram.org/bot<TOKEN>/getWebhookInfo`.

## Safety

- Requests without the right secret are refused before anything is read.
- Each chat waits a few seconds between questions, so one chat can't run up the data bill.
- Trade checks are personal and are never announced.
- Telegram chats are counted on `/stats` like other callers: by a salted hash of the chat id, never stored in readable form.
- Read-only. The bot never holds funds or signs anything.
