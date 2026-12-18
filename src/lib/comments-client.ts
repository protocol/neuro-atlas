'use client';
import { atlasPath } from './atlas-path';
import type { CommentOverview, CommentPin, CommentReaction, CommentThread } from './comments/contracts';

/** Build-time switch. Without it the page renders no comment UI and makes no comment request. */
export const commentsBuildEnabled = () => process.env.NEXT_PUBLIC_ATLAS_COMMENTS === 'true';

export class CommentsError extends Error { constructor(readonly status: number, message: string) { super(message); } }
const messages: Record<number, string> = {
  400: 'That comment could not be saved. Check it and try again.',
  401: 'Your LabOS session ended. Sign in again to keep commenting.',
  404: 'That comment is no longer there.',
  413: 'That comment is too long.',
  429: 'You are commenting quickly. Wait a moment and try again.',
};
async function call(path: string, init: RequestInit = {}) {
  let response: Response;
  try {
    response = await fetch(atlasPath(path), { credentials: 'same-origin', cache: 'no-store', redirect: 'error', ...init,
      headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers } });
  } catch { throw new CommentsError(0, 'Comments could not be reached. Check your connection and try again.'); }
  if (response.status === 429 && response.headers.has('Retry-After')) {
    const seconds = Number(response.headers.get('Retry-After'));
    throw new CommentsError(429, Number.isInteger(seconds) && seconds >= 1 && seconds <= 60
      ? `You can post up to five comments or replies per minute. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`
      : 'You can post up to five comments or replies per minute. Try again shortly.');
  }
  if (!response.ok) throw new CommentsError(response.status, messages[response.status] ?? 'Comments are unavailable right now. Try again shortly.');
  return response;
}

export async function loadThread(chart: string, signal?: AbortSignal): Promise<CommentThread | null> {
  if (!commentsBuildEnabled()) return { enabled: false };
  try { return await (await call(`/api/comments?chart=${encodeURIComponent(chart)}`, { signal })).json() as CommentThread; }
  catch { return null; } // A failed read is not a confirmed feature shutdown.
}
export async function loadCommentOverview(signal: AbortSignal): Promise<CommentOverview | null> {
  try { return await (await call('/api/comments/overview', { signal, credentials: 'omit' })).json() as CommentOverview; }
  catch (error) {
    if (error instanceof CommentsError && [401, 403, 404].includes(error.status)) return { enabled: false };
    return null; // Keep the last confirmed public teaser on a temporary refresh failure.
  }
}
export async function postComment(input: { chart: string; body: string; parentId?: string | null; pin?: CommentPin | null; view?: string | null }) {
  return (await call('/api/comments', { method: 'POST', body: JSON.stringify(input) })).json() as Promise<{ id: string }>;
}
export const editComment = (id: string, body: string) => call(`/api/comments/${id}`, { method: 'PATCH', body: JSON.stringify({ body }) });
export const deleteComment = (id: string) => call(`/api/comments/${id}`, { method: 'DELETE' });
export const reactToComment = (id: string, reaction: CommentReaction) => call(`/api/comments/${id}/reactions`, { method: 'POST', body: JSON.stringify({ reaction }) });
export const signOutOfLabos = () => call('/api/labos/sign-out', { method: 'POST' }).catch(() => undefined);
