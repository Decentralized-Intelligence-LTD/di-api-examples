# DI Open Ask API — Reference Examples

Official reference integrations for the **DI Open Ask API** ([`api.di.xyz`](https://api.di.xyz)), showing how to embed a real-time multi-KOL **Ask DI** popover into any website or consume the API from Node.js / Next.js.

- **Developer Docs & Playground:** https://docs.di.xyz
- **Live Hosted Demo:** https://demo.di.xyz/market/what-will-fed-rate-hit-before-2027
- **OpenAPI 3.1 Spec:** https://api.di.xyz/v1/openapi.json
- **AI Agent Spec (`llms.txt`):** https://docs.di.xyz/llms.txt
- **Request a Free 7-Day `di_live_*` Key:** [Telegram](https://t.me/DidotxyzOfficial) · [X](https://x.com/Didotxyz_)

---

## Production Architecture

Never put a `di_live_*` API key in client-side browser JavaScript. Route browser requests through a thin server-side proxy that attaches `Authorization: Bearer $DI_API_KEY` and streams the W3C SSE frames straight through:

```text
Browser (Ask DI Popover)
  │  POST /api/ask-di  (no API key in browser)
  ▼
Your Backend Proxy (Node / Next.js / Edge, ~40 lines)
  │  POST https://api.di.xyz/v1/ask/runs
  │  Authorization: Bearer $DI_API_KEY
  │  Idempotency-Key: <uuid>
  ▼
DI Open Ask API (api.di.xyz)
  │  text/event-stream (run.started → panel.ready → turn.* → report.ready → run.completed)
  ▼
Browser renders KOL turns & StructuredReportV2 live
```

> **Zero-signup sandbox:** Every example defaults to the built-in public sandbox key `di_test_public` (zero cost, deterministic SSE & JSON output). Swap `DI_API_KEY=di_live_...` in `.env` when ready for live inference.

---

## 10-Second Quickstart (Zero `npm install`)

Requires Node.js 20+.

```bash
git clone https://github.com/Decentralized-Intelligence-LTD/di-api-examples.git
cd di-api-examples/examples/web-popover-vanilla
node server.mjs
```

Open **http://localhost:3080** and click **Ask DI**.

To run live multi-KOL inference instead of the sandbox:

```bash
DI_API_KEY=di_live_your_key_here node server.mjs
```

---

## Examples in This Repository

| Directory | What It Demonstrates | Key Files |
|---|---|---|
| [`examples/web-popover-vanilla`](examples/web-popover-vanilla) | Complete zero-dependency **Ask DI** popover widget extracted from `demo.di.xyz` + Node SSE proxy | [`server.mjs`](examples/web-popover-vanilla/server.mjs) · [`di-ask-client.js`](examples/web-popover-vanilla/public/di-ask-client.js) · [`ask-di-widget.js`](examples/web-popover-vanilla/public/ask-di-widget.js) |
| [`examples/nextjs-app-router`](examples/nextjs-app-router) | Drop-in Next.js App Router SSE proxy, typed TypeScript client (`StructuredReportV2`), and React popover component | [`route.ts`](examples/nextjs-app-router/app/api/ask-di/route.ts) · [`di-ask-client.ts`](examples/nextjs-app-router/lib/di-ask-client.ts) · [`AskDIPopover.tsx`](examples/nextjs-app-router/components/AskDIPopover.tsx) |
| [`examples/sync-and-x402`](examples/sync-and-x402) | Minimal CLI scripts for one-shot synchronous JSON (`stream: false`), Node SSE streaming, and x402 v2 HTTP `402` quote inspection | [`sync-json.mjs`](examples/sync-and-x402/sync-json.mjs) · [`sse-stream.mjs`](examples/sync-and-x402/sse-stream.mjs) · [`x402-inspect.mjs`](examples/sync-and-x402/x402-inspect.mjs) |

---

## Reverse-Proxy Checklist for SSE Streaming

When deploying your `/api/ask-di` proxy behind Nginx, Cloudflare, CloudFront, or Vercel, set these response headers so turns appear live instead of buffering until completion:

```http
Content-Type: text/event-stream; charset=utf-8
Cache-Control: no-cache, no-transform
X-Accel-Buffering: no
```

The upstream API sends `: keepalive` SSE comments every 5 seconds to keep idle connections open. All clients in this repo ignore comment lines starting with `:` and preserve partial lines across `ReadableStream` chunk boundaries.

---

## License

[MIT](LICENSE)
