/**
 * Zero-dependency W3C SSE client for the DI Open Ask API (https://api.di.xyz).
 * Works in both browsers (via your /api/ask-di proxy) and Node.js 20+.
 */

export async function fetchKols(endpoint = '/api/kols', { track, signal } = {}) {
  const url = track
    ? `${endpoint}${endpoint.includes('?') ? '&' : '?'}track=${encodeURIComponent(track)}`
    : endpoint;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching KOL catalog`);
  }
  const json = await res.json();
  return Array.isArray(json.data) ? json.data : [];
}

/**
 * Stream a multi-KOL roundtable run over POST + W3C SSE.
 *
 * @param {object} opts
 * @param {string} [opts.endpoint='/api/ask-di'] - Your backend proxy URL (or https://api.di.xyz/v1/ask/runs)
 * @param {string} opts.question - Market or macro question (1..2000 chars)
 * @param {string[]} [opts.kolHandles] - Optional up to 3 handles from /v1/ask/kols
 * @param {'en'|'zh'} [opts.lang] - Optional output language (auto-detected if omitted)
 * @param {string} [opts.idempotencyKey] - Optional key (<= 128 chars) for safe retries
 * @param {Record<string, string>} [opts.headers] - Extra request headers (e.g. Authorization on server-side)
 * @param {AbortSignal} [opts.signal] - AbortController signal to cancel an in-flight stream
 * @param {(eventName: string, payload: any, meta: { id?: string }) => void} opts.onEvent
 */
export async function streamAskDI({
  endpoint = '/api/ask-di',
  question,
  kolHandles,
  lang,
  idempotencyKey,
  headers = {},
  signal,
  onEvent,
}) {
  const idem =
    idempotencyKey ||
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `ask-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  const body = { question, stream: true };
  if (Array.isArray(kolHandles) && kolHandles.length > 0) {
    body.kol_handles = kolHandles.slice(0, 3);
  }
  if (lang === 'en' || lang === 'zh') {
    body.lang = lang;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      'Idempotency-Key': idem,
      ...headers,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok || !res.body) {
    let message = `HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      message = errJson?.error?.message || errJson?.message || errJson?.error || message;
    } catch (_) {
      // Keep status message if error body is non-JSON
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  const sandbox = res.headers.get('x-di-sandbox') === '1';
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');

  let buffer = '';
  let curEvent = '';
  let curId = '';
  let curData = [];

  const flushFrame = () => {
    if (!curEvent && curData.length === 0) return;
    const raw = curData.join('\n');
    let payload = {};
    try {
      payload = raw ? JSON.parse(raw) : {};
    } catch (_) {
      payload = { raw };
    }
    if (typeof onEvent === 'function') {
      onEvent(curEvent || 'message', payload, { id: curId || undefined, sandbox });
    }
    curEvent = '';
    curId = '';
    curData = [];
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    // Keep the trailing incomplete line for the next chunk
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (line.startsWith(':')) continue; // Skip ": keepalive" comments
      if (line === '') {
        flushFrame();
      } else if (line.startsWith('event:')) {
        curEvent = line.slice(6).trim();
      } else if (line.startsWith('id:')) {
        curId = line.slice(3).trim();
      } else if (line.startsWith('data:')) {
        curData.push(line.slice(5).trim());
      }
    }
  }
  // Flush any final frame if stream closed without trailing blank line
  if (buffer.trim()) {
    if (buffer.startsWith('data:')) curData.push(buffer.slice(5).trim());
  }
  flushFrame();

  return { sandbox, idempotencyKey: idem };
}
