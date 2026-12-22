# Web Popover Example (Vanilla JS + Zero-Dependency Node Proxy)

Extracted from [`demo.di.xyz`](https://demo.di.xyz/market/what-will-fed-rate-hit-before-2027) and separated into three clean building blocks:

1. **`server.mjs`** — ~95-line Node.js BFF proxy that keeps `DI_API_KEY` on the server, proxies `GET /api/kols`, and streams `POST /api/ask-di` → `POST https://api.di.xyz/v1/ask/runs` without buffering.
2. **`public/di-ask-client.js`** — ~110-line zero-dependency ES module implementing chunk-safe W3C SSE parsing over `fetch()` + `ReadableStream` with `AbortController` support.
3. **`public/ask-di-widget.js` + `public/ask-di-widget.css`** — Standalone floating **Ask DI** popover widget (3-KOL roster + shuffle, editable question, EN/中文 toggle, live roundtable turns, `StructuredReportV2` verdict card).

## Run Locally

```bash
# Uses built-in public sandbox key (di_test_public) by default:
node server.mjs

# Or with your live key:
DI_API_KEY=di_live_xxx node server.mjs
```

Open http://localhost:3080 and click **Ask DI**.
