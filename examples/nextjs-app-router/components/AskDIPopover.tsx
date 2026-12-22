'use client';

import { useEffect, useRef, useState } from 'react';
import { streamAskDI } from '../lib/di-ask-client';
import type { AskLang, StructuredReportV2, TurnRecord } from '../lib/di-ask-types';

interface Props {
  defaultQuestion: string;
  defaultLang?: AskLang;
  kolHandles?: string[];
  endpoint?: string;
}

export function AskDIPopover({
  defaultQuestion,
  defaultLang = 'en',
  kolHandles,
  endpoint = '/api/ask-di',
}: Props) {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<AskLang>(defaultLang);
  const [question, setQuestion] = useState(defaultQuestion);
  const [status, setStatus] = useState('Ready');
  const [running, setRunning] = useState(false);
  const [turns, setTurns] = useState<TurnRecord[]>([]);
  const [report, setReport] = useState<StructuredReportV2 | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Cancel any in-flight SSE stream on unmount
  useEffect(() => () => abortRef.current?.abort(), []);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q) return;

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    setRunning(true);
    setError(null);
    setTurns([]);
    setReport(null);
    setStatus(lang === 'zh' ? '连接中…' : 'Connecting…');

    try {
      await streamAskDI({
        endpoint,
        question: q,
        kolHandles,
        lang,
        signal: ac.signal,
        onEvent: (ev, data) => {
          if (ev === 'panel.ready') {
            setStatus(lang === 'zh' ? '圆桌推演中…' : 'Roundtable live…');
          } else if (ev === 'turn.completed') {
            setTurns((prev) => [...prev, data as TurnRecord]);
          } else if (ev === 'stage.started') {
            setStatus(lang === 'zh' ? '生成综合结论…' : 'Synthesizing verdict…');
          } else if (ev === 'report.ready') {
            setReport((data as { report: StructuredReportV2 }).report);
          } else if (ev === 'run.completed') {
            const ms = (data as { latency_ms?: number }).latency_ms;
            const sec = ms ? `${(ms / 1000).toFixed(1)}s` : '';
            setStatus(lang === 'zh' ? `已完成 ${sec}` : `Verified ${sec}`);
          } else if (ev === 'run.failed') {
            setError((data as { message?: string }).message || 'Run failed');
            setStatus(lang === 'zh' ? '推演失败' : 'Failed');
          }
        },
      });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setError((err as Error)?.message || 'Request failed');
        setStatus(lang === 'zh' ? '请求中断' : 'Interrupted');
      }
    } finally {
      setRunning(false);
    }
  }

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        Ask DI
      </button>

      {open && (
        <section
          role="dialog"
          aria-label="Ask DI"
          style={{
            position: 'absolute',
            top: 'calc(100% + 10px)',
            right: 0,
            width: 480,
            maxWidth: 'calc(100vw - 24px)',
            background: '#10131C',
            color: '#F1F4F9',
            border: '1px solid rgba(234,184,75,0.28)',
            borderRadius: 14,
            padding: 14,
            zIndex: 80,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <strong>DI Intelligence · {status}</strong>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" onClick={() => setLang(lang === 'en' ? 'zh' : 'en')}>
                {lang === 'en' ? '中文' : 'EN'}
              </button>
              <button type="button" onClick={() => setOpen(false)}>×</button>
            </div>
          </div>

          <form onSubmit={handleRun} style={{ display: 'flex', gap: 8 }}>
            <textarea
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              style={{ flex: 1, background: '#171B27', color: '#F1F4F9', borderRadius: 8, padding: 8 }}
            />
            <button type="submit" disabled={running}>→</button>
          </form>

          {error && <p style={{ color: '#FDA4AF', marginTop: 10 }}>{error}</p>}

          {turns.length > 0 && (
            <div style={{ marginTop: 12, maxHeight: 200, overflowY: 'auto', display: 'grid', gap: 8 }}>
              {turns.map((t) => (
                <article key={`${t.round}-${t.handle}`} style={{ background: '#171B27', padding: 10, borderRadius: 8 }}>
                  <div style={{ fontSize: 12, color: '#EAB84B', marginBottom: 4 }}>
                    R{t.round} · {t.display_name || t.handle} (@{t.handle})
                  </div>
                  <div style={{ fontSize: 12.5 }}>{t.content}</div>
                </article>
              ))}
            </div>
          )}

          {report && (
            <div style={{ marginTop: 12, background: '#171B27', border: '1px solid rgba(234,184,75,0.35)', padding: 10, borderRadius: 10 }}>
              <div style={{ fontSize: 11, color: '#EAB84B', textTransform: 'uppercase' }}>
                DI Verdict · {report.overall_stance}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 13 }}>{report.conclusion}</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
