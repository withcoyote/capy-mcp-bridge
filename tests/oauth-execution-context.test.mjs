import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.mjs';
import { environment } from './d1.mjs';
import { tokens } from './helpers.mjs';
import { ORIGIN, connect, executionContext, mockOwner, rpcRequest } from './worker-client.mjs';

// Production always supplies ExecutionContext. The original test helper omitted it, hiding
// a dispatcher regression that accidentally passed this object as OAuth's numeric clock.
test('OAuth registration, approval, code exchange and refresh work through the real three-argument Worker entry point', async t => {
  const env = environment(), { ctx, pending } = executionContext();
  const request = (path, init) => worker.fetch(new Request(ORIGIN + path, init), env, ctx);
  const { clientId, body: first } = await connect(request, env, await mockOwner(t, env));
  const renewal = () => request('/token', { method: 'POST', body: new URLSearchParams({
    grant_type: 'refresh_token', client_id: clientId, refresh_token: first.refresh_token }) });
  const renewed = await renewal();
  assert.equal(renewed.status, 200);
  const second = await renewed.json();
  assert.notEqual(first.refresh_token, second.refresh_token);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM oauth_tokens').get().n, 2);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM oauth_spent_refresh').get().n, 1);
  assert.equal((await renewal()).status, 400, 'a spent refresh still fails');
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM oauth_tokens').get().n, 0, 'same-client replay still revokes descendants');
  assert.equal(pending.length, 0, 'OAuth never treats ExecutionContext as a clock or background job');
});

test('the MCP route still receives ExecutionContext for bounded crew maintenance', async () => {
  const env = { ...environment(), DOT_ROUTING_ENABLED: 'true' }, first = await tokens(env);
  const { ctx, pending } = executionContext();
  const init = rpcRequest(first.body.access_token, 'tools/call', {
    name: 'bridge_worker_register', arguments: { name: 'Execution context fixture' } });
  const response = await worker.fetch(new Request(ORIGIN + '/mcp', init), env, ctx);
  assert.equal(response.status, 200);
  assert.notEqual((await response.json()).result?.isError, true);
  assert.equal(pending.length, 1, 'MCP receives the context and schedules its maintenance');
  await Promise.all(pending);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM crew_workers').get().n, 1);
});
