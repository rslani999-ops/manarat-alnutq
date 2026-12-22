import test from 'node:test';
import assert from 'node:assert/strict';
import { wordToFileName, isR2ImageUrl } from '../api/ai-image.js';

test('new images use WebP names and legacy PNG names stay stable', () => {
  assert.equal(wordToFileName('باب'), 'باب_xjih.webp');
  assert.equal(wordToFileName('باب', 'png'), 'باب_xjih.png');
});

test('only saved R2 URLs are accepted for the cache', () => {
  assert.equal(isR2ImageUrl('https://pub-example.r2.dev/باب_xjih.webp'), true);
  assert.equal(isR2ImageUrl('data:image/png;base64,AAAA'), false);
  assert.equal(isR2ImageUrl('https://example.com/image.png'), false);
});
