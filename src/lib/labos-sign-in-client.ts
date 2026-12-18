'use client';
import {atlasPath} from './atlas-path';
import {LABOS_SIGN_IN_MESSAGE, type LabosEntry, type LabosSessionState} from './labos-sign-in/contracts';

const off: LabosSessionState = {enabled:false, signedIn:false, name:null};

/**
 * Build-time switch, paired with the server's LABOS_SIGN_IN_ENABLED. Without it the page makes no sign-in request
 * at all. Anything but the exact session shape also reads as "sign-in is off", so the composer behaves as before.
 */
export async function labosSession(win: Window = window): Promise<LabosSessionState> {
  if (process.env.NEXT_PUBLIC_LABOS_SIGN_IN !== 'true') return off;
  try {
    const response = await win.fetch(atlasPath('/api/labos/session'), {headers:{Accept:'application/json'}, credentials:'same-origin', redirect:'error', cache:'no-store'});
    if (response.status !== 200) return off;
    const value = await response.json() as Partial<LabosSessionState> | null;
    if (!value || typeof value.enabled !== 'boolean' || typeof value.signedIn !== 'boolean' || !(value.name === null || typeof value.name === 'string') || Object.keys(value).length !== 3) return off;
    return {enabled:value.enabled, signedIn:value.signedIn, name:value.name};
  } catch { return off; }
}

/**
 * Opens LabOS sign-in in a small window, from a click. `done` runs when that window reports back, and again
 * whenever this page regains focus: a provider page may cut the link to the opener, and the caller re-reads
 * the session either way. Returns null when the browser blocked the window.
 */
export function openLabosSignIn(entry: LabosEntry, done: () => void, win: Window = window): (() => void) | null {
  const start = atlasPath('/api/labos/start');
  const popup = win.open(entry === 'signup' ? `${start}?mode=signup` : start, LABOS_SIGN_IN_MESSAGE, 'popup,width=480,height=720');
  if (!popup) return null;
  const message = (event: MessageEvent) => { if (event.origin === win.location.origin && event.data?.type === LABOS_SIGN_IN_MESSAGE) done(); };
  let channel: BroadcastChannel | null = null;
  try { const opened = new BroadcastChannel(LABOS_SIGN_IN_MESSAGE); opened.onmessage = () => done(); channel = opened; } catch { /* optional */ }
  win.addEventListener('message', message);
  win.addEventListener('focus', done);
  return () => { win.removeEventListener('message', message); win.removeEventListener('focus', done); channel?.close(); };
}

export type LabosProvider = 'google' | 'github';

/** Google or GitHub sign-in in one small window that shows only the provider's page; same reporting as above. */
export function openLabosProvider(provider: LabosProvider, done: () => void, agreed = false, win: Window = window): (() => void) | null {
  const popup = win.open(`${atlasPath('/api/labos/start')}?provider=${provider}${agreed ? '&agreed=1' : ''}&return=${encodeURIComponent(win.location.pathname + win.location.search + win.location.hash)}`, LABOS_SIGN_IN_MESSAGE, 'popup,width=500,height=640');
  if (!popup) return null;
  const message = (event: MessageEvent) => { if (event.origin === win.location.origin && event.data?.type === LABOS_SIGN_IN_MESSAGE) done(); };
  let channel: BroadcastChannel | null = null;
  try { const opened = new BroadcastChannel(LABOS_SIGN_IN_MESSAGE); opened.onmessage = () => done(); channel = opened; } catch { /* optional */ }
  win.addEventListener('message', message);
  win.addEventListener('focus', done);
  return () => { win.removeEventListener('message', message); win.removeEventListener('focus', done); channel?.close(); };
}

export type LabosEmailResult =
  | {ok: true; token?: string; signedIn?: boolean; name?: string; signUpRequired?: boolean; signUpToken?: string}
  | {ok: false; error: string};

/** Email-code sign-in in the card: `send`, `verify` and `sign-up` on Atlas's own server, which talks to LabOS. */
export async function labosEmail(action: 'send' | 'verify' | 'sign-up', body: Record<string, unknown>, win: Window = window): Promise<LabosEmailResult> {
  try {
    const response = await win.fetch(atlasPath(`/api/labos/email/${action}`), {
      method:'POST', headers:{'Content-Type':'application/json', Accept:'application/json'}, body:JSON.stringify(body),
      credentials:'same-origin', redirect:'error', cache:'no-store',
    });
    const value = await response.json().catch(() => null) as Record<string, unknown> | null;
    if (!response.ok) return {ok:false, error:typeof value?.error === 'string' ? value.error : 'failed'};
    return {ok:true, ...(value ?? {})};
  } catch { return {ok:false, error:'failed'}; }
}
