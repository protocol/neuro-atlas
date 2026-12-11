type Env = Record<string, string | undefined>;

const liveOrigin = 'https://www.plneuro.xyz';
const stagingOrigin = 'https://neuro-atlas-git-feat-field-velocity-chart-comments-protocol.vercel.app';
const stagingBranch = 'feat/field-velocity-chart-comments';

/** One opt-in preview, with no trusted origin derived from request headers. */
export function atlasDiscussionOrigin(env: Env) {
  const staging = env.ATLAS_COMMENTS_STAGING === 'true';
  if (staging) {
    const valid = env.VERCEL === '1' && env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === stagingBranch;
    return { origin: stagingOrigin, staging, valid };
  }
  if (env.NODE_ENV === 'test' && env.FEEDBACK_PUBLIC_INTAKE_TEST_MODE === 'true' && !env.VERCEL && !env.VERCEL_ENV) {
    const local = env.FEEDBACK_PUBLIC_INTAKE_TEST_ORIGIN;
    try {
      const url = new URL(local ?? '');
      if (url.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(url.hostname) && url.origin === local) {
        return { origin: url.origin, staging, valid: true };
      }
    } catch { /* Keep the canonical origin. */ }
  }
  return { origin: liveOrigin, staging, valid: (!env.VERCEL && !env.VERCEL_ENV) || env.VERCEL_ENV === 'production' };
}

export function discussionRequestOnHost(request: Request, config: ReturnType<typeof atlasDiscussionOrigin>) {
  return !config.staging || new URL(request.url).origin === config.origin;
}
