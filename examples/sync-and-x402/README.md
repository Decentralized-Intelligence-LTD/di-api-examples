# Sync JSON, Node SSE, and x402 v2 Scripts

Zero-dependency Node.js 20+ scripts for server-side jobs, bots, and AI agents.

```bash
# 1. One-shot synchronous JSON (defaults to di_test_public):
node sync-json.mjs

# 2. Real-time SSE streaming in Node.js (reuses di-ask-client.js):
node sse-stream.mjs

# 3. Inspect live HTTP 402 + PAYMENT-REQUIRED x402 v2 quote (no API key):
node x402-inspect.mjs
```

Set `DI_API_KEY=di_live_...` to run live multi-KOL inference.
