# Next.js App Router Integration

Drop these four files into any Next.js 14/15/16 App Router project to add a server-proxied **Ask DI** SSE endpoint and typed React client.

## Files

| File | Purpose |
|---|---|
| `app/api/ask-di/route.ts` | Server-side Route Handler (`POST /api/ask-di`) that holds `DI_API_KEY` and pipes SSE frames without buffering |
| `lib/di-ask-types.ts` | TypeScript interfaces matching `api.di.xyz` v0.0.1 OpenAPI (`StructuredReportV2`, `RunRecord`, SSE event payloads) |
| `lib/di-ask-client.ts` | Typed `streamAskDI()`, `runAskDISync()`, and `listKols()` helpers |
| `components/AskDIPopover.tsx` | Minimal React `'use client'` reference popover with `AbortController` cleanup and fresh state on mount |

## Environment Variable (`.env.local`)

```env
# Works out of the box with the public sandbox key; replace with di_live_* for live inference.
DI_API_KEY=di_test_public
```

## Usage in Any Page

```tsx
import { AskDIPopover } from '@/components/AskDIPopover';

export default function MarketPage() {
  return (
    <AskDIPopover
      defaultQuestion="What will Fed Rate hit before 2027? Is ↑5.5% at 5.3¢ mispriced?"
      defaultLang="en"
    />
  );
}
```
