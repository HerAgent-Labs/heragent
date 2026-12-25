// Portable, deterministic finance workflow. Web Crypto is available in Node 22+
// and secure browser contexts. No network calls, signing keys or AI provider.
export const SCHEMA = 'heragent.finance-receipt.v1';
export const AGENT = 'stellar-native-payments-summary.v1';
export const MAX_PAYMENTS = 2000;
const MAX_STROOPS = 9223372036854775807n;
const SCALE = 10000000n;
const HEX32 = /^[0-9a-f]{64}$/;
const ACCOUNT = /^G[A-Z2-7]{55}$/;
const CONTRACT = /^C[A-Z2-7]{55}$/;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function checkAddress(value, pattern, version) {
  if (typeof value !== 'string' || !pattern.test(value)) return false;
  let bits = 0, buffer = 0;
  const bytes = [];
  for (const char of value) {
    buffer = (buffer << 5) | ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >>> bits) & 255);
    }
  }
  if (bytes.length !== 35 || bytes[0] !== version) return false;
  let crc = 0;
  for (const byte of bytes.slice(0, 33)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
  return bytes[33] === (crc & 255) && bytes[34] === (crc >>> 8);
}
export const isAccount = (value) => checkAddress(value, ACCOUNT, 48);
export const isContract = (value) => checkAddress(value, CONTRACT, 16);

function assert(ok, message) {
  if (!ok) throw new TypeError(message);
}
function shape(value, keys, label) {
  assert(value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length
    && keys.every((k) => Object.hasOwn(value, k)), label + ': unexpected or missing fields');
}
export function parseAmount(value) {
  assert(typeof value === 'string' && /^(0|[1-9][0-9]{0,11})(\.[0-9]{1,7})?$/.test(value), 'Invalid XLM amount');
  const [whole, fraction = ''] = value.split('.');
  const amount = BigInt(whole) * SCALE + BigInt(fraction.padEnd(7, '0'));
  assert(amount > 0n && amount <= MAX_STROOPS, 'Amount must be positive and fit Stellar int64');
  return amount;
}
export function formatAmount(value) {
  const absolute = value < 0n ? -value : value;
  return (value < 0n ? '-' : '') + (absolute / SCALE) + '.' + (absolute % SCALE).toString().padStart(7, '0');
}
export function normalizeStatement(input) {
  shape(input, ['account', 'payments'], 'Statement');
  assert(isAccount(input.account), 'Expected a valid Stellar G account');
  assert(Array.isArray(input.payments) && input.payments.length <= MAX_PAYMENTS, 'At most 2000 payments are supported');
  const ids = new Set();
  const payments = input.payments.map((p) => {
    shape(p, ['id', 'from', 'to', 'amount', 'createdAt', 'transactionHash'], 'Payment');
    assert(typeof p.id === 'string' && /^[1-9][0-9]{0,19}$/.test(p.id), 'Invalid payment operation id');
    assert(!ids.has(p.id), 'Duplicate payment operation id: ' + p.id);
    ids.add(p.id);
    assert(isAccount(p.from) && isAccount(p.to) && p.from !== p.to, 'Invalid or self-directed payment');
    assert(p.from === input.account || p.to === input.account, 'Payment does not involve the selected account');
    assert(typeof p.transactionHash === 'string' && HEX32.test(p.transactionHash), 'Invalid transaction hash');
    assert(typeof p.createdAt === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(p.createdAt)
      && Number.isFinite(Date.parse(p.createdAt))
      && new Date(p.createdAt).toISOString() === p.createdAt.replace('Z', '.000Z'), 'Invalid payment timestamp (UTC seconds required)');
    return { id: p.id, from: p.from, to: p.to, amount: formatAmount(parseAmount(p.amount)),
      createdAt: p.createdAt, transactionHash: p.transactionHash };
  }).sort((a, b) => BigInt(a.id) < BigInt(b.id) ? -1 : 1);
  return { account: input.account, payments };
}
function makeSummary(statement) {
  let received = 0n, sent = 0n, incoming = 0, outgoing = 0;
  for (const p of statement.payments) {
    const amount = parseAmount(p.amount);
    if (p.to === statement.account) { received += amount; incoming++; }
    else { sent += amount; outgoing++; }
  }
  return {
    asset: 'XLM', count: statement.payments.length, incoming, outgoing,
    received: formatAmount(received), sent: formatAmount(sent), net: formatAmount(received - sent),
    observation: received > sent ? 'Net inflow in supplied payments' : received < sent
      ? 'Net outflow in supplied payments' : 'No net movement in supplied payments',
  };
}
export function previewStatement(input) {
  const statement = normalizeStatement(input);
  return { statement, summary: makeSummary(statement) };
}
// Canonical JSON is only used with validated, bounded JSON-compatible values.
// Object keys are sorted, while normalized payment order is numeric operation id.
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object')
    return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  return JSON.stringify(value);
}
async function digest(domain, value) {
  const encoded = new TextEncoder().encode(domain + '\0' + canonical(value));
  const bytes = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', encoded));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
function randomNonce() {
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(32)),
    (b) => b.toString(16).padStart(2, '0')).join('');
}
// A local user's explicit approval is a UX gate, not an authenticated signature.
// Keep this entire bundle (especially the salt and statement) private.
export async function approveStatement(input, { approved, nonce = randomNonce() } = {}) {
  assert(approved === true, 'Explicit approval is required to prepare a receipt');
  assert(typeof nonce === 'string' && HEX32.test(nonce) && nonce !== '0'.repeat(64), 'Invalid receipt nonce');
  const { statement, summary } = previewStatement(input);
  const agentRefHash = await digest('heragent.agent:v1', AGENT);
  const resultHash = await digest('heragent.result:v1', { schema: SCHEMA, nonce, statement, summary, agentRefHash });
  const receiptId = await digest('heragent.receipt-id:v1', { nonce, resultHash, agentRefHash });
  return { schema: SCHEMA, agent: AGENT, nonce, statement, summary,
    commitment: { receiptId, resultHash, agentRefHash } };
}
export async function validateBundle(bundle) {
  shape(bundle, ['schema', 'agent', 'nonce', 'statement', 'summary', 'commitment'], 'Receipt bundle');
  assert(bundle.schema === SCHEMA && bundle.agent === AGENT, 'Unsupported receipt version');
  const expected = await approveStatement(bundle.statement, { approved: true, nonce: bundle.nonce });
  // Compare only the known, flat summary/commitment schemas. Do not traverse
  // arbitrary untrusted objects or treat caller-supplied summaries as authority.
  for (const key of ['summary', 'commitment']) {
    shape(bundle[key], Object.keys(expected[key]), key);
    for (const field of Object.keys(expected[key])) {
      assert(bundle[key][field] === expected[key][field], 'Receipt commitment or summary mismatch');
    }
  }
  return expected;
}
