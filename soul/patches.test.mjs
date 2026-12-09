import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyPatches } from './patches.mjs';

function repo(text) {
  const root = mkdtempSync(join(tmpdir(), 'soul-patches-'));
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'test');
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/app.ts'), text);
  git('add', '-A');
  git('commit', '-qm', 'base');
  return { root, git, file: (path) => readFileSync(join(root, path), 'utf8') };
}

const base = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', ''].join('\n');

function savePatch(r, from, to) {
  writeFileSync(join(r.root, 'src/app.ts'), base.replace(from, to));
  mkdirSync(join(r.root, 'soul/patches'), { recursive: true });
  writeFileSync(
    join(r.root, 'soul/patches/010-change.patch'),
    r.git('diff', '--full-index', 'HEAD', '--', 'src/app.ts'),
  );
  r.git('checkout', 'HEAD', '--', 'src/app.ts');
}

test('applies a patch once and skips it the second time', () => {
  const r = repo(base);
  savePatch(r, 'two', 'TWO');
  assert.deepEqual(applyPatches(r.root).applied, ['010-change.patch']);
  assert.match(r.file('src/app.ts'), /TWO/);
  const again = applyPatches(r.root);
  assert.deepEqual(again.applied, []);
  assert.deepEqual(again.skipped, ['010-change.patch']);
});

test('still applies when upstream changed other lines of the file', () => {
  const r = repo(base);
  savePatch(r, 'two', 'TWO');
  writeFileSync(join(r.root, 'src/app.ts'), base.replace('seven', 'SEVEN'));
  r.git('commit', '-qam', 'upstream');
  const result = applyPatches(r.root);
  assert.deepEqual(result.failed, []);
  assert.match(r.file('src/app.ts'), /TWO[\s\S]*SEVEN/);
});

test('reports a patch whose lines upstream changed too', () => {
  const r = repo(base);
  savePatch(r, 'two', 'TWO');
  writeFileSync(join(r.root, 'src/app.ts'), base.replace('two', 'dos'));
  r.git('commit', '-qam', 'upstream');
  const result = applyPatches(r.root);
  assert.equal(result.failed.length, 1);
  assert.equal(result.failed[0].name, '010-change.patch');
});

test('merges a patch whose context upstream moved, even after the branding changed the file', () => {
  const r = repo(base);
  savePatch(r, 'two', 'TWO');
  writeFileSync(join(r.root, 'src/app.ts'), base.replace('four', 'FOUR'));
  r.git('commit', '-qam', 'upstream');
  writeFileSync(join(r.root, 'src/app.ts'), base.replace('four', 'FOUR').replace('eight', 'EIGHT'));
  const result = applyPatches(r.root);
  assert.deepEqual(result.failed, []);
  assert.deepEqual(result.merged, ['010-change.patch']);
  assert.match(r.file('src/app.ts'), /TWO[\s\S]*FOUR[\s\S]*EIGHT/);
  assert.equal(r.git('diff', '--cached', '--name-only'), '');
});

test('does nothing without a patches folder', () => {
  const r = repo(base);
  assert.deepEqual(applyPatches(r.root), { applied: [], merged: [], skipped: [], failed: [] });
});
