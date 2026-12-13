// Synthetic input only. Retaining a reviewed download must not weaken either pin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, generate } from '../tools/contract/generate.mjs';

const policy = 'operation_id,name,category,scope\nwidgets.list,demo_widgets_list,read,global\n';
const raw = Buffer.from(JSON.stringify({ openapi: '3.1.0', paths: {
  '/widgets': { get: { operationId: 'widgets.list', parameters: [] } },
} }));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pins = { description: sha(raw), contract: sha(generate(raw, policy)) };
const fetcher = async () => new Response(raw);
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'contract-retention-'));
  t.after(() => rmSync(directory, { force: true, recursive: true }));
  return { directory, saveOpenapi: join(directory, 'reviewed.json') };
}

test('a verified download can be retained and rebuilt offline with exactly the same pins', async t => {
  const { saveOpenapi } = fixture(t);
  const downloaded = await build({ policy, pins, fetcher, saveOpenapi });
  assert.deepEqual(readFileSync(saveOpenapi), raw);
  if (process.platform !== 'win32') assert.equal(statSync(saveOpenapi).mode & 0o777, 0o600);
  const offline = await build({ openapi: saveOpenapi, policy, pins });
  assert.equal(offline, downloaded);
  assert.equal(sha(offline), pins.contract);
});

test('neither a different source nor an unexpected generated contract is archived', async t => {
  const { directory, saveOpenapi } = fixture(t);
  await assert.rejects(build({ policy, pins, fetcher: async () => new Response('{}'), saveOpenapi }), /not the one this release was qualified against/);
  assert.deepEqual(readdirSync(directory), []);
  await assert.rejects(build({ policy, pins: { ...pins, contract: 'f'.repeat(64) }, fetcher, saveOpenapi }), /generated contract is not the pinned one/);
  assert.deepEqual(readdirSync(directory), []);
});

test('retention never replaces an existing input or silently ignores a failed save', async t => {
  const { directory, saveOpenapi } = fixture(t);
  writeFileSync(saveOpenapi, 'keep this existing input');
  await assert.rejects(build({ policy, pins, fetcher, saveOpenapi }), /existing files are never replaced/);
  assert.equal(readFileSync(saveOpenapi, 'utf8'), 'keep this existing input');
  await assert.rejects(build({ policy, pins, fetcher, saveOpenapi: join(directory, 'missing', 'input.json') }), /Could not save/);
  assert.deepEqual(readdirSync(directory), ['reviewed.json']);
});

test('retention is explicit and only applies to a download', async t => {
  const { directory, saveOpenapi } = fixture(t);
  assert.equal(await build({ policy, pins, fetcher }), generate(raw, policy));
  assert.deepEqual(readdirSync(directory), []);
  await assert.rejects(build({ policy, pins, saveOpenapi }), /requires --fetch/);
  await assert.rejects(build({ policy, pins, fetcher, openapi: 'unused.json', saveOpenapi }), /requires --fetch/);
  assert.deepEqual(readdirSync(directory), []);
});

test('retention cannot overwrite the generated contract or enter the checkout through a symbolic link', async t => {
  const { directory } = fixture(t);
  const contracts = fileURLToPath(new URL('../contracts/', import.meta.url));
  let fetched = false;
  const unused = async () => { fetched = true; return new Response(raw); };
  await assert.rejects(build({ policy, pins, fetcher: unused, saveOpenapi: join(contracts, 'contract.json') }), /outside this checkout/);
  if (process.platform !== 'win32') {
    symlinkSync(contracts, join(directory, 'linked'));
    await assert.rejects(build({ policy, pins, fetcher: unused, saveOpenapi: join(directory, 'linked', 'input.json') }), /outside this checkout/);
  }
  assert.equal(fetched, false);
});
