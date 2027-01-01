import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedR2Url, usageLevel, quotaPercent } from '../api/r2-usage.js';

test('only files in the site R2 bucket are measured', () => {
  assert.equal(isAllowedR2Url('https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev/manarat-card-x.webp'), true);
  assert.equal(isAllowedR2Url('https://pub-other.r2.dev/file.webp'), false);
  assert.equal(isAllowedR2Url('https://example.com/file.webp'), false);
  assert.equal(isAllowedR2Url('data:image/png;base64,AAAA'), false);
});

test('alert levels trigger at 80% and 95% of the free quota', () => {
  assert.equal(usageLevel(0), 'ok');
  assert.equal(usageLevel(79.99), 'ok');
  assert.equal(usageLevel(80), 'warning');
  assert.equal(usageLevel(94.99), 'warning');
  assert.equal(usageLevel(95), 'critical');
  assert.equal(usageLevel(100), 'critical');
});

test('quota percent is computed against the 10GB free quota', () => {
  const quota = 10 * 1024 * 1024 * 1024;
  assert.equal(quotaPercent(0), 0);
  assert.equal(quotaPercent(quota / 2), 50);
  assert.equal(quotaPercent(quota), 100);
  assert.equal(quotaPercent(quota * 2), 100);
});
