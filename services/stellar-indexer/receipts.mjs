import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { isAccount, isContract, validateBundle } from '../../packages/agent-core/finance.mjs';

const exec = promisify(execFile);
const TESTNET = ['--rpc-url', 'https://soroban-testnet.stellar.org',
  '--network-passphrase', 'Test SDF Network ; September 2015'];

export async function runStellar(args) {
  // No shell, plaintext secret arguments or automated retries.
  try {
    const { stdout } = await exec('stellar', args, { timeout: 120000, maxBuffer: 1024 * 1024 });
    return stdout.trim();
  } catch (error) {
    const detail = error.code === 'ENOENT' ? ' (Stellar CLI not installed)' : '';
    throw new Error('Stellar CLI invocation failed or timed out' + detail, { cause: error });
  }
}
function config(contractId, issuer, identity) {
  if (!isContract(contractId)) throw new TypeError('Trusted contract C address required');
  if (!isAccount(issuer)) throw new TypeError('Expected issuer G address required');
  // Force a named CLI identity or public G address; never accept a seed.
  if (typeof identity !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(identity)
    || /^S[A-Z2-7]{55}$/.test(identity)) throw new TypeError('Use a named CLI identity or public account, never a secret key');
}
function json(stdout) {
  try { return JSON.parse(stdout); }
  catch { throw new Error('Unexpected Stellar CLI output; no confirmation inferred'); }
}
function argsFor(contractId, identity, send, method, fields) {
  return ['contract', 'invoke', '--id', contractId, '--source-account', identity,
    ...TESTNET, '--send', send, '--', method,
    ...Object.entries(fields).flatMap(([key, value]) => ['--' + key, value])];
}
function receiptFields(bundle, issuer) {
  return { issuer, 'receipt_id': bundle.commitment.receiptId, 'result_hash': bundle.commitment.resultHash,
    'agent_ref_hash': bundle.commitment.agentRefHash };
}
async function verifyValidated(bundle, { contractId, issuer, identity }, runner) {
  const output = json(await runner(argsFor(contractId, identity, 'no', 'verify_full_receipt', receiptFields(bundle, issuer))));
  if (typeof output !== 'boolean') throw new Error('Invalid verification response');
  return output;
}
// Caller must obtain contractId and issuer independently from a trusted channel.
export async function verifyOnChain(bundle, options, runner = runStellar) {
  config(options.contractId, options.issuer, options.identity);
  const validated = await validateBundle(bundle);
  return verifyValidated(validated, options, runner);
}
export async function publishOnChain(bundle, options, runner = runStellar) {
  config(options.contractId, options.issuer, options.identity);
  if (options.confirm !== true) throw new Error('On-chain publication requires explicit confirmation');
  const validated = await validateBundle(bundle);
  const { contractId, identity, issuer } = options;
  if (await verifyValidated(validated, options, runner)) return 'already-recorded';
  const existing = json(await runner(argsFor(contractId, identity, 'no', 'receipt_exists',
    { 'receipt_id': validated.commitment.receiptId })));
  if (typeof existing !== 'boolean') throw new Error('Invalid receipt existence response');
  if (existing) throw new Error('Receipt ID already exists but does not match the expected commitment/issuer');
  const signer = (await runner(['keys', 'address', identity])).trim();
  if (signer !== issuer) throw new Error('Configured signer is not the expected issuer');
  try {
    await runner(argsFor(contractId, identity, 'yes', 'register_receipt', receiptFields(validated, issuer)));
    if (!(await verifyValidated(validated, options, runner))) throw new Error('Receipt not visible');
  } catch {
    // An ambiguous submission may already have landed. Never auto-resubmit.
    throw new Error('Publication outcome uncertain. Verify this same bundle against the trusted contract before retrying.');
  }
  return 'recorded-and-verified';
}
