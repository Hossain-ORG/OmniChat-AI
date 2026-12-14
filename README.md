# Aialap — Multi-tenant omnichannel AI chatbot & order automation

Next.js 15 (App Router) · TypeScript · Tailwind CSS · Prisma (PostgreSQL) · OpenAI / Gemini tool calling

## Quick start

```bash
npm install
cp .env.example .env          # then fill in DATABASE_URL, AUTH_SECRET and an AI key
npx prisma migrate dev --name init   # or: npm run db:push
npm run db:seed
npm run dev
```

Log in at http://localhost:3000 with **rakib@example.com / password123** (workspace: *Rakib's Gadget Hub*).
Open **Channels & Embed**: the chat bubble in the bottom-right corner is a live preview of the website widget, so you can chat with the AI and book a test order right away.

## How it works

| Piece | File |
| --- | --- |
| AI engine (prompt, history, tool loop) | `src/lib/ai-engine.ts` |
| `createOrder` tool (validation, pricing, stock, idempotency) | `src/lib/orders.ts` |
| Shared inbound pipeline (takeover, credits, reply) | `src/lib/chat-pipeline.ts` |
| Atomic credit reserve / commit / refund | `src/lib/credits.ts` |
| Meta signature check, event parsing, Send API | `src/lib/meta.ts` |
| Comment auto-reply (public reply by name + inbox Private Reply) | `src/lib/comment-pipeline.ts` |
| Meta webhook | `src/app/api/webhooks/meta/route.ts` |
| Website widget API (CORS) | `src/app/api/widget/chat/route.ts` |
| Embeddable widget script | `src/app/widget.js/route.ts`, `src/lib/widget-script.ts` |

Embed on any website:

```html
<script src="https://YOUR_APP_URL/widget.js" data-key="pk_demo_rakib_gadget_hub" async></script>
```

### Notes for production
- Server deployment (Ubuntu VPS, PM2, Caddy): see [deploy/README.md](deploy/README.md).
- Rate limits are kept in Postgres, or in Upstash Redis when `UPSTASH_REDIS_REST_*` is set.
- Run the app as one process: the comment reply queue and the Meta page picker are in memory.
- Meta's Send API only allows standard replies within 24 hours of the customer's last message.
- Comment replies: subscribe Page → `feed` and Instagram → `comments` webhooks. Meta allows one Private Reply per comment, within 7 days.
- Prices are stored as whole taka (`Int`).
