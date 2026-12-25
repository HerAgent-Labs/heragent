import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

const listener = createServer();
listener.listen(0, '127.0.0.1');
await once(listener, 'listening');
const port = listener.address().port;
await new Promise((resolve, reject) => listener.close(err => err ? reject(err) : resolve()));
const api = spawn(process.execPath, ['dist/main.js'], {
  cwd: new URL('../apps/api/', import.meta.url),
  env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', NODE_ENV: 'test' },
  stdio: ['ignore', 'ignore', 'inherit'],
});
const exited = once(api, 'exit');
const base = 'http://127.0.0.1:' + port + '/api/v1';
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    if (api.exitCode !== null) throw new Error('API exited before startup');
    try {
      const health = await fetch(base + '/health', { signal: AbortSignal.timeout(500) });
      if (health.ok && (await health.json()).status === 'okay') { ready = true; break; }
    } catch { /* wait for child startup */ }
    await sleep(250);
  }
  assert(ready, 'API should respond to health');
  const fixture = JSON.parse(await readFile(new URL('../packages/agent-core/fixtures/synthetic-statement.json', import.meta.url)));
  const post = (body) => fetch(base + '/finance/preview', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(5000)
  });
  const ok = await post(fixture);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).net, '94.8750000');
  const bad = await post({ ...fixture, payments: [...fixture.payments, fixture.payments[0]] });
  assert.equal(bad.status, 400);
  const unknown = await post({ ...fixture, unknown: true });
  assert.equal(unknown.status, 400);
  console.log('API smoke passed: health, valid report, duplicate rejection, unexpected-field rejection.');
} finally {
  api.kill();
  await exited;
}
