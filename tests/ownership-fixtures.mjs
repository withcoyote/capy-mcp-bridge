import { environment } from './d1.mjs';
import { registerCrewWorker } from '../src/crew.mjs';
import { resolveIdentityEnvironment } from '../src/identities.mjs';

export const PROJECT = 'project_shared';
export async function ownershipFixture(t, proof) {
  const root = { ...environment(), DOT_ROUTING_ENABLED: 'true', OWNERSHIP_ENABLED: 'true', OWNERSHIP_NAMESPACE: 'capy_org_fixture',
    CHATGPT_CAPY_KEY: 'chatgpt_fixture_key', TUNDRA_CAPY_KEY: 'tundra_fixture_key',
    BRIDGE_IDENTITIES_JSON: JSON.stringify({
      chatgpt: { name: 'ChatGPT', credential_binding: 'CHATGPT_CAPY_KEY', actor_id: 'actor_chatgpt', target: 'tundra', project_ids: [PROJECT], enabled: true },
      tundra: { name: 'Tundra', credential_binding: 'TUNDRA_CAPY_KEY', actor_id: 'actor_tundra', target: 'tundra', project_ids: [PROJECT], enabled: true },
    }) };
  t.after(() => root.DB.raw.close());
  const at = Date.now();
  for (const id of ['chatgpt', 'tundra']) {
    root.DB.raw.prepare('INSERT INTO oauth_clients VALUES(?,?,?)').run('client_' + id, '["https://chatgpt.com/connector_platform_oauth_redirect"]', at);
    root.DB.raw.prepare('INSERT INTO oauth_tokens VALUES(?,?,?,?,?,?)').run('hash_' + id, 'access', 'client_' + id, 'grant_' + id, at, at + 86400000);
    root.DB.raw.prepare('INSERT INTO oauth_grant_identities VALUES(?,?,?)').run('grant_' + id, id, at);
  }
  const ga = 'grant_chatgpt', gb = 'grant_tundra';
  const a = await resolveIdentityEnvironment(root, ga), b = await resolveIdentityEnvironment(root, gb);
  const wa = await registerCrewWorker(a, ga, { name: 'Orchestrator' }), wb = await registerCrewWorker(b, gb, { name: 'Tundra' });
  return { root, a, b, wa, wb, ga, gb, pa: proof(wa), pb: proof(wb) };
}
