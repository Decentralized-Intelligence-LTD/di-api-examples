import { streamAskDI } from '../web-popover-vanilla/public/di-ask-client.js';

const API_BASE = (process.env.DI_API_BASE_URL || 'https://api.di.xyz').replace(/\/+$/, '');
const API_KEY = process.env.DI_API_KEY || 'di_test_public';
const QUESTION =
  process.argv.slice(2).join(' ') ||
  'What will Fed rate hit before 2027? Is ↑5.5% at 5.3% implied mispriced?';

await streamAskDI({
  endpoint: `${API_BASE}/v1/ask/runs`,
  question: QUESTION,
  kolHandles: ['cryptohayes', 'nicktimiraos', 'phyrexni'],
  lang: 'en',
  headers: { Authorization: `Bearer ${API_KEY}` },
  onEvent(event, data, meta) {
    if (event === 'panel.ready') {
      const names = (data.kols || []).map((k) => `@${k.handle}`).join(', ');
      console.log(`[panel.ready] ${names} (sandbox=${meta.sandbox})`);
    } else if (event === 'turn.completed') {
      console.log(`[R${data.round}] ${data.display_name || data.handle}: ${String(data.content || '').slice(0, 120)}...`);
    } else if (event === 'report.ready') {
      console.log(`\n[report.ready] stance=${data.report?.overall_stance}`);
      console.log(data.report?.conclusion);
    } else if (event === 'run.completed') {
      console.log(`\n[run.completed] run_id=${data.run_id} latency=${data.latency_ms}ms`);
    } else if (event === 'run.failed') {
      console.error(`[run.failed] ${data.code}: ${data.message}`);
      process.exitCode = 1;
    }
  },
});
