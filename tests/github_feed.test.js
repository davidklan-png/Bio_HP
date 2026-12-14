import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { timeAgo, langClass } = createRequire(import.meta.url)('../assets/js/github-feed.js');

describe('github-feed: timeAgo', () => {
  const NOW = new Date('2026-05-09T12:00:00Z').getTime();

  it('returns empty string for invalid date', () => {
    assert.strictEqual(timeAgo('not-a-date', NOW), '');
  });

  it('returns "today" for under one day ago', () => {
    const iso = new Date(NOW - 3 * 60 * 60 * 1000).toISOString();
    assert.strictEqual(timeAgo(iso, NOW), 'today');
  });

  it('returns "yesterday" for ~1 day ago', () => {
    const iso = new Date(NOW - 26 * 60 * 60 * 1000).toISOString();
    assert.strictEqual(timeAgo(iso, NOW), 'yesterday');
  });

  it('returns Nd ago for sub-month ranges', () => {
    const iso = new Date(NOW - 5 * 86400000).toISOString();
    assert.strictEqual(timeAgo(iso, NOW), '5d ago');
  });

  it('returns Nmo ago for sub-year ranges', () => {
    const iso = new Date(NOW - 90 * 86400000).toISOString();
    assert.strictEqual(timeAgo(iso, NOW), '3mo ago');
  });

  it('returns Ny ago for year+ ranges', () => {
    const iso = new Date(NOW - 400 * 86400000).toISOString();
    assert.strictEqual(timeAgo(iso, NOW), '1y ago');
  });
});

describe('github-feed: langClass', () => {
  it('returns empty string for falsy input', () => {
    assert.strictEqual(langClass(null), '');
    assert.strictEqual(langClass(undefined), '');
    assert.strictEqual(langClass(''), '');
  });

  it('maps known languages to their slug', () => {
    assert.strictEqual(langClass('Python'), 'py');
    assert.strictEqual(langClass('TypeScript'), 'ts');
    assert.strictEqual(langClass('JavaScript'), 'js');
    assert.strictEqual(langClass('HTML'), 'html');
    assert.strictEqual(langClass('Shell'), 'shell');
  });

  it('returns empty string for unknown languages', () => {
    assert.strictEqual(langClass('Brainfuck'), '');
  });
});
