import { unstable_cache } from 'next/cache';

export const REVISION_MEMORY_LIMIT = 32;
export const FAILURE_HOLD_MS = 60_000;

export function failFast<T>(load: () => Promise<T>, holdMs = FAILURE_HOLD_MS, now: () => number = Date.now) {
  let failure: { at: number; error: unknown } | undefined;
  return async () => {
    if (failure && now() - failure.at < holdMs) throw failure.error;
    try {
      const value = await load();
      failure = undefined;
      return value;
    } catch (error) {
      failure = { at: now(), error };
      throw error;
    }
  };
}

/** Accepted releases by revision in memory (newest 32) and Next's data cache (never revalidated); `get` never fetches. */
export function createRevisionStore<T extends { revision: string }>(name: string, memoryLimit = REVISION_MEMORY_LIMIT) {
  const memory = new Map<string, T>();
  const pending = new Map<string, T>();
  const durable = unstable_cache(async (revision: string) => {
    const release = pending.get(revision);
    if (!release) throw new Error('Not an accepted page release');
    return release;
  }, [name], { revalidate: false });
  const remember = (release: T) => {
    memory.delete(release.revision);
    memory.set(release.revision, release);
    if (memory.size > memoryLimit) memory.delete(memory.keys().next().value!);
  };
  return {
    async get(revision: string): Promise<T | undefined> {
      const held = memory.get(revision);
      if (held) return held;
      try {
        const stored = await durable(revision);
        remember(stored);
        return stored;
      } catch {
        return undefined;
      }
    },
    async put(release: T) {
      const known = memory.has(release.revision);
      remember(release);
      if (known) return;
      pending.set(release.revision, release);
      try {
        await durable(release.revision);
      } catch { /* Outside the Next runtime there is no data cache; the memory copy stays. */ } finally {
        pending.delete(release.revision);
      }
    },
  };
}

export type RevisionSources<T extends { revision: string }> = {
  held: (revision: string) => Promise<T | undefined>;
  latest: () => Promise<T>;
  branch: (revision: string) => Promise<T>;
  page: () => Promise<T | null>;
  keep: (release: T) => Promise<void>;
};

/** Held and cached latest first, then the branch, and the short-cached page lookup last, so a revision nobody holds costs no uncached page fetch. */
export async function resolveRevision<T extends { revision: string }>(revision: string, sources: RevisionSources<T>): Promise<T> {
  const held = await sources.held(revision);
  if (held) return held;
  const latest = await sources.latest();
  if (latest.revision === revision) return latest;
  try {
    return await sources.branch(revision);
  } catch {
    const page = await sources.page();
    if (page?.revision !== revision) throw new Error('Unknown revision');
    await sources.keep(page);
    return page;
  }
}
