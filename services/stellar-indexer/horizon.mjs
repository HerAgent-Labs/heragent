import { isAccount, normalizeStatement, MAX_PAYMENTS } from '../../packages/agent-core/finance.mjs';

const HORIZON = 'https://horizon-testnet.stellar.org';
const PAGE_SIZE = 200;
const MAX_PAGES = 11;

// One bounded scan, not an indexer or a balance statement. Ignore non-native,
// path payments, account creation and self-transfers. Fail on pagination errors
// rather than silently returning a truncated result.
export async function fetchNativePayments(account, fetcher = globalThis.fetch) {
  if (!isAccount(account)) throw new TypeError('Expected a valid Stellar G account');
  const payments = [];
  let cursor;
  const visited = new Set();
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = new URL('/accounts/' + account + '/payments', HORIZON);
    url.searchParams.set('order', 'asc');
    url.searchParams.set('include_failed', 'false');
    url.searchParams.set('limit', String(PAGE_SIZE));
    if (cursor) url.searchParams.set('cursor', cursor);
    const response = await fetcher(url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
    if (!response.ok) throw new Error('Horizon returned HTTP ' + response.status);
    const body = await response.json();
    const records = body?._embedded?.records;
    if (!Array.isArray(records) || records.length > PAGE_SIZE) throw new Error('Malformed Horizon page');
    if (!records.length) return normalizeStatement({ account, payments });
    for (const row of records) {
      if (!row || typeof row.paging_token !== 'string' || !/^[1-9][0-9]{0,19}$/.test(row.paging_token)
        || visited.has(row.paging_token) || (cursor && BigInt(row.paging_token) <= BigInt(cursor)))
        throw new Error('Invalid or repeated Horizon cursor');
      visited.add(row.paging_token);
      cursor = row.paging_token;
      if (row.type !== 'payment' || row.asset_type !== 'native') continue;
      if (row.transaction_successful !== true) {
        if (row.transaction_successful === false) continue;
        throw new Error('Missing Stellar transaction status');
      }
      if (!isAccount(row.from) || !isAccount(row.to)) throw new Error('Invalid Horizon payment address');
      if (row.from_muxed || row.to_muxed || row.from === row.to) continue;
      payments.push({ id: row.id, from: row.from, to: row.to, amount: row.amount,
        createdAt: row.created_at, transactionHash: row.transaction_hash });
      if (payments.length > MAX_PAYMENTS) throw new Error('Payment limit exceeded; no partial statement exported');
    }
    if (records.length < PAGE_SIZE) return normalizeStatement({ account, payments });
  }
  throw new Error('Horizon scan limit reached; no partial statement exported');
}
