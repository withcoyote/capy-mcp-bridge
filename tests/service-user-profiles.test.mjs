// Profiles whose Capy key belongs to a Capy service user rather than a member.
// These tests load only the modules they check, so they run without the generated API contract.
import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from './d1.mjs';
import { allIdentityEnvironments, configuredBridgeActorIds, configuredBridgeActors, identityEnabled,
  identityId, resolveProfile } from '../src/identities.mjs';
import { isBridgeActor, isBridgeAuthored } from '../src/bridge-authors.mjs';
import { scanIssues } from '../src/issues.mjs';

const HARBOR = 'project_01EXAMPLE00000000000000001';
const profiles = () => ({
  kiwi: { name: 'Kiwi', credential_binding: 'CAPY_KIWI_API_KEY', actor_id: 'user_kiwi', target: 'kiwi', project_ids: '*', enabled: true },
  heron: { name: 'Heron', credential_binding: 'CAPY_HERON_API_KEY', actor_id: 'svc_heron', actor_kind: 'service',
    target: 'heron', project_ids: [HARBOR], enabled: true },
  wren: { name: 'Wren', credential_binding: 'CAPY_WREN_API_KEY', actor_id: 'svc_wren', actor_kind: 'service',
    target: 'heron', project_ids: [HARBOR], enabled: true },
});
function configured(mutate = () => {}) {
  const entries = profiles();
  mutate(entries);
  return { DB: database(), CALLBACK_HOSTS: 'connectors.api.openai.com', CAPY_KIWI_API_KEY: 'kiwi_test',
    CAPY_HERON_API_KEY: 'heron_test', CAPY_WREN_API_KEY: 'wren_test', BRIDGE_IDENTITIES_JSON: JSON.stringify(entries) };
}
const selected = (env, id) => allIdentityEnvironments(env).find(e => identityId(e) === id);

test('a profile without actor_kind is a member, and actor_kind "service" marks a Capy service user', () => {
  const env = configured();
  assert.equal(resolveProfile(env, 'kiwi').actorKind, 'user');
  assert.equal(resolveProfile(env, 'heron').actorKind, 'service');
  const heron = selected(env, 'heron'), kiwi = selected(env, 'kiwi');
  assert.equal(heron.ACTOR_ID, 'svc_heron');
  assert.equal(heron.ACTOR_KIND, 'service');
  assert.equal(heron.CAPY_API_KEY, 'heron_test');
  assert.equal(heron.CAPY_KIWI_API_KEY, undefined, 'a service profile gets only its own key');
  assert.equal(kiwi.ACTOR_KIND, 'user');
  assert.equal(identityEnabled(heron), true);
});

test('two service-user profiles stay separate identities, each with its own key', () => {
  const env = configured(), heron = selected(env, 'heron'), wren = selected(env, 'wren');
  assert.notEqual(identityId(heron), identityId(wren));
  assert.notEqual(heron.CAPY_API_KEY, wren.CAPY_API_KEY);
  assert.equal(heron.CAPY_WREN_API_KEY, undefined);
  assert.equal(wren.CAPY_HERON_API_KEY, undefined);
});

test('an unknown actor_kind fails closed for the whole registry', () => {
  for (const bad of ['admin', 'User', '', null, 7]) {
    const env = configured(entries => { entries.heron.actor_kind = bad; });
    assert.equal(resolveProfile(env, 'kiwi'), null, 'bad kind ' + JSON.stringify(bad));
    assert.deepEqual(allIdentityEnvironments(env), []);
  }
});

test('a selected environment whose kind was changed afterwards is no longer enabled', () => {
  const heron = selected(configured(), 'heron');
  assert.equal(identityEnabled({ ...heron, ACTOR_KIND: 'user' }), false);
});

test('the legacy single-key setup can be a service user through ACTOR_KIND', () => {
  const legacy = { DB: database(), TARGET: 'kiwi', ACTOR_ID: 'svc_legacy', ACTOR_KIND: 'service', CAPY_API_KEY: 'legacy_test' };
  assert.deepEqual(configuredBridgeActors(legacy), [{ kind: 'service', id: 'svc_legacy' }]);
  assert.equal(resolveProfile(legacy, 'legacy').actorKind, 'service');
  assert.equal(resolveProfile({ ...legacy, ACTOR_KIND: 'robot' }, 'legacy'), null);
  assert.equal(resolveProfile({ ...legacy, ACTOR_KIND: undefined }, 'legacy').actorKind, 'user');
});

test('bridge authorship matches the configured kind as well as the id', () => {
  const env = configured();
  assert.deepEqual([...configuredBridgeActors(env)].map(a => a.kind + ':' + a.id), ['user:user_kiwi', 'service:svc_heron', 'service:svc_wren']);
  assert.deepEqual([...configuredBridgeActorIds(env)], ['user_kiwi', 'svc_heron', 'svc_wren']);
  assert.equal(isBridgeActor(env, { kind: 'service', id: 'svc_heron' }), true);
  assert.equal(isBridgeActor(env, { kind: 'user', id: 'svc_heron' }), false, 'a member with the same id is someone else');
  assert.equal(isBridgeActor(env, { kind: 'service', id: 'user_kiwi' }), false);
  assert.equal(isBridgeActor(env, { kind: 'thread', id: 'svc_heron' }), false);
  assert.equal(isBridgeAuthored(env, { author: { kind: 'service', id: 'svc_wren' }, source: 'user' }), true);
  assert.equal(isBridgeAuthored(env, { author: { kind: 'user', id: 'svc_wren' }, source: 'user' }), false);
  assert.equal(isBridgeAuthored(env, { author: { kind: 'service', id: 'svc_someone_else' }, source: 'user' }), false);
  assert.equal(isBridgeAuthored(env, { authorId: 'user_kiwi', source: 'user' }), true, 'top-level ids still mean a member');
  assert.equal(isBridgeAuthored(env, { authorId: 'svc_heron', source: 'user' }), false);
});

// A stand-in for Capy's API that records each request and answers with an empty listing.
function recordingCapy(t) {
  const urls = [], original = globalThis.fetch;
  globalThis.fetch = async url => {
    urls.push(new URL(url));
    return new Response(JSON.stringify({ items: [], cursor: null }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  t.after(() => { globalThis.fetch = original; });
  return urls;
}
const held = () => ({ lease: 'lease_test', deadline: Date.now() + 60_000 });

test('a service-user profile does not ask Capy for issues assigned to or mentioning it', async t => {
  const urls = recordingCapy(t), env = configured(), heron = selected(env, 'heron');
  const result = await scanIssues(heron, [], Date.now(), held()).catch(e => e);
  assert.ok(!(result instanceof Error) || !/assignee|mentioned/.test(String(result)), String(result));
  assert.deepEqual(urls.filter(u => u.pathname.endsWith('/issues')), [], 'no issue listing for a service user');
});

test('a member profile still lists its assigned and mentioned issues', async t => {
  const urls = recordingCapy(t), env = configured(), kiwi = selected(env, 'kiwi');
  await scanIssues(kiwi, [], Date.now(), held()).catch(() => {});
  const fields = urls.filter(u => u.pathname.endsWith('/issues')).map(u => ['assignee', 'mentioned'].find(f => u.searchParams.get(f) === 'user_kiwi'));
  assert.deepEqual(fields, ['assignee', 'mentioned']);
});
