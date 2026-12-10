// Server-only: node:crypto deliberately prevents this module entering a browser bundle.
import {createHmac, randomBytes, timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {atlasBasePath} from '../atlas-path';
import {atlasDiscussionOrigin, discussionRequestOnHost} from '../discussion-origin';
import {LABOS_SIGN_IN_MESSAGE, type LabosSessionState} from './contracts';

/**
 * "Sign in with LabOS" for readers (docs/labos-sign-in.md).
 *
 * start    → sets a short-lived state cookie and sends the window to LabOS.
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

/** Only LabOS itself: https on os.pl.xyz or a host under it, with no path, query or credentials. */
function labosOrigin(value: string | undefined) {
  try {
    const url = new URL(value ?? '');
    const host = url.hostname === 'os.pl.xyz' || url.hostname.endsWith('.os.pl.xyz');
    return url.protocol === 'https:' && host && url.origin === value ? url.origin : null;
  } catch { return null; }
}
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
  const signInOrigin = labosOrigin(env.LABOS_SIGN_IN_ORIGIN);
  const apiOrigin = labosOrigin(env.LABOS_API_ORIGIN);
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
  function page(title: string, text: string, done: boolean, status: number, cookies: string[]) {
    const nonce = randomBytes(18).toString('base64');
    const script = done ? `<script nonce="${nonce}">try{new BroadcastChannel(${JSON.stringify(LABOS_SIGN_IN_MESSAGE)}).postMessage('done')}catch(e){}try{if(window.opener)window.opener.postMessage({type:${JSON.stringify(LABOS_SIGN_IN_MESSAGE)}},${JSON.stringify(origin)})}catch(e){}window.close();</script>` : '';
    const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><p>${text}</p>${script}`;
    const response = new Response(html, {status, headers:{...headers, 'Content-Type':'text/html; charset=utf-8', 'Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`}});
    for (const value of cookies) response.headers.append('Set-Cookie', value);
    return response;
  }
  const failed = () => page('Sign-in did not finish', 'Sign-in did not finish. Close this window and try again from Neuro Atlas.', false, 400, [setState('', 0)]);

  async function start(request: Request) {
    if (!sameOrigin(request, false)) return json({error:'forbidden'}, 403);
    if (!ready) return json({error:'unavailable'}, 503);
    const state = randomBytes(32).toString('base64url');
    const target = new URL('/sign-in/authorize', signInOrigin!);
    target.searchParams.set('redirect_uri', callbackUrl);
    target.searchParams.set('state', state);
    return new Response(null, {status:302, headers:{...headers, Location:target.toString(), 'Set-Cookie':setState(state, STATE_SECONDS)}});
  }
  async function callback(request: Request) {
    if (!discussionRequestOnHost(request, config)) return json({error:'forbidden'}, 403);
    if (!ready) return json({error:'unavailable'}, 503);
    const params = new URL(request.url).searchParams;
    const state = params.get('state') ?? '', code = params.get('code') ?? '';
    const expected = cookieValue(request, stateCookie) ?? '';
    // The state cookie binds the code to the browser that started the sign-in. One attempt per state.
    if (!STATE.test(state) || !STATE.test(expected) || !same(state, expected) || !code || code.length > 512) return failed();
    try {
      const response = await fetcher(`${apiOrigin}/v1/integrations/sign-in/redeem`, {
        method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${key}`}, body:JSON.stringify({code}),
        cache:'no-store', redirect:'error', signal:AbortSignal.timeout(10000),
      });
      if (!response.ok) { void response.body?.cancel().catch(() => {}); return failed(); }
      const member = memberSchema.parse(await response.json());
      const payload = Buffer.from(JSON.stringify({memberUid:member.memberUid, name:member.name, exp:Math.floor(now() / 1000) + SESSION_SECONDS})).toString('base64url');
      return page('Signed in', 'You are signed in. You can close this window and return to Neuro Atlas.', true, 200, [setSession(`${payload}.${sign(payload)}`, SESSION_SECONDS), setState('', 0)]);
    } catch { return failed(); } // Never expose provider bodies/errors or transport exceptions.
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
  return {required:requested, ready, reader, start, callback, session, signOut};
}
