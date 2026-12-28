import test from 'node:test';
import assert from 'node:assert/strict';
import {createLabosSignIn} from '../src/lib/labos-sign-in/server.ts';
import {labosSession, openLabosProvider} from '../src/lib/labos-sign-in-client.ts';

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

test('account creation opens the LabOS partner page without the automatic login dialog', async () => {
  const labos = redeemer();
  const signIn = createLabosSignIn({env, fetch:labos.fetch});
  const started = await signIn.start(get('start?mode=signup'));
  const target = new URL(started.headers.get('location'));
  assert.equal(started.status, 302);
  assert.equal(`${target.origin}${target.pathname}${target.hash}`, 'https://os.pl.xyz/sign-in');
  const backlink = new URL(target.searchParams.get('backlink'), target.origin);
  assert.equal(`${backlink.origin}${backlink.pathname}`, 'https://os.pl.xyz/sign-in/authorize');
  assert.equal(backlink.searchParams.get('redirect_uri'), `${origin}${base}/api/labos/callback`);
  const state = backlink.searchParams.get('state');
  assert.match(state, /^[A-Za-z0-9_-]{43}$/);
  const done = await signIn.callback(get(`callback?state=${state}&code=one-time-code`, {Cookie:pair(cookies(started)[0])}));
  assert.equal(done.status, 200);
  assert.equal(labos.calls.length, 1);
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

test('browser client asks nothing without the build switch, and treats anything but the exact session shape as sign-in off', async t => {
  const win = body => ({fetch:async () => body()});
  assert.deepEqual(await labosSession(win(() => { throw Error('must not request'); })), {enabled:false, signedIn:false, name:null});
  process.env.NEXT_PUBLIC_LABOS_SIGN_IN = 'true';
  t.after(() => { delete process.env.NEXT_PUBLIC_LABOS_SIGN_IN; });
  assert.deepEqual(await labosSession(win(() => Response.json({enabled:true, signedIn:true, name:'Ada'}))), {enabled:true, signedIn:true, name:'Ada'});
  for (const body of [() => Response.json({enabled:true, connected:true}), () => Response.json({saved:true}, {status:202}), () => Response.json({enabled:true, signedIn:true, name:'Ada', email:'x'}), () => new Response('nope', {status:500}), () => { throw Error('offline'); }])
    assert.deepEqual(await labosSession(win(body)), {enabled:false, signedIn:false, name:null});
});

const post = (path, body, headers = {}) => new Request(`${origin}${base}/api/labos/${path}`, {method:'POST', headers:{Origin:origin, 'Content-Type':'application/json', ...headers}, body:JSON.stringify(body)});

test('Google and GitHub go straight to the provider through the LabOS API, with the same callback and state', async () => {
  for (const provider of ['google', 'github']) {
    const signIn = createLabosSignIn({env});
    const started = await signIn.start(get(`start?provider=${provider}`));
    const target = new URL(started.headers.get('location'));
    assert.equal(started.status, 302);
    assert.equal(`${target.origin}${target.pathname}`, `https://directory.os.pl.xyz/v1/partner-sign-in/${provider}/start`);
    assert.equal(target.searchParams.get('redirect_uri'), `${origin}${base}/api/labos/callback`);
    assert.equal(target.searchParams.get('state'), pair(cookies(started)[0]).split('=')[1]);
  }
  const other = await createLabosSignIn({env}).start(get('start?provider=facebook'));
  assert.equal(new URL(other.headers.get('location')).pathname, '/sign-in/authorize');
});

test('email code: send, then a member signs in and gets the Atlas session, with no email kept', async () => {
  const calls = [];
  const replies = {send:{token:'otp-token'}, verify:{status:'signed_in', member}};
  const signIn = createLabosSignIn({env, fetch:async (url, options) => {
    calls.push({url, options});
    return Response.json(replies[url.split('/').pop()]);
  }});
  const sent = await signIn.email(post('email/send', {email:'ada@example.com'}), 'send');
  assert.deepEqual(await sent.json(), {token:'otp-token'});
  assert.equal(calls[0].url, 'https://directory.os.pl.xyz/v1/integrations/sign-in/email/send');
  assert.equal(calls[0].options.headers.Authorization, `Bearer ${env.LABOS_INTEGRATION_KEY}`);

  const verified = await signIn.email(post('email/verify', {token:'otp-token', code:'123456'}), 'verify');
  assert.deepEqual(await verified.json(), {signedIn:true, name:'Ada Reader'});
  assert.deepEqual(JSON.parse(calls[1].options.body), {partner:'neuro-atlas', token:'otp-token', code:'123456'});
  const session = pair(cookies(verified).find(value => value.includes('atlas-labos=')));
  assert.deepEqual(signIn.reader(get('session', {Cookie:session})), {memberUid:'member-1', name:'Ada Reader'});
  assert.ok(!Buffer.from(session.split('=')[1].split('.')[0], 'base64url').toString().includes('ada@example.com'));
});

test('email code: a new address is asked for a name, and sign-up then signs in', async () => {
  const replies = {verify:{status:'sign_up_required', signUpToken:'ticket', email:'new@example.com'}, 'sign-up':{status:'signed_in', member}};
  const bodies = [];
  const signIn = createLabosSignIn({env, fetch:async (url, options) => { bodies.push(JSON.parse(options.body)); return Response.json(replies[url.split('/').pop()]); }});
  const verified = await signIn.email(post('email/verify', {token:'t', code:'123456'}), 'verify');
  assert.deepEqual(await verified.json(), {signUpRequired:true, signUpToken:'ticket'});
  assert.equal(cookies(verified).length, 0);
  const created = await signIn.email(post('email/sign-up', {signUpToken:'ticket', name:'New Reader', agreed:true}), 'sign-up');
  assert.deepEqual(await created.json(), {signedIn:true, name:'Ada Reader'});
  assert.deepEqual(bodies[1], {signUpToken:'ticket', name:'New Reader', agreed:true});
});

test('email code: refuses other sites, bad input and passes on only known errors', async () => {
  let status = 400, error = {error:'invalid_code', detail:'provider internals'};
  const signIn = createLabosSignIn({env, fetch:async () => Response.json(error, {status})});
  assert.equal((await signIn.email(post('email/send', {email:'a@example.com'}, {Origin:'https://evil.example'}), 'send')).status, 403);
  assert.equal((await signIn.email(post('email/send', {email:'not an email'}), 'send')).status, 400);
  assert.equal((await signIn.email(post('email/sign-up', {signUpToken:'t', name:'A', agreed:false}), 'sign-up')).status, 400);
  assert.equal((await signIn.email(post('email/other', {}), 'other')).status, 404);
  const wrong = await signIn.email(post('email/verify', {token:'t', code:'000000'}), 'verify');
  assert.deepEqual([wrong.status, await wrong.json()], [400, {error:'invalid_code'}]);
  status = 429; error = {error:'too_many_attempts'};
  assert.equal((await signIn.email(post('email/verify', {token:'t', code:'000000'}), 'verify')).status, 429);
  status = 500; error = {message:'stack trace'};
  assert.deepEqual(await (await signIn.email(post('email/send', {email:'a@example.com'}), 'send')).json(), {error:'failed'});
});

test('a sign-in opened as a tab, not a pop-up, goes back to the Atlas page it came from', async () => {
  const signIn = createLabosSignIn({env, fetch:async () => Response.json(member)});
  const run = async back => {
    const started = await signIn.start(get(`start?provider=github&return=${encodeURIComponent(back)}`));
    const state = new URL(started.headers.get('location')).searchParams.get('state');
    const jar = cookies(started).map(pair).join('; ');
    return (await signIn.callback(get(`callback?state=${state}&code=c`, {Cookie:jar}))).text();
  };
  assert.match(await run(`${base}/field-velocity#citation-latency`), new RegExp(`location\\.replace\\("${origin}${base}/field-velocity#citation-latency"\\)`));
  for (const bad of ['//evil.example/x', 'https://evil.example/', '/\\\\evil.example']) {
    assert.match(await run(bad), new RegExp(`location\\.replace\\("${origin}${base}/"\\)`));
  }
});

test('a blocked sign-in window falls back to signing in in the same tab', () => {
  const assigned = [];
  const win = Object.assign(new EventTarget(), {location:Object.assign(new URL(`${origin}${base}/field-velocity#citation-latency`), {assign:url => assigned.push(url)}), screenX:0, screenY:0, outerWidth:1200, outerHeight:800, open:() => null});
  const stop = openLabosProvider('google', () => {}, true, win);
  assert.equal(typeof stop, 'function');
  assert.deepEqual(assigned, [`${base}/api/labos/start?provider=google&agreed=1&return=${encodeURIComponent(`${base}/field-velocity#citation-latency`)}&presentation=tab`]);
});

test('a successful same-tab callback returns to the chart without asking any window to close', async () => {
  const labos = redeemer();
  const signIn = createLabosSignIn({env, fetch:labos.fetch});
  const chart = `${base}/field-velocity/latency-compression?chartView=data#overview`;
  const started = await signIn.start(get(`start?provider=github&return=${encodeURIComponent(chart)}&presentation=tab`));
  const provider = new URL(started.headers.get('location'));
  assert.equal(provider.searchParams.has('presentation'), false);
  const state = provider.searchParams.get('state');
  const jar = cookies(started).filter(value => !value.includes('Max-Age=0')).map(pair).join('; ');
  const done = await signIn.callback(get(`callback?state=${state}&code=c`, {Cookie:jar}));
  assert.equal(done.status, 303);
  assert.equal(done.headers.get('location'), `${origin}${chart}`);
  assert.equal(await done.text(), '');
  const session = pair(cookies(done).find(value => value.startsWith('__Secure-atlas-labos=')));
  assert.deepEqual(signIn.reader(get('session', {Cookie:session})), {memberUid:'member-1', name:'Ada Reader'});
  assert.ok(cookies(done).some(value => value.startsWith('__Secure-atlas-labos-presentation=;') && value.includes('Max-Age=0')));
  assert.equal(labos.calls.length, 1);
});

test('the page that opened the sign-in window tells it to close, and centres it over itself', async () => {
  const opened = [];
  const win = Object.assign(new EventTarget(), {location:new URL(`${origin}${base}/field-velocity`), screenX:1000, screenY:100, outerWidth:1500, outerHeight:840, open:(url, name, features) => { opened.push(features); return {}; }});
  let reported = 0;
  const stop = openLabosProvider('github', () => { reported++; }, false, win);
  const popup = new BroadcastChannel('atlas-labos-sign-in');
  try {
    const answer = new Promise(resolve => { popup.onmessage = event => resolve(event.data); });
    popup.postMessage('done');
    assert.equal(await answer, 'close');
    assert.equal(reported, 1);
    assert.deepEqual(opened, ['popup,width=500,height=640,left=1500,top=200']);
  } finally { popup.close(); stop(); }
});

test('Google or GitHub passes the Terms consent on, and a new reader without it is asked to create an account', async () => {
  const signIn = createLabosSignIn({env});
  const agreed = new URL((await signIn.start(get('start?provider=google&agreed=1'))).headers.get('location'));
  assert.equal(agreed.searchParams.get('agreed'), '1');
  const plain = await signIn.start(get('start?provider=google'));
  assert.equal(new URL(plain.headers.get('location')).searchParams.get('agreed'), null);
  const state = new URL(plain.headers.get('location')).searchParams.get('state');
  const page = await signIn.callback(get(`callback?state=${state}&error=sign_up_required`, {Cookie:pair(cookies(plain)[0])}));
  assert.equal(page.status, 200);
  assert.match(await page.text(), /no LabOS account for this email/);
});
