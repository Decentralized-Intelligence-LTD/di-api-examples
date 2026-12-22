import crypto from 'node:crypto';

const API_BASE = (process.env.DI_API_BASE_URL || 'https://api.di.xyz').replace(/\/+$/, '');
const API_KEY = process.env.DI_API_KEY || 'di_test_public';
const QUESTION =
  process.argv.slice(2).join(' ') ||
  'What will Fed rate hit before 2027 and how does it affect BTC liquidity?';

const res = await fetch(`${API_BASE}/v1/ask/runs`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
    'Idempotency-Key': crypto.randomUUID(),
  },
  body: JSON.stringify({
    question: QUESTION,
    lang: 'en',
    stream: false,
  }),
});

if (!res.ok) {
  console.error(`HTTP ${res.status}:`, await res.text());
  process.exit(1);
}

const { data } = await res.json();
console.log('Run ID:       ', data.run_id);
console.log('Sandbox:      ', res.headers.get('x-di-sandbox') === '1');
console.log('Turns:        ', data.turns?.length ?? 0);
console.log('OverallStance:', data.report?.overall_stance);
console.log('Conclusion:   ', data.report?.conclusion);
