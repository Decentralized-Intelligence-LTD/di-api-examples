// Place at: app/api/ask-di/route.ts
// Keeps DI_API_KEY strictly server-side and streams W3C SSE frames straight to the browser.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const API_BASE = (process.env.DI_API_BASE_URL || 'https://api.di.xyz').replace(/\/+$/, '');
const API_KEY = (process.env.DI_API_KEY || 'di_test_public').trim();

export async function POST(req: Request): Promise<Response> {
  let body: { question?: string; kol_handles?: string[]; lang?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: { code: 'INVALID_JSON', message: 'Invalid JSON body' } }, { status: 400 });
  }

  const question = typeof body.question === 'string' ? body.question.trim() : '';
  if (!question || question.length > 2000) {
    return Response.json(
      { error: { code: 'INVALID_QUESTION', message: 'question is required (<= 2000 chars)' } },
      { status: 400 }
    );
  }

  const idemKey = (req.headers.get('idempotency-key') || crypto.randomUUID()).slice(0, 128);

  const upstream = await fetch(`${API_BASE}/v1/ask/runs`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      'Idempotency-Key': idemKey,
    },
    body: JSON.stringify({
      question,
      kol_handles: Array.isArray(body.kol_handles) ? body.kol_handles.slice(0, 3) : undefined,
      lang: body.lang === 'en' || body.lang === 'zh' ? body.lang : undefined,
      stream: true,
    }),
    // Propagate client disconnect to abort upstream generation
    signal: req.signal,
  });

  if (!upstream.ok || !upstream.body) {
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { 'Content-Type': upstream.headers.get('content-type') || 'application/json' },
    });
  }

  const headers = new Headers({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  });
  const sandbox = upstream.headers.get('x-di-sandbox');
  if (sandbox) headers.set('X-DI-Sandbox', sandbox);

  return new Response(upstream.body, { status: 200, headers });
}
