import test from 'node:test';
import assert from 'node:assert/strict';
import {createLabosSignIn} from '../src/lib/labos-sign-in/server.ts';
import {createPublicFeedbackRoutes} from '../src/lib/feedback-public/server.ts';
import {labosSession} from '../src/lib/labos-sign-in-client.ts';

const origin = 'https://www.plneuro.xyz';
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const env = {LABOS_SIGN_IN_ENABLED:'true', LABOS_SIGN_IN_ORIGIN:'https://os.pl.xyz', LABOS_API_ORIGIN:'https://directory.os.pl.xyz', LABOS_INTEGRATION_KEY:'labos_ik_synthetic-test-only', LABOS_SESSION_SECRET:'synthetic-test-only-secret-0123456789abcdef'};
const member = {memberUid:'member-1', name:'Ada Reader', email:'ada@example.com', image:null, permissions:['neuro_atlas.comment']};
const get = (path, headers = {}) => new Request(`${origin}${base}/api/labos/${path}`, {headers});
const cookies = response => response.headers.getSetCookie();
const pair = value => value.split(';')[0];
const redeemer = (response = () => Response.json(member)) => { const calls = []; return {calls, fetch:async (url, options) => { calls.push({url, options}); return response(); }}; };

async function signedIn(options = {}) {
  const labos = redeemer();
  const signIn = createLabosSignIn({env, fetch:labos.fetch, ...options});
  const started = await signIn.start(get('start'));
  const state = new URL(started.headers.get('location')).searchParams.get('state');
  const done = await signIn.callback(get(`callback?state=${state}&code=one-time-code`, {Cookie:pair(cookies(started)[0])}));
  return {signIn, labos, started, state, done, session:pair(cookies(done).find(value => value.includes('atlas-labos=')))};
}

test('off by default: nothing is offered, nothing is required, no request leaves', async () => {
  const signIn = createLabosSignIn({env:{}, fetch:() => { throw Error('must not call LabOS'); }});
  assert.equal(signIn.required, false);
  assert.deepEqual(await (await signIn.session(get('session'))).json(), {enabled:false, signedIn:false, name:null});
  assert.equal((await signIn.start(get('start'))).status, 503);
  assert.equal((await signIn.callback(get('callback?state=x&code=y'))).status, 503);
});

test('requested but incomplete configuration fails closed', async () => {
  for (const patch of [{LABOS_INTEGRATION_KEY:''}, {LABOS_SESSION_SECRET:'short'}, {LABOS_SIGN_IN_ORIGIN:'https://os.pl.xyz.evil.example'}, {LABOS_API_ORIGIN:'http://directory.os.pl.xyz'}, {LABOS_SIGN_IN_ORIGIN:'https://os.pl.xyz/path'}]) {
    const signIn = createLabosSignIn({env:{...env, ...patch}});
    assert.equal(signIn.required, true);
    assert.equal((await signIn.start(get('start'))).status, 503);
    assert.equal(signIn.reader(get('session')), null);
  }
});

test('start sends the window to LabOS with the fixed callback and a state bound to an HttpOnly cookie', async () => {
  const {started, state} = await signedIn();
  const target = new URL(started.headers.get('location'));
  assert.equal(started.status, 302);
  assert.equal(`${target.origin}${target.pathname}`, 'https://os.pl.xyz/sign-in/authorize');
  assert.equal(target.searchParams.get('redirect_uri'), `${origin}${base}/api/labos/callback`);
  assert.match(state, /^[A-Za-z0-9_-]{43}$/);
  assert.match(cookies(started)[0], new RegExp(`^__Secure-atlas-labos-state=${state}; Path=${base}/api/labos; Max-Age=600; HttpOnly; SameSite=Lax; Secure$`));
});

test('callback redeems the code server to server and keeps only an Atlas session cookie', async () => {
  const {signIn, labos, done, session} = await signedIn();
  assert.equal(done.status, 200);
  assert.equal(labos.calls.length, 1);
  assert.equal(labos.calls[0].url, 'https://directory.os.pl.xyz/v1/integrations/sign-in/redeem');
  assert.equal(labos.calls[0].options.headers.Authorization, `Bearer ${env.LABOS_INTEGRATION_KEY}`);
  assert.deepEqual(JSON.parse(labos.calls[0].options.body), {code:'one-time-code'});
  const html = await done.text();
  assert.match(html, /atlas-labos-sign-in/); assert.match(html, /window\.close\(\)/);
  assert.doesNotMatch(html, /ada@example\.com|member-1|labos_ik_/, 'the callback page carries no member data or key');
  assert.match(done.headers.get('content-security-policy'), /default-src 'none'/);
  assert.match(cookies(done).find(value => value.startsWith('__Secure-atlas-labos=')), /HttpOnly; SameSite=Lax; Secure$/);
  assert.deepEqual(signIn.reader(get('session', {Cookie:session})), {memberUid:'member-1', name:'Ada Reader'});
  assert.doesNotMatch(Buffer.from(session.split('=')[1].split('.')[0], 'base64url').toString(), /ada@example\.com/, 'the session keeps no email');
  assert.deepEqual(await (await signIn.session(get('session', {Cookie:session}))).json(), {enabled:true, signedIn:true, name:'Ada Reader'});
});

test('callback refuses a missing, foreign or malformed state and a failed redeem', async () => {
  const labos = redeemer();
  const signIn = createLabosSignIn({env, fetch:labos.fetch});
  const started = await signIn.start(get('start'));
  const state = new URL(started.headers.get('location')).searchParams.get('state');
  const cookie = pair(cookies(started)[0]);
  const other = 'B'.repeat(43);
  for (const request of [get(`callback?state=${state}&code=c`), get(`callback?state=${other}&code=c`, {Cookie:cookie}), get(`callback?state=${state}`, {Cookie:cookie}), get(`callback?error=sign_in_failed&state=${state}`, {Cookie:cookie})]) {
    const response = await signIn.callback(request);
    assert.equal(response.status, 400);
    assert.equal(cookies(response).some(value => value.startsWith('__Secure-atlas-labos=')), false);
  }
  assert.equal(labos.calls.length, 0);
  for (const response of [() => Response.json({message:'used'}, {status:401}), () => Response.json({name:'no uid'}), () => { throw Error('down'); }]) {
    const failing = createLabosSignIn({env, fetch:redeemer(response).fetch});
    const result = await failing.callback(get(`callback?state=${state}&code=c`, {Cookie:cookie}));
    assert.equal(result.status, 400);
    assert.doesNotMatch(await result.text(), /used|down/);
  }
});

test('a tampered, foreign-secret or expired session is no session', async () => {
  let time = Date.parse('2026-12-09T00:00:00Z');
  const {signIn, session} = await signedIn({now:() => time});
  const [name, value] = session.split('=');
  const [payload, signature] = value.split('.');
  const forged = Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(payload, 'base64url')), name:'Eve'})).toString('base64url');
  assert.equal(signIn.reader(get('session', {Cookie:`${name}=${forged}.${signature}`})), null);
  assert.equal(signIn.reader(get('session', {Cookie:`${name}=${payload}`})), null);
  assert.equal(createLabosSignIn({env:{...env, LABOS_SESSION_SECRET:'another-synthetic-secret-0123456789abcdef'}}).reader(get('session', {Cookie:session})), null);
  time += 7 * 24 * 60 * 60 * 1000 + 1000;
  assert.equal(signIn.reader(get('session', {Cookie:session})), null);
});

test('sign-out needs the site origin and clears the session cookie', async () => {
  const signIn = createLabosSignIn({env});
  const post = headers => new Request(`${origin}${base}/api/labos/sign-out`, {method:'POST', headers});
  assert.equal((await signIn.signOut(post({}))).status, 403);
  assert.equal((await signIn.signOut(post({Origin:'https://evil.example'}))).status, 403);
  const response = await signIn.signOut(post({Origin:origin}));
  assert.equal(response.status, 204);
  assert.match(cookies(response)[0], /^__Secure-atlas-labos=; .*Max-Age=0/);
});

const feedbackEnv = {FEEDBACK_PUBLIC_INTAKE_ENABLED:'true', FEEDBACK_LINEAR_API_KEY:'synthetic-test-only-key'};
const input = {feedback:'Please improve this.', context:{route:'/field-velocity', viewport:{width:390, height:700}, theme:'system'}};
function linear() {
  const records = new Map();
  return {records, fetch:async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.query.includes('mutation')) { const item = body.variables.input; records.set(item.id, {id:item.id, title:item.title, description:item.description, team:{id:item.teamId}, project:{id:item.projectId}, state:{id:item.stateId}, priority:item.priority, assignee:null}); return Response.json({data:{issueCreate:{success:true, issue:{id:item.id}}}}); }
    return Response.json({data:{issues:{nodes:records.has(body.variables.id) ? [records.get(body.variables.id)] : []}}});
  }};
}
const send = (headers = {}) => new Request(`${origin}${base}/api/feedback/public`, {method:'POST', headers:{Origin:origin, 'Content-Type':'application/json', 'Idempotency-Key':'23808218-f48c-4ad5-af0a-7e4bca8a445a', ...headers}, body:JSON.stringify(input)});

test('feedback is unchanged while LabOS sign-in is off', async () => {
  const peer = linear();
  const response = await createPublicFeedbackRoutes({env:feedbackEnv, fetch:peer.fetch}).submit(send());
  assert.equal(response.status, 202);
  assert.match([...peer.records.values()][0].description, /^Visitor-submitted feedback, not verified identity/);
});

test('with LabOS sign-in on, feedback needs a session and records the signed-in author, never one from the body', async () => {
  const {signIn, session} = await signedIn();
  const peer = linear();
  const routes = createPublicFeedbackRoutes({env:feedbackEnv, fetch:peer.fetch, signIn});
  const refused = await routes.submit(send());
  assert.equal(refused.status, 401);
  assert.deepEqual(await refused.json(), {error:'sign_in_required'});
  assert.equal(peer.records.size, 0);
  const saved = await routes.submit(send({Cookie:session}));
  assert.equal(saved.status, 202);
  assert.deepEqual(await saved.json(), {saved:true});
  const description = [...peer.records.values()][0].description;
  assert.match(description, /^Feedback from a reader signed in with LabOS\./);
  assert.ok(description.includes('{"name":"Ada Reader","memberUid":"member-1"}'));
  assert.doesNotMatch(description, /ada@example\.com/, 'no email goes to Linear');
});

test('browser client asks nothing without the build switch, and treats anything but the exact session shape as sign-in off', async t => {
  const win = body => ({fetch:async () => body()});
  assert.deepEqual(await labosSession(win(() => { throw Error('must not request'); })), {enabled:false, signedIn:false, name:null});
  process.env.NEXT_PUBLIC_LABOS_SIGN_IN = 'true';
  t.after(() => { delete process.env.NEXT_PUBLIC_LABOS_SIGN_IN; });
  assert.deepEqual(await labosSession(win(() => Response.json({enabled:true, signedIn:true, name:'Ada'}))), {enabled:true, signedIn:true, name:'Ada'});
  for (const body of [() => Response.json({enabled:true, connected:true}), () => Response.json({saved:true}, {status:202}), () => Response.json({enabled:true, signedIn:true, name:'Ada', email:'x'}), () => new Response('nope', {status:500}), () => { throw Error('offline'); }])
    assert.deepEqual(await labosSession(win(body)), {enabled:false, signedIn:false, name:null});
});
