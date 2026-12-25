import test from 'node:test';
import assert from 'node:assert/strict';
import { ConfigService } from '@nestjs/config';
import { HealthService } from '../dist/health/health.service.js';

test('health reports operational metadata without credentials', () => {
  const config = new ConfigService({ app: { name: 'HerAgent API', version: '0.2.0', environment: 'test' }, secret: 'private' });
  const result = new HealthService(config).getHealth();
  assert.equal(result.status, 'okay');
  assert.equal(result.service, 'HerAgent API');
  assert.equal(result.version, '0.2.0');
  assert.equal(result.environment, 'test');
  assert(result.uptime >= 0);
  assert(!Number.isNaN(Date.parse(result.timestamp)));
  assert(!Object.hasOwn(result, 'secret'));
});
