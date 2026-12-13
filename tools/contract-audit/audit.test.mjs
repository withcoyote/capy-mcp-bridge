import test from 'node:test';
import assert from 'node:assert/strict';
import {audit} from './audit.mjs';
import { generate } from '../contract/generate.mjs';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const old=()=>({operations:[{operation_id:'messages.send',method:'POST',path:'/api/v1/threads/{threadId}/messages',parameters:[{in:'path',name:'threadId',required:true}],body:{type:'object',properties:{text:{type:'string'},clientKey:{type:'string'}},required:['text']}}]});
const spec=()=>({openapi:'3.1.0',paths:{'/api/v1/threads/{threadId}/messages':{parameters:[{in:'path',name:'threadId',required:true}],post:{operationId:'messages.send',requestBody:{content:{'application/json':{schema:{type:'object',properties:{text:{type:'string'},clientKey:{type:'string'}},required:['text']}}}}}}}});
const post=s=>s.paths['/api/v1/threads/{threadId}/messages'].post;
test('matching pinned and published operations',()=>assert.deepEqual(audit(old(),spec()).summary,{pinned:1,published:1,added:0,removed:0,changed:0,manualReview:0,missingOperationIds:0}));
test('new endpoint is flagged for review, never granted',()=>{const s=spec();s.paths['/api/v1/usage']={get:{operationId:'usage.get'}};const r=audit(old(),s);assert.equal(r.summary.added,1);assert.match(r.added[0].disposition,/do not expose/)});
test('renamed operation is addition plus removal',()=>{const s=spec();post(s).operationId='messages.create';const r=audit(old(),s);assert.equal(r.summary.removed,1);assert.equal(r.summary.added,1)});
test('changed method and route flagged',()=>{const s=spec(),p=post(s);delete s.paths['/api/v1/threads/{threadId}/messages'];s.paths['/api/v2/messages']={put:p};assert.equal(audit(old(),s).changed[0].newRoute,'PUT /api/v2/messages')});
test('parameter addition and newly required field',()=>{const s=spec();post(s).parameters=[{in:'query',name:'limit',required:false}];const schema=post(s).requestBody.content['application/json'].schema;schema.required.push('clientKey');const x=audit(old(),s).changed[0];assert.deepEqual(x.parameters.added,['query:limit']);assert.deepEqual(x.body.newlyRequired,['clientKey'])});
test('required added and removed properties',()=>{const s=spec();const schema=post(s).requestBody.content['application/json'].schema;delete schema.properties.clientKey;schema.properties.delivery={type:'string'};schema.required.push('delivery');const x=audit(old(),s).changed[0].body;assert.deepEqual(x.added,['delivery']);assert.deepEqual(x.removed,['clientKey']);assert.deepEqual(x.newlyRequired,['delivery'])});
test('local refs and allOf at top level',()=>{const s=spec();const body=post(s).requestBody;const schema=body.content['application/json'].schema;s.components={schemas:{Base:schema,Extended:{allOf:[{$ref:'#/components/schemas/Base'},{properties:{files:{type:'array'}}}]}}};body.content['application/json'].schema={$ref:'#/components/schemas/Extended'};assert.deepEqual(audit(old(),s).changed[0].body.added,['files'])});
test('schema reference siblings cannot silently discard added or required fields',()=>{
  for (const chained of [false,true]) {
    const s=spec(),body=post(s).requestBody.content['application/json'];
    s.components={schemas:{Base:body.schema,Extended:{$ref:'#/components/schemas/Base',properties:{newField:{type:'string'}},required:['newField']}}};
    body.schema=chained?{$ref:'#/components/schemas/Extended'}:s.components.schemas.Extended;
    const report=audit(old(),s);
    assert.equal(report.summary.manualReview,1);
    assert.match(report.manualReview[0].reason,/reference siblings/);
  }
});
test('path parameter overridden by operation parameter',()=>{const s=spec();post(s).parameters=[{in:'path',name:'threadId',required:true}];assert.equal(audit(old(),s).summary.changed,0)});
test('unsupported complex body requires manual review',()=>{const s=spec();post(s).requestBody.content['application/json'].schema={oneOf:[{type:'string'},{type:'number'}]};assert.equal(audit(old(),s).summary.manualReview,1)});
test('external ref requires manual review',()=>{const s=spec();post(s).requestBody.content['application/json'].schema={$ref:'https://example.invalid/schema'};assert.equal(audit(old(),s).summary.manualReview,1)});
test('duplicate operation IDs fail rather than overwrite',()=>{const s=spec();s.paths['/other']={post:{operationId:'messages.send'}};assert.throws(()=>audit(old(),s),/Duplicate/)});
test('empty or malformed inputs fail',()=>{assert.throws(()=>audit({operations:[]},spec()),/no operations/);assert.throws(()=>audit(old(),{}),/OpenAPI/)});
test('unnamed HTTP route flagged',()=>{const s=spec();s.paths['/other']={get:{}};assert.deepEqual(audit(old(),s).missingOperationIds,['GET /other'])});

test('unsupported body retains changed route in manual review',()=>{const s=spec(),p=post(s);delete s.paths['/api/v1/threads/{threadId}/messages'];s.paths['/other']={put:p};p.requestBody.content['application/json'].schema={type:'array'};const r=audit(old(),s);assert.equal(r.manualReview[0].newRoute,'PUT /other')});
test('malformed required fields never report clean',()=>{const s=spec();post(s).requestBody.content['application/json'].schema.required='text';assert.equal(audit(old(),s).summary.manualReview,1)});
test('malformed path item fails closed',()=>{const s=spec();s.paths['/other']=null;assert.throws(()=>audit(old(),s),/Invalid OpenAPI path item/)});
test('CLI returns auditable hashes and distinguishes match, drift and invalid input',()=>{const dir=mkdtempSync(join(tmpdir(),'capy-audit-'));try{const a=join(dir,'pinned.json'),b=join(dir,'openapi.json'),cli=fileURLToPath(new URL('./audit.mjs',import.meta.url));writeFileSync(a,JSON.stringify(old()));writeFileSync(b,JSON.stringify(spec()));const run=()=>spawnSync(process.execPath,[cli,a,b,'--check'],{encoding:'utf8'});let r=run();assert.equal(r.status,0);assert.match(JSON.parse(r.stdout).inputs.pinnedSha256,/^[a-f0-9]{64}$/);const s=spec();s.paths['/new']={get:{operationId:'new.get'}};writeFileSync(b,JSON.stringify(s));r=run();assert.equal(r.status,1);assert.equal(JSON.parse(r.stdout).summary.added,1);writeFileSync(b,'invalid');assert.equal(run().status,2)}finally{rmSync(dir,{recursive:true,force:true})}});

const fieldHeader = 'operation_id,field,rule\n';
const fieldPolicy = fieldHeader + 'widgets.create,group,require\nwidgets.create,privateHint,deny\n';
const policy = 'operation_id,name,category,scope\nwidgets.create,demo_widget_create,write,project\n';
function example() {
  const schema = { type: 'object', properties: {
    label: { type: 'string' }, group: { type: 'string' }, privateHint: { type: 'string' },
    shape: { $ref: '#/components/schemas/Shape' },
  } };
  const operation = {
    operationId: 'widgets.create',
    parameters: [{ in: 'query', name: 'group', required: false, schema: { type: 'string' } }],
    requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Input' } } } },
  };
  const live = { openapi: '3.1.0', paths: { '/widgets': { post: operation } },
    components: { schemas: { Input: schema, Shape: { type: 'object', properties: { radius: { type: 'number' } } } } } };
  const pinned = JSON.parse(generate(JSON.stringify(live), policy, undefined, fieldPolicy));
  return { live, pinned, operation, schema };
}

test('policy effects explain the raw difference on identical input, preserving unrelated changes', () => {
  const { live, pinned, schema } = example();
  assert.equal(audit(pinned, live).summary.changed, 1);
  const report = audit(pinned, live, fieldPolicy);
  assert.equal(report.summary.changed, 0);
  assert.equal(report.summary.manualReview, 0);
  assert.deepEqual(report.changedSchemas, []);
  const [effect] = report.policyEffects;
  assert.deepEqual(effect.parameters.newlyRequired, ['query:group']);
  assert.deepEqual(effect.body.newlyRequired, ['group']);
  assert.deepEqual(effect.body.removed, ['privateHint']);
  schema.properties.caption = { type: 'string' };
  schema.required = ['caption'];
  const changed = audit(pinned, live, fieldPolicy);
  assert.deepEqual(changed.changed[0].body.added, ['caption']);
  assert.deepEqual(changed.changed[0].body.newlyRequired, ['caption']);
  assert.equal(audit(pinned, live).changed[0].body.added.includes('privateHint'), true);
});

test('projected checks flag type changes, nested schema changes and unmatched rules', () => {
  const { live, pinned, schema } = example();
  schema.properties.group.type = 'integer';
  live.components.schemas.Shape.properties.radius.type = 'string';
  const report = audit(pinned, live, fieldPolicy);
  assert.match(report.manualReview[0].reason, /Projected request details/);
  assert.deepEqual(report.changedSchemas, ['Shape']);
  delete schema.properties.privateHint;
  assert.throws(() => audit(pinned, live, fieldPolicy), /field the API description does not have/);
});

test('policy mode retains unexpected methods and flags unsupported path parameters', () => {
  const { live, pinned } = example();
  live.paths['/widgets'].head = { operationId: 'widgets.inspect' };
  live.paths['/widgets'].parameters = [{ in: 'query', name: 'cursor' }];
  const report = audit(pinned, live, fieldPolicy);
  assert.equal(report.added[0].endpoint, 'HEAD /widgets');
  assert.match(report.manualReview[0].reason, /path-level parameters/);
  assert.equal(report.policyEffects.length, 0);
});

test('CLI hashes the optional policy and --check distinguishes its effects from review findings', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'capy-policy-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const { live, pinned } = example();
  const cli = fileURLToPath(new URL('./audit.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [cli, 'pinned.json', 'api.json', '--check', ...args], { cwd, encoding: 'utf8' });
  writeFileSync(join(cwd, 'pinned.json'), JSON.stringify(pinned));
  writeFileSync(join(cwd, 'api.json'), JSON.stringify(live));
  writeFileSync(join(cwd, 'policy.csv'), fieldPolicy);
  assert.equal(run().status, 1);
  const projected = run('--field-policy', 'policy.csv');
  assert.equal(projected.status, 0, projected.stderr);
  assert.match(JSON.parse(projected.stdout).inputs.fieldPolicySha256, /^[0-9a-f]{64}$/);
  live.components.schemas.Shape.properties.radius.type = 'string';
  writeFileSync(join(cwd, 'api.json'), JSON.stringify(live));
  assert.equal(run('--field-policy', 'policy.csv').status, 1);
  assert.equal(run('--field-policy').status, 2);
  writeFileSync(join(cwd, 'policy.csv'), fieldHeader + 'widgets.create,group,typo\n');
  assert.equal(run('--field-policy', 'policy.csv').status, 2);
});
