import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isAccount, isContract, parseAmount, formatAmount, previewStatement, approveStatement, validateBundle } from '../finance.mjs';
const fixture = JSON.parse(await readFile(new URL('../fixtures/synthetic-statement.json', import.meta.url)));
const copy = () => structuredClone(fixture);
const nonce = 'ab'.repeat(32);
const approved = { approved: true, nonce };

test('valid Stellar StrKeys and checksum rejection', () => {
  assert(isAccount(fixture.account));
  assert(!isAccount(fixture.account.slice(0, -1) + 'A'));
  assert(isContract('CAAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQC526'));
  assert(!isContract(fixture.account));
});
test('exact stroop arithmetic, int64 boundaries and invalid amounts', () => {
  assert.equal(parseAmount('0.0000001'), 1n);
  assert.equal(parseAmount('922337203685.4775807'), 9223372036854775807n);
  assert.equal(formatAmount(-1n), '-0.0000001');
  for (const value of ['0', '-1', '1e2', '1.00000001', '922337203685.4775808', '01', ' 1', 1]) {
    assert.throws(() => parseAmount(value), TypeError);
  }
});
test('accurate totals, order-invariant preview and empty statement', () => {
  const { statement, summary } = previewStatement(fixture);
  assert.deepEqual(summary, { asset: 'XLM', count: 3, incoming: 2, outgoing: 1, received: '130.0000000',
    sent: '35.1250000', net: '94.8750000', observation: 'Net inflow in supplied payments' });
  const reordered = copy(); reordered.payments.reverse(); reordered.payments[0].amount = '9.75';
  assert.deepEqual(previewStatement(reordered), { statement, summary });
  assert.equal(previewStatement({ account: fixture.account, payments: [] }).summary.net, '0.0000000');
});
test('reject duplicates, foreign transactions, self transfers, unexpected fields, malformed date and hash', () => {
  const attacks = [
    (x) => x.payments.push(x.payments[0]),
    (x) => x.payments[0].to = x.payments[1].to,
    (x) => x.payments[0].from = x.account,
    (x) => x.payments[0].secret = 'should not be accepted',
    (x) => x.payments[0].createdAt = '2026-02-30T00:00:00Z',
    (x) => x.payments[0].transactionHash = 'fake',
    (x) => x.payments[0].id = '0',
    (x) => x.payments = Array(2001).fill(x.payments[0]),
  ];
  for (const attack of attacks) {
    const x = copy(); attack(x);
    assert.throws(() => previewStatement(x), TypeError);
  }
});
test('summary keeps precision even when aggregate exceeds individual Stellar int64', () => {
  const x = copy();
  x.payments[0].amount = '922337203685.4775807';
  x.payments[2].amount = '922337203685.4775807';
  assert.equal(previewStatement(x).summary.received, '1844674407370.9551614');
});
test('approval is explicit and random salts yield different commitments', async () => {
  await assert.rejects(approveStatement(fixture), /approval/);
  await assert.rejects(approveStatement(fixture, { approved: true, nonce: '0'.repeat(64) }), /nonce/);
  const a = await approveStatement(fixture, { approved: true });
  const b = await approveStatement(fixture, { approved: true });
  assert.notEqual(a.commitment.receiptId, b.commitment.receiptId);
  assert.notEqual(a.commitment.resultHash, b.commitment.resultHash);
});
test('versioned commitment has a stable golden vector across runtimes', async () => {
  const bundle = await approveStatement(fixture, approved);
  assert.deepEqual(bundle.commitment, {
    receiptId: '2efbf5a9af10dbb2997ec4e2a1df5044be1b15947947bbb40bd3905e43309dfa', resultHash: '1013285b8a42a693f5d8061c35c7a25e90f554c07bc5d2a49876fd6520b87ef5',
    agentRefHash: '16cc13d7bba83a136c6f35f681a53715098c66f02b22d1e8c1f2273d280b3b03',
  });
  assert.deepEqual(await validateBundle(JSON.parse(JSON.stringify(bundle))), bundle);
  const reordered = copy(); reordered.payments.reverse();
  assert.deepEqual((await approveStatement(reordered, approved)).commitment, bundle.commitment);
});
test('bundle validation detects input, summary, salt, version and hash tampering', async () => {
  const bundle = await approveStatement(fixture, approved);
  const attacks = [
    (b) => b.statement.payments[0].amount = '120.2500001',
    (b) => b.summary.net = '100',
    (b) => b.nonce = 'ba'.repeat(32),
    (b) => b.schema = 'v2',
    (b) => b.commitment.receiptId = '1'.repeat(64),
    (b) => b.commitment.resultHash = '1'.repeat(64),
    (b) => b.commitment.agentRefHash = '1'.repeat(64),
    (b) => b.summary.extra = 'fake',
  ];
  for (const attack of attacks) {
    const x = structuredClone(bundle); attack(x);
    await assert.rejects(validateBundle(x), TypeError);
  }
});
