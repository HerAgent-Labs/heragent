import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fetchNativePayments } from '../horizon.mjs';
const fixture = JSON.parse(await readFile(new URL('../../../packages/agent-core/fixtures/synthetic-statement.json', import.meta.url)));
const p = fixture.payments[0];
const row = (overrides = {}) => ({
  type: 'payment', asset_type: 'native', transaction_successful: true,
  id: p.id, paging_token: p.id, from: p.from, to: p.to, amount: p.amount,
  created_at: p.createdAt, transaction_hash: p.transactionHash, ...overrides
});
const page = (records) => ({ ok: true, json: async () => ({ _embedded: { records } }) });

test('filters only successful direct native payments and pins Testnet URL', async () => {
  const statement = await fetchNativePayments(fixture.account, async (url, options) => {
    assert.equal(url.origin, 'https://horizon-testnet.stellar.org');
    assert.equal(url.pathname, '/accounts/' + fixture.account + '/payments');
    assert.equal(url.searchParams.get('limit'), '200');
    assert.equal(options.redirect, 'error');
    return page([row(), row({ paging_token: '1002', type: 'create_account' }),
      row({ paging_token: '1003', asset_type: 'credit_alphanum4' }),
      row({ paging_token: '1004', transaction_successful: false }),
      row({ paging_token: '1005', from: fixture.account, to: fixture.account })]);
  });
  assert.deepEqual(statement, { account: fixture.account, payments: [p] });
});
test('paginates using increasing tokens, never follows untrusted links', async () => {
  let calls = 0;
  const first = Array.from({ length: 200 }, (_, i) => row({ id: String(1001 + i), paging_token: String(1001 + i) }));
  const statement = await fetchNativePayments(fixture.account, async (url) => {
    calls++;
    if (calls === 1) { assert.equal(url.searchParams.get('cursor'), null); return page(first); }
    assert.equal(url.searchParams.get('cursor'), '1200');
    return page([row({ id: '1201', paging_token: '1201' })]);
  });
  assert.equal(calls, 2);
  assert.equal(statement.payments.length, 201);
});
test('reject nonmonotonic/repeated pagination, malformed and failed responses', async () => {
  await assert.rejects(fetchNativePayments(fixture.account, async () => page([row(), row()])), /cursor/);
  await assert.rejects(fetchNativePayments(fixture.account, async () => ({ ok: true, json: async () => ({}) })), /Malformed/);
  await assert.rejects(fetchNativePayments(fixture.account, async () => ({ ok: false, status: 503 })), /503/);
  await assert.rejects(fetchNativePayments(fixture.account, async () => page([row({transaction_successful: undefined})])), /status/);
  await assert.rejects(fetchNativePayments(fixture.account, async () => page([row({ amount: '1e9' })])), /amount/i);
});
test('scan limits fail closed instead of returning partial data', async () => {
  let next = 1000;
  await assert.rejects(fetchNativePayments(fixture.account, async () => page(Array.from({length: 200}, () => {
    const id = String(++next); return row({ id, paging_token: id, type: 'create_account' });
  }))), /scan limit/);
});
