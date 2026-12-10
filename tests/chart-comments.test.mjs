import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createCommentRoutes} from '../src/lib/comments/server.ts';
import {createCommentStore} from '../src/lib/comments/store.ts';
import {createLabosSignIn} from '../src/lib/labos-sign-in/server.ts';

const origin = 'https://www.plneuro.xyz';
const chart = 'neurotech-search-terms';
const ada = {memberUid:'member-ada', name:'Ada Reader'};
const bo = {memberUid:'member-bo', name:'Bo Writer'};

async function setup(t, {env = {ATLAS_COMMENTS_ENABLED:'true'}, required = true} = {}) {
  const pg = new PGlite();
  t.after(() => pg.close());
  await pg.exec(await readFile(new URL('../db/comments/001-comments.sql', import.meta.url), 'utf8'));
  const db = {query: async (sql, params = []) => { const result = await pg.query(sql, params); return {rows:result.rows, rowCount:result.affectedRows ?? result.rows.length}; }};
  // The session cookie is stood in by a header so the tests exercise identity handling, not cookie signing (covered in labos-sign-in.test.mjs).
  const signIn = {required, reader: request => ({ada, bo})[request.headers.get('X-Test-Member')] ?? null};
  return {pg, routes:createCommentRoutes({env, store:createCommentStore(db), signIn})};
}
const req = (path, {method = 'GET', member, body, headers = {}} = {}) => new Request(`${origin}/api/comments${path}`, {method, headers:{...(method !== 'GET' ? {Origin:origin, 'Content-Type':'application/json'} : {}), ...(member ? {'X-Test-Member':member} : {}), ...headers}, body:body === undefined ? undefined : JSON.stringify(body)});
const post = (routes, member, body) => routes.create(req('', {method:'POST', member, body}));
const list = async (routes, member) => (await routes.list(req(`?chart=${chart}`, {member}))).json();

test('off unless the switch, LabOS sign-in and a database are all configured', async t => {
  for (const [env, required] of [[{}, true], [{ATLAS_COMMENTS_ENABLED:'true'}, false], [{ATLAS_COMMENTS_ENABLED:'true', ATLAS_COMMENTS_DATABASE_URL:'not-a-url'}, true]]) {
    const routes = createCommentRoutes({env, signIn:{required, reader:() => ada}});
    assert.equal(routes.enabled, false);
    assert.deepEqual(await (await routes.list(req(`?chart=${chart}`))).json(), {enabled:false});
    assert.equal((await post(routes, 'ada', {chart, body:'hi'})).status, 404);
  }
  const {routes} = await setup(t);
  assert.equal(routes.enabled, true);
});

test('real LabOS sign-in stays required: with it off, comments are off', async () => {
  const signIn = createLabosSignIn({env:{}});
  assert.equal(createCommentRoutes({env:{ATLAS_COMMENTS_ENABLED:'true', ATLAS_COMMENTS_DATABASE_URL:'postgres://x/y'}, signIn}).enabled, false);
});

test('signed-out readers see who is talking and how much, never what was said, and cannot write', async t => {
  const {routes} = await setup(t);
  assert.equal((await post(routes, 'ada', {chart, body:'Is this normalised the same way as last time?'})).status, 201);
  assert.equal((await post(routes, 'bo', {chart, body:'Yes, same method.'})).status, 201);
  const teaser = await list(routes);
  assert.deepEqual(teaser, {enabled:true, signedIn:false, teaser:{count:2, people:['Ada Reader', 'Bo Writer']}});
  assert.doesNotMatch(JSON.stringify(teaser), /normalised|member-/);
  const refused = await post(routes, undefined, {chart, body:'anonymous'});
  assert.equal(refused.status, 401);
  assert.deepEqual(await refused.json(), {error:'sign_in_required'});
});

test('authors come from the session, threads are one level deep, and pins and views are kept', async t => {
  const {routes} = await setup(t);
  const view = 'hide=bci&extrapolate=1';
  const {id} = await (await post(routes, 'ada', {chart, body:'  Look at the last year  ', pin:{x:0.8, y:0.2}, view})).json();
  const reply = await post(routes, 'bo', {chart, body:'Agreed', parentId:id, pin:{x:0.1, y:0.1}});
  assert.equal(reply.status, 201);
  const {id:replyId} = await reply.json();
  assert.equal((await post(routes, 'ada', {chart, body:'too deep', parentId:replyId})).status, 404);
  assert.equal((await post(routes, 'ada', {chart:'citation-latency', body:'wrong chart', parentId:id})).status, 404);
  assert.equal((await post(routes, 'ada', {chart, body:'spoof', author:'Someone else'})).status, 400, 'no author field is accepted');
  const thread = await list(routes, 'bo');
  assert.equal(thread.signedIn, true);
  assert.equal(thread.viewer, 'Bo Writer');
  const [top] = thread.comments;
  assert.equal(top.author, 'Ada Reader'); assert.equal(top.mine, false); assert.equal(top.body, 'Look at the last year');
  assert.deepEqual(top.pin, {x:0.8, y:0.2}); assert.equal(top.view, view);
  assert.equal(top.replies.length, 1);
  assert.equal(top.replies[0].mine, true); assert.equal(top.replies[0].pin, null, 'replies do not pin');
  assert.doesNotMatch(JSON.stringify(thread), /member-/, 'member ids never reach the page');
});

test('only the author edits or deletes; deleting a comment hides its replies', async t => {
  const {routes} = await setup(t);
  const {id} = await (await post(routes, 'ada', {chart, body:'First'})).json();
  await post(routes, 'bo', {chart, body:'Reply', parentId:id});
  const patch = (member, body) => routes.edit(req(`/${id}`, {method:'PATCH', member, body}), id);
  assert.equal((await patch('bo', {body:'hijack'})).status, 404);
  assert.equal((await patch('ada', {body:'First, edited'})).status, 204);
  const [edited] = (await list(routes, 'ada')).comments;
  assert.equal(edited.body, 'First, edited'); assert.equal(edited.edited, true);
  assert.equal((await routes.remove(req(`/${id}`, {method:'DELETE', member:'bo'}), id)).status, 404);
  assert.equal((await routes.remove(req(`/${id}`, {method:'DELETE', member:'ada'}), id)).status, 204);
  assert.deepEqual((await list(routes, 'ada')).comments, []);
});

test('reactions toggle per member and report the viewer’s own', async t => {
  const {routes} = await setup(t);
  const {id} = await (await post(routes, 'ada', {chart, body:'React to me'})).json();
  const react = (member, reaction) => routes.react(req(`/${id}/reactions`, {method:'POST', member, body:{reaction}}), id);
  assert.equal((await react('bo', 'agree')).status, 204);
  assert.equal((await react('ada', 'agree')).status, 204);
  assert.equal((await react('ada', 'shrug')).status, 400);
  let [comment] = (await list(routes, 'ada')).comments;
  assert.deepEqual(comment.reactions.agree, {count:2, mine:true});
  await react('ada', 'agree');
  [comment] = (await list(routes, 'ada')).comments;
  assert.deepEqual(comment.reactions.agree, {count:1, mine:false});
});

test('writes need the site origin, JSON, a known chart and bounded input', async t => {
  const {routes} = await setup(t);
  assert.equal((await routes.create(req('', {method:'POST', member:'ada', body:{chart, body:'x'}, headers:{Origin:'https://evil.example'}}))).status, 403);
  assert.equal((await routes.create(req('', {method:'POST', member:'ada', body:{chart, body:'x'}, headers:{'Content-Type':'text/plain'}}))).status, 415);
  for (const body of [{chart:'not-a-chart', body:'x'}, {chart, body:'   '}, {chart, body:'x'.repeat(2001)}, {chart, body:'x', pin:{x:2, y:0}}, {chart, body:'x', view:'<script>'}])
    assert.equal((await post(routes, 'ada', body)).status, 400, JSON.stringify(body).slice(0, 60));
  assert.equal((await routes.list(req('?chart=nope', {member:'ada'}))).status, 400);
});

test('the schema itself refuses a reply to a reply', async t => {
  const {pg} = await setup(t);
  const top = '00000000-0000-4000-8000-000000000001', reply = '00000000-0000-4000-8000-000000000002';
  const insert = (id, parent) => pg.query("INSERT INTO atlas_comments.comments (id, chart, parent_id, author_uid, author_name, body) VALUES ($1, $2, $3, 'u', 'U', 'b')", [id, chart, parent]);
  await insert(top, null); await insert(reply, top);
  await assert.rejects(insert('00000000-0000-4000-8000-000000000003', reply), /one level deep/);
});

test('overview returns only public per-chart counts and names, never a signed-in thread', async t => {
  const {routes, pg} = await setup(t);
  const {id} = await (await post(routes, 'ada', {chart, body:'private discussion'})).json();
  await post(routes, 'bo', {chart, body:'hidden reply', parentId:id});
  const {id: keep} = await (await post(routes, 'bo', {chart:'latency-compression', body:'another chart'})).json();
  await pg.query("INSERT INTO atlas_comments.comments (id, chart, author_uid, author_name, body) VALUES (gen_random_uuid(), 'retired-chart', 'u', 'Retired', 'hidden')");
  const request = req('/overview', {member:'ada'});
  assert.equal(typeof routes.overview, 'function', 'catalog needs batched public comment availability');
  const response = await routes.overview(request);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await response.json(), {enabled:true, charts:{
    [chart]:{count:2, people:['Ada Reader','Bo Writer']},
    'latency-compression':{count:1, people:['Bo Writer']},
  }});
  assert.equal((await routes.remove(req(`/${id}`, {method:'DELETE', member:'ada'}), id)).status, 204);
  assert.deepEqual(await (await routes.overview(request)).json(), {enabled:true, charts:{'latency-compression':{count:1, people:['Bo Writer']}}});
  assert.deepEqual((await list(routes)).teaser, {count:0, people:[]});
  assert.equal((await routes.remove(req(`/${keep}`, {method:'DELETE', member:'bo'}), keep)).status, 204);
  assert.deepEqual(await (await routes.overview(request)).json(), {enabled:true, charts:{}});
  assert.equal((await routes.overview(req('/overview', {headers:{Origin:'https://different.example'}}))).status, 403);
  const off = createCommentRoutes({env:{}, signIn:{required:true, reader:() => ada}});
  assert.deepEqual(await (await off.overview(request)).json(), {enabled:false});
});
