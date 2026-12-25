#!/usr/bin/env node
import { open, writeFile } from 'node:fs/promises';
import { previewStatement, approveStatement, validateBundle } from '../packages/agent-core/finance.mjs';
import { fetchNativePayments } from '../services/stellar-indexer/horizon.mjs';
import { publishOnChain, verifyOnChain } from '../services/stellar-indexer/receipts.mjs';

const usage = `HerAgent finance (Stellar Testnet only)
  node scripts/finance.mjs import ACCOUNT statement.json
  node scripts/finance.mjs preview statement.json
  node scripts/finance.mjs approve statement.json bundle.json --approve
  node scripts/finance.mjs check bundle.json
  node scripts/finance.mjs publish bundle.json CONTRACT ISSUER IDENTITY --publish
  node scripts/finance.mjs verify bundle.json CONTRACT ISSUER READER
Input and bundle files are private. Use a named Stellar CLI identity, not a seed.`;
async function read(path) {
  const file = await open(path, 'r');
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error('Expected JSON file smaller than 2 MiB');
    // Bound the actual read, even if the file changes after stat.
    const buffer = Buffer.alloc(2 * 1024 * 1024 + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await file.read(buffer, length, buffer.length - length);
      if (!bytesRead) break;
      length += bytesRead;
    }
    if (length > 2 * 1024 * 1024) throw new Error('Input file too large');
    return JSON.parse(buffer.subarray(0, length).toString('utf8'));
  } finally { await file.close(); }
}
const print = (value) => console.log(JSON.stringify(value, null, 2));
const save = (path, data) => writeFile(path, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
async function main([cmd, ...args]) {
  if (cmd === 'import' && args.length === 2) {
    const statement = await fetchNativePayments(args[0]);
    await save(args[1], statement);
    print({ imported: statement.payments.length, file: args[1], scope: 'Successful direct native Testnet payments only' });
  } else if (cmd === 'preview' && args.length === 1) {
    print(previewStatement(await read(args[0])).summary);
  } else if (cmd === 'approve' && args.length === 3 && args[2] === '--approve') {
    const bundle = await approveStatement(await read(args[0]), { approved: true });
    await save(args[1], bundle);
    print({ status: 'prepared-not-published', commitment: bundle.commitment });
  } else if (cmd === 'check' && args.length === 1) {
    const bundle = await validateBundle(await read(args[0]));
    print({ status: 'local-integrity-valid-not-chain-verified', commitment: bundle.commitment });
  } else if ((cmd === 'publish' && args.length === 5 && args[4] === '--publish') ||
      (cmd === 'verify' && args.length === 4)) {
    const [file, contractId, issuer, identity] = args;
    const options = { contractId, issuer, identity };
    const bundle = await read(file);
    if (cmd === 'publish') print({ status: await publishOnChain(bundle, { ...options, confirm: true }), contractId, issuer, network: 'testnet' });
    else {
      const verified = await verifyOnChain(bundle, options);
      print({ verified, contractId, issuer, network: 'testnet' });
      if (!verified) process.exitCode = 1;
    }
  } else {
    console.error(usage);
    process.exitCode = cmd === '--help' ? 0 : 1;
  }
}
main(process.argv.slice(2)).catch((error) => {
  // Do not print arbitrary CLI diagnostics, private payment data or subprocess args.
  console.error(error.message);
  process.exitCode = 1;
});
