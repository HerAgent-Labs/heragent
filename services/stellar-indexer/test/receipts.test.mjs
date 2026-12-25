import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { approveStatement } from '../../../packages/agent-core/finance.mjs';
import { publishOnChain, verifyOnChain } from '../receipts.mjs';
const fixture = JSON.parse(await readFile(new URL('../../../packages/agent-core/fixtures/synthetic-statement.json', import.meta.url)));
const bundle = await approveStatement(fixture, { approved: true, nonce: 'ab'.repeat(32) });
const options = { contractId: 'CAAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQC526',
  issuer: fixture.account, identity: 'heragent-issuer', confirm: true };
const method = (args) => args[args.indexOf('--') + 1];
const value = (args, flag) => args[args.indexOf(flag) + 1];

test('verify reads using fixed Testnet RPC; sends only commitment and expected public issuer', async () => {
  assert.equal(await verifyOnChain(bundle, options, async (args) => {
    assert.equal(method(args), 'verify_full_receipt');
    assert.equal(value(args, '--send'), 'no');
    assert.equal(value(args, '--rpc-url'), 'https://soroban-testnet.stellar.org');
    assert.equal(value(args, '--network-passphrase'), 'Test SDF Network ; September 2015');
    assert.equal(value(args, '--issuer'), options.issuer);
    assert.equal(value(args, '--receipt_id'), bundle.commitment.receiptId);
    assert.equal(value(args, '--result_hash'), bundle.commitment.resultHash);
    assert.equal(value(args, '--agent_ref_hash'), bundle.commitment.agentRefHash);
    assert(!args.includes(bundle.nonce));
    assert(!args.includes(fixture.payments[0].transactionHash));
    return 'true';
  }), true);
});
test('publish checks existing receipt, issuer identity, sends once and re-verifies', async () => {
  const calls = [];
  const status = await publishOnChain(bundle, options, async (args) => {
    if (args[0] === 'keys') { calls.push('keys'); return options.issuer; }
    const fn = method(args); calls.push(fn);
    if (fn === 'verify_full_receipt') return calls.includes('register_receipt') ? 'true' : 'false';
    if (fn === 'receipt_exists') return 'false';
    assert.equal(fn, 'register_receipt'); assert.equal(value(args, '--send'), 'yes'); return 'null';
  });
  assert.equal(status, 'recorded-and-verified');
  assert.deepEqual(calls, ['verify_full_receipt', 'receipt_exists', 'keys', 'register_receipt', 'verify_full_receipt']);
});
test('matching existing receipt is idempotent, conflict and signer mismatch do not submit', async () => {
  assert.equal(await publishOnChain(bundle, options, async args => {
    assert.equal(method(args), 'verify_full_receipt'); return 'true';
  }), 'already-recorded');
  await assert.rejects(publishOnChain(bundle, options, async (args) => {
    if (method(args) === 'verify_full_receipt') return 'false';
    assert.equal(method(args), 'receipt_exists'); return 'true';
  }), /already exists/);
  await assert.rejects(publishOnChain(bundle, options, async (args) => {
    if (args[0] === 'keys') return fixture.payments[0].from;
    if (method(args) === 'verify_full_receipt') return 'false';
    assert.equal(method(args), 'receipt_exists'); return 'false';
  }), /signer/);
});
test('reject tampered bundle, unapproved publish and malformed contract responses', async () => {
  const bad = structuredClone(bundle); bad.summary.net = 'fake';
  const never = async () => { assert.fail('must not invoke CLI'); };
  await assert.rejects(publishOnChain(bad, options, never), /mismatch/);
  await assert.rejects(publishOnChain(bundle, { ...options, confirm: false }, never), /confirmation/);
  await assert.rejects(verifyOnChain(bundle, { ...options, contractId: 'fake' }, never), /contract/);
  await assert.rejects(verifyOnChain(bundle, options, async () => '"true"'), /response/);
  await assert.rejects(verifyOnChain(bundle, options, async () => 'unparseable'), /output/);
  await assert.rejects(publishOnChain(bundle, options, async (args) =>
    method(args) === 'verify_full_receipt' ? 'false' : 'null'), /existence/);
});
test('uncertain submission is surfaced without automatic replay', async () => {
  let writes = 0;
  await assert.rejects(publishOnChain(bundle, options, async (args) => {
    if (args[0] === 'keys') return options.issuer;
    if (method(args) === 'verify_full_receipt') return 'false';
    if (method(args) === 'receipt_exists') return 'false';
    writes++; throw new Error('timeout');
  }), /outcome uncertain/);
  assert.equal(writes, 1);
});
