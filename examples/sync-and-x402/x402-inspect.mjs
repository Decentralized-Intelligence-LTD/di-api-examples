/**
 * Inspect the live x402 v2 pay-per-call challenge on POST /v1/ask/runs (no API key).
 * Omit Authorization -> receive HTTP 402 + Base64 PAYMENT-REQUIRED quote on BSC (eip155:56).
 * Sign accepts[0] with your x402 v2 client / wallet, then retry with PAYMENT-SIGNATURE.
 */

const API_BASE = (process.env.DI_API_BASE_URL || 'https://api.di.xyz').replace(/\/+$/, '');
const URL = `${API_BASE}/v1/ask/runs`;
const BODY = JSON.stringify({
  question: 'What will Fed rate hit before 2027?',
  lang: 'en',
  stream: false,
});

const r1 = await fetch(URL, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: BODY,
});

if (r1.status !== 402) {
  console.error(`Expected HTTP 402, got ${r1.status}:`, await r1.text());
  process.exit(1);
}

const rawHeader = r1.headers.get('payment-required');
if (!rawHeader) {
  console.error('Missing PAYMENT-REQUIRED header');
  process.exit(1);
}

const challenge = JSON.parse(Buffer.from(rawHeader, 'base64').toString('utf8'));
console.log('x402Version:', challenge.x402Version);
console.log('priceUsd:   ', challenge.priceUsd);
console.log('accepts:    ', JSON.stringify(challenge.accepts, null, 2));

// Optional Step 2: if caller supplies a pre-signed base64 PAYMENT-SIGNATURE via env, execute the paid call
const signedPayload = process.env.DI_X402_PAYMENT_SIGNATURE;
if (signedPayload) {
  const r2 = await fetch(URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'PAYMENT-SIGNATURE': signedPayload,
    },
    body: BODY,
  });
  console.log('Paid call HTTP:', r2.status);
  console.log('PAYMENT-RESPONSE:', r2.headers.get('payment-response'));
  console.log(await r2.text());
}
