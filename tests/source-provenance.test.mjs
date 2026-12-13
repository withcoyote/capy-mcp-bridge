import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { trackedSources } from '../tools/manifest.mjs';

const checkout = { skip: !existsSync(new URL('../.git', import.meta.url)) && 'Git checkout required' };

test('the checkout excludes the API description, generated contract and build output', checkout, () => {
  assert.ok(trackedSources().includes('contracts/policy.csv'));
  const local = ['contracts/contract.json', 'openapi.json', 'dist/worker.js'];
  assert.equal(execFileSync('git', ['check-ignore', '--', ...local], { encoding: 'utf8' }), local.join('\n') + '\n');
});

test('the manifest checks tracked names and bytes and refuses a staged API description', checkout, t => {
  const cwd = mkdtempSync(join(tmpdir(), 'bridge-source-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const tool = fileURLToPath(new URL('../tools/manifest.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [tool, ...args], { cwd, encoding: 'utf8' });
  const git = (...args) => execFileSync('git', args, { cwd });
  const manifest = join(cwd, 'MANIFEST.sha256');
  git('init', '-q');
  writeFileSync(manifest, '');
  writeFileSync(join(cwd, '.tracked'), 'original');
  writeFileSync(join(cwd, 'openapi.json'), '{}');
  git('add', 'MANIFEST.sha256', '.tracked');
  assert.equal(run('--write').status, 0);
  assert.equal(run().status, 0);
  const saved = readFileSync(manifest, 'utf8');
  assert.match(saved, /^[0-9a-f]{64}  \.tracked\n$/);
  writeFileSync(join(cwd, '.tracked'), 'changed');
  assert.equal(run().status, 1);
  writeFileSync(join(cwd, '.tracked'), 'original');
  writeFileSync(join(cwd, 'new.md'), 'new');
  git('add', 'new.md');
  assert.equal(run().status, 1);
  git('add', '-f', 'openapi.json');
  assert.match(run('--write').stderr, /Untrack the API description/);
  assert.equal(readFileSync(manifest, 'utf8'), saved);
});
