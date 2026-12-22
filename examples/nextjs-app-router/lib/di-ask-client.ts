import type {
  AskLang,
  AskSSEEventMap,
  AskSSEEventName,
  KolProfile,
  RunRecord,
} from './di-ask-types';

export interface StreamAskOptions {
  /** Backend proxy URL (default '/api/ask-di') or 'https://api.di.xyz/v1/ask/runs' on server-side */
  endpoint?: string;
  question: string;
  kolHandles?: string[];
  lang?: AskLang;
  idempotencyKey?: string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  onEvent: <K extends AskSSEEventName>(
    event: K,
    data: AskSSEEventMap[K],
    meta: { id?: string; sandbox: boolean }
  ) => void;
}

export async function listKols(
  endpoint = 'https://api.di.xyz/v1/ask/kols',
  track?: string,
  signal?: AbortSignal
): Promise<KolProfile[]> {
  const url = track ? `${endpoint}?track=${encodeURIComponent(track)}` : endpoint;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} loading KOLs`);
  const json = (await res.json()) as { data?: KolProfile[] };
  return Array.isArray(json.data) ? json.data : [];
}

/** One-shot synchronous JSON call (`stream: false`). Ideal for server actions, cron jobs, and AI agents. */
export async function runAskDISync(opts: {
  endpoint?: string;
  apiKey?: string;
  question: string;
  kolHandles?: string[];
  lang?: AskLang;
  idempotencyKey?: string;
  signal?: AbortSignal;
}): Promise<RunRecord> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Idempotency-Key': opts.idempotencyKey ?? crypto.randomUUID(),
  };
  if (opts.apiKey) headers.Authorization = `Bearer ${opts.apiKey}`;

  const res = await fetch(opts.endpoint ?? 'https://api.di.xyz/v1/ask/runs', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      question: opts.question,
      kol_handles: opts.kolHandles?.slice(0, 3),
      lang: opts.lang,
      stream: false,
    }),
    signal: opts.signal,
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  }
  const json = (await res.json()) as { data: RunRecord };
  return json.data;
}

/** Chunk-safe W3C SSE streaming consumer over POST + ReadableStream. */
export async function streamAskDI(opts: StreamAskOptions): Promise<{ sandbox: boolean }> {
  const res = await fetch(opts.endpoint ?? '/api/ask-di', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      'Idempotency-Key': opts.idempotencyKey ?? crypto.randomUUID(),
      ...opts.headers,
    },
    body: JSON.stringify({
      question: opts.question,
      kol_handles: opts.kolHandles?.slice(0, 3),
      lang: opts.lang,
      stream: true,
    }),
    signal: opts.signal,
  });

  if (!res.ok || !res.body) {
    let msg = `HTTP ${res.status}`;
    try {
      const err = (await res.json()) as { error?: { message?: string } | string };
      msg = typeof err.error === 'string' ? err.error : err.error?.message || msg;
    } catch (_) {}
    throw new Error(msg);
  }

  const sandbox = res.headers.get('x-di-sandbox') === '1';
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');

  let buffer = '';
  let curEvent = '';
  let curId = '';
  let curData: string[] = [];

  const flush = () => {
    if (!curEvent && curData.length === 0) return;
    const raw = curData.join('\n');
    let parsed: unknown = {};
    try {
      parsed = raw ? JSON.parse(raw) : {};
    } catch (_) {
      parsed = { raw };
    }
    opts.onEvent(
      curEvent as AskSSEEventName,
      parsed as AskSSEEventMap[AskSSEEventName],
      { id: curId || undefined, sandbox }
    );
    curEvent = '';
    curId = '';
    curData = [];
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (line.startsWith(':')) continue; // ignore ": keepalive"
      if (line === '') {
        flush();
      } else if (line.startsWith('event:')) {
        curEvent = line.slice(6).trim();
      } else if (line.startsWith('id:')) {
        curId = line.slice(3).trim();
      } else if (line.startsWith('data:')) {
        curData.push(line.slice(5).trim());
      }
    }
  }
  flush();

  return { sandbox };
}
