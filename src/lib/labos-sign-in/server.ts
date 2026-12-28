// Server-only: node:crypto deliberately prevents this module entering a browser bundle.
import {createHmac, randomBytes, timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {atlasBasePath} from '../atlas-path';
import {atlasDiscussionOrigin, discussionRequestOnHost} from '../discussion-origin';
import {LABOS_SIGN_IN_MESSAGE, type LabosSessionState} from './contracts';

/**
 * "Sign in with LabOS" for readers (docs/labos-sign-in.md).
 *
 * start    → sets a short-lived state cookie and sends the window to LabOS, or with `provider=google|github` straight
 *            to Google or GitHub through the LabOS API (no LabOS page on the way).
 * email    → the reader types an email and a code in the Atlas card; Atlas's server checks them with LabOS.
 * callback → LabOS returns `state` and a one-time `code`. The code is redeemed server to server with the
 *            integration key; the reader's name and member id are kept. No LabOS token is issued to Atlas, and no email is stored.
 * session  → Atlas keeps its own signed, HttpOnly cookie. The page learns only {enabled, signedIn, name}.
 */
export type LabosReader = {memberUid: string; name: string};
type Options = {env?: Record<string, string | undefined>; fetch?: typeof fetch; now?: () => number};

const SESSION_SECONDS = 7 * 24 * 60 * 60;
const STATE_SECONDS = 10 * 60;
const headers = {'Cache-Control':'private, no-store', 'Referrer-Policy':'no-referrer', 'X-Robots-Tag':'noindex, nofollow', 'X-Content-Type-Options':'nosniff'};
const json = (value: unknown, status = 200, extra: Record<string, string> = {}) => Response.json(value, {status, headers:{...headers, ...extra}});
const memberSchema = z.object({memberUid:z.string().min(1).max(100), name:z.string().max(200)});
const sessionSchema = memberSchema.extend({exp:z.number().int()}).strict();
const STATE = /^[A-Za-z0-9_-]{43}$/;

/**
 * Only LabOS itself: https on os.pl.xyz or a host under it, with no path, query or credentials. A local test run
 * (Atlas itself on a loopback origin) may also use a LabOS API on loopback.
 */
function labosOrigin(value: string | undefined, loopback = false) {
  try {
    const url = new URL(value ?? '');
    const host = url.hostname === 'os.pl.xyz' || url.hostname.endsWith('.os.pl.xyz');
    const local = loopback && url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname);
    return (url.protocol === 'https:' && host || local) && url.origin === value ? url.origin : null;
  } catch { return null; }
}
const PROVIDERS = new Set(['google', 'github']);
const emailBody = z.object({email:z.string().trim().email().max(254)}).strict();
const verifyBody = z.object({token:z.string().min(1).max(2000), code:z.string().trim().regex(/^\d{4,10}$/), name:z.string().trim().min(1).max(100).optional(), agreed:z.literal(true).optional()}).strict();
const signUpBody = z.object({signUpToken:z.string().min(1).max(200), name:z.string().trim().min(1).max(100), agreed:z.literal(true)}).strict();
const signedInSchema = z.object({status:z.literal('signed_in'), member:memberSchema.passthrough()});
const signUpRequiredSchema = z.object({status:z.literal('sign_up_required'), signUpToken:z.string().min(1).max(200)});
function cookieValue(request: Request, name: string) {
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return null;
}
function same(left: string, right: string) {
  const a = Buffer.from(left), b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createLabosSignIn(options: Options = {}) {
  const env = options.env ?? process.env;
  const fetcher = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const config = atlasDiscussionOrigin(env);
  const {origin, staging} = config;
  const requested = config.valid && env.LABOS_SIGN_IN_ENABLED === 'true';
  const loopback = /^http:\/\/(127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);
  const signInOrigin = labosOrigin(env.LABOS_SIGN_IN_ORIGIN, loopback);
  const apiOrigin = labosOrigin(env.LABOS_API_ORIGIN, loopback);
  const key = (staging ? env.LABOS_STAGING_INTEGRATION_KEY : env.LABOS_INTEGRATION_KEY)?.trim() ?? '';
  const secret = (staging ? env.LABOS_STAGING_SESSION_SECRET : env.LABOS_SESSION_SECRET)?.trim() ?? '';
  /** Requested but incomplete fails closed: sign-in is offered and required, and cannot succeed. */
  const ready = requested && !!signInOrigin && !!apiOrigin && !!key && secret.length >= 32
    && (!staging || (atlasBasePath === '/neuro-atlas' && signInOrigin === 'https://directoryv2.dev.os.pl.xyz' && apiOrigin === 'https://dev-directory.os.pl.xyz'));
  const secure = origin.startsWith('https:');
  const sessionCookie = secure ? '__Secure-atlas-labos' : 'atlas-labos';
  const stateCookie = `${sessionCookie}-state`;
  const callbackUrl = `${origin}${atlasBasePath}/api/labos/callback`;
  const cookie = (name: string, value: string, path: string, maxAge: number) =>
    `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
  const setSession = (value: string, maxAge: number) => cookie(sessionCookie, value, atlasBasePath || '/', maxAge);
  const setState = (value: string, maxAge: number) => cookie(stateCookie, value, `${atlasBasePath}/api/labos`, maxAge);
  const returnCookie = `${sessionCookie}-return`;
  const setReturn = (value: string, maxAge: number) => cookie(returnCookie, value, `${atlasBasePath}/api/labos`, maxAge);
  const presentationCookie = `${sessionCookie}-presentation`;
  const setPresentation = (value: string, maxAge: number) => cookie(presentationCookie, value, `${atlasBasePath}/api/labos`, maxAge);
  const clearAttempt = () => [setState('', 0), setReturn('', 0), setPresentation('', 0)];
  const sign = (payload: string) => createHmac('sha256', secret).update(`atlas-labos-session-v1:${payload}`).digest('base64url');

  function reader(request: Request): LabosReader | null {
    if (!ready || !discussionRequestOnHost(request, config)) return null;
    const [payload, signature, extra] = (cookieValue(request, sessionCookie) ?? '').split('.');
    if (!payload || !signature || extra !== undefined || !same(signature, sign(payload))) return null;
    try {
      const {exp, ...member} = sessionSchema.parse(JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')));
      return exp * 1000 > now() ? member : null;
    } catch { return null; }
  }
  const sameOrigin = (request: Request, required: boolean) => {
    const value = request.headers.get('Origin');
    return discussionRequestOnHost(request, config) && (!required && value === null || value === origin)
      && !['cross-site', 'same-site'].includes(request.headers.get('Sec-Fetch-Site') ?? '');
  };
  /** An Atlas path to come back to: same origin only, no protocol-relative or backslash tricks. */
  const returnPath = (value: string | null) => {
    if (!value || value.length > 300 || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null;
    try { const url = new URL(value, origin); return url.origin === origin && url.pathname.startsWith(atlasBasePath || '/') ? url.pathname + url.search + url.hash : null; } catch { return null; }
  };
  function page(title: string, text: string, done: boolean, status: number, cookies: string[], back = `${atlasBasePath}/`) {
    const nonce = randomBytes(18).toString('base64');
    // In a pop-up: tell the page and close. A provider page may cut `window.opener`, so the page that opened the window
    // also answers over the channel. No answer (a tab, some in-app views): go back to Atlas.
    const name = JSON.stringify(LABOS_SIGN_IN_MESSAGE);
    const script = done ? `<script nonce="${nonce}">var o=null;try{o=window.opener}catch(e){}var t=setTimeout(function(){if(!o)location.replace(${JSON.stringify(origin + back)})},1000);try{var c=new BroadcastChannel(${name});c.onmessage=function(e){if(e.data==='close'){clearTimeout(t);window.close()}};c.postMessage('done')}catch(e){}if(o){try{o.postMessage({type:${name}},${JSON.stringify(origin)})}catch(e){}window.close()}</script>` : '';
    const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><p>${text}</p>${script}`;
    const response = new Response(html, {status, headers:{...headers, 'Content-Type':'text/html; charset=utf-8', 'Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`}});
    for (const value of cookies) response.headers.append('Set-Cookie', value);
    return response;
  }
  const failed = () => page('Sign-in did not finish', 'Sign-in did not finish. Close this window and try again from Neuro Atlas.', false, 400, clearAttempt());

  async function start(request: Request) {
    if (!sameOrigin(request, false)) return json({error:'forbidden'}, 403);
    if (!ready) return json({error:'unavailable'}, 503);
    const state = randomBytes(32).toString('base64url');
    const authorize = new URL('/sign-in/authorize', signInOrigin!);
    authorize.searchParams.set('redirect_uri', callbackUrl);
    authorize.searchParams.set('state', state);
    let target = authorize;
    const query = new URL(request.url).searchParams;
    const provider = query.get('provider') ?? '';
    if (PROVIDERS.has(provider)) {
      // Google or GitHub straight from the Atlas card: the LabOS API sends the window to the provider and back here.
      target = new URL(`/v1/partner-sign-in/${provider}/start`, apiOrigin!);
      target.search = authorize.search;
      // The reader chose to create an account, next to the Terms in the card, so LabOS may create an account for a new address.
      if (query.get('agreed') === '1') target.searchParams.set('agreed', '1');
    } else if (query.get('mode') === 'signup') {
      // LabOS's partner page offers account creation. Going there without #login
      // skips the automatic login dialog and preserves the normal authorization return.
      target = new URL('/sign-in', authorize.origin);
      target.searchParams.set('backlink', authorize.pathname + authorize.search);
    }
    const response = new Response(null, {status:302, headers:{...headers, Location:target.toString()}});
    response.headers.append('Set-Cookie', setState(state, STATE_SECONDS));
    const back = returnPath(query.get('return'));
    if (back) response.headers.append('Set-Cookie', setReturn(encodeURIComponent(back), STATE_SECONDS));
    // Remember the presentation alongside this attempt. A same-tab callback must not join the popup protocol.
    const inTab = PROVIDERS.has(provider) && query.get('presentation') === 'tab';
    response.headers.append('Set-Cookie', inTab ? setPresentation('tab', STATE_SECONDS) : setPresentation('', 0));
    return response;
  }
  async function callback(request: Request) {
    if (!discussionRequestOnHost(request, config)) return json({error:'forbidden'}, 403);
    if (!ready) return json({error:'unavailable'}, 503);
    const params = new URL(request.url).searchParams;
    const state = params.get('state') ?? '', code = params.get('code') ?? '';
    const expected = cookieValue(request, stateCookie) ?? '';
    if (params.get('error') === 'sign_up_required' && STATE.test(state) && same(state, expected)) {
      return page('Create your account first', 'There is no LabOS account for this email yet. Close this window, choose Create a free account in the comments card and try again.', false, 200, clearAttempt());
    }
    // The state cookie binds the code to the browser that started the sign-in. One attempt per state.
    if (!STATE.test(state) || !STATE.test(expected) || !same(state, expected) || !code || code.length > 512) return failed();
    try {
      const response = await fetcher(`${apiOrigin}/v1/integrations/sign-in/redeem`, {
        method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${key}`}, body:JSON.stringify({code}),
        cache:'no-store', redirect:'error', signal:AbortSignal.timeout(10000),
      });
      if (!response.ok) { void response.body?.cancel().catch(() => {}); return failed(); }
      const member = memberSchema.parse(await response.json());
      let back: string | null = null;
      try { back = returnPath(decodeURIComponent(cookieValue(request, returnCookie) ?? '')); } catch { /* keep the home page */ }
      const destination = back ?? `${atlasBasePath}/`;
      const cookies = [sessionFor({memberUid:member.memberUid, name:member.name}), ...clearAttempt()];
      if (cookieValue(request, presentationCookie) === 'tab') {
        const redirect = new Response(null, {status:303, headers:{...headers, Location:origin + destination}});
        for (const value of cookies) redirect.headers.append('Set-Cookie', value);
        return redirect;
      }
      return page('Signed in', 'You are signed in. You can close this window and return to Neuro Atlas.', true, 200, cookies, destination);
    } catch { return failed(); } // Never expose provider bodies/errors or transport exceptions.
  }
  const sessionFor = (member: LabosReader) => {
    const payload = Buffer.from(JSON.stringify({memberUid:member.memberUid, name:member.name, exp:Math.floor(now() / 1000) + SESSION_SECONDS})).toString('base64url');
    return setSession(`${payload}.${sign(payload)}`, SESSION_SECONDS);
  };
  /**
   * Email-code sign-in in the Atlas card. `send` emails a code; `verify` checks it and signs the reader in, or asks for
   * a name when the address has no LabOS account yet; `sign-up` creates that account. The LabOS answers stay on the
   * server: the page gets `{signedIn, name}` or what the next step needs.
   */
  async function email(request: Request, action: string) {
    if (request.method !== 'POST' || !sameOrigin(request, true)) return json({error:'forbidden'}, 403);
    if (!ready) return json({error:'unavailable'}, 503);
    const schema = action === 'send' ? emailBody : action === 'verify' ? verifyBody : action === 'sign-up' ? signUpBody : null;
    if (!schema) return json({error:'not_found'}, 404);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return json({error:'invalid_request'}, 400);
    const body = parsed.data as Record<string, unknown>;
    const payload = action === 'verify'
      ? {partner:'neuro-atlas', token:body.token, code:body.code, ...(body.name && body.agreed ? {signUp:{name:body.name, agreed:true}} : {})}
      : body;
    let response: Response;
    try {
      response = await fetcher(`${apiOrigin}/v1/integrations/sign-in/email/${action}`, {
        method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${key}`}, body:JSON.stringify(payload),
        cache:'no-store', redirect:'error', signal:AbortSignal.timeout(10000),
      });
    } catch { return json({error:'unavailable'}, 502); }
    const result = await response.json().catch(() => null) as Record<string, unknown> | null;
    if (!response.ok) {
      const known = ['invalid_code', 'too_many_attempts', 'sign_up_expired'];
      const error = typeof result?.error === 'string' && known.includes(result.error) ? result.error
        : response.status === 429 ? 'too_many_attempts' : response.status === 400 && action === 'verify' ? 'invalid_code' : 'failed';
      return json({error}, response.status === 429 ? 429 : 400);
    }
    if (action === 'send') {
      const token = z.object({token:z.string().min(1).max(2000)}).safeParse(result);
      return token.success ? json({token:token.data.token}) : json({error:'failed'}, 502);
    }
    const signedIn = signedInSchema.safeParse(result);
    if (signedIn.success) {
      const member = {memberUid:signedIn.data.member.memberUid, name:signedIn.data.member.name};
      return json({signedIn:true, name:member.name}, 200, {'Set-Cookie':sessionFor(member)});
    }
    const signUp = signUpRequiredSchema.safeParse(result);
    return signUp.success ? json({signUpRequired:true, signUpToken:signUp.data.signUpToken}) : json({error:'failed'}, 502);
  }
  async function session(request: Request) {
    if (!sameOrigin(request, false)) return json({error:'forbidden'}, 403);
    const member = reader(request);
    const state: LabosSessionState = {enabled:requested, signedIn:!!member, name:member ? member.name : null};
    return json(state);
  }
  async function signOut(request: Request) {
    if (!sameOrigin(request, true)) return json({error:'forbidden'}, 403);
    return new Response(null, {status:204, headers:{...headers, 'Set-Cookie':setSession('', 0)}});
  }
  return {required:requested, ready, reader, start, callback, email, session, signOut};
}
