"use client";
import React, { useEffect, useMemo, useState, type ComponentProps } from 'react';
import { bundledPerformance, parsePerformanceView, performanceReleasedAt, type PerformanceView } from '@/lib/field-velocity/performance-view';
import { selectPace, selectPerformance } from '@/lib/field-velocity/performance';
import { PerformanceCurves } from '@/components/performance-curves';
import { PaceReadings } from '@/components/pace-readings';
import { atlasPath } from '@/lib/atlas-path';

const documentLoads = new WeakMap<Document, Promise<PerformanceView>>();

/** Load once per document, shared by every card; an older or invalid response leaves the committed snapshot in place. */
export function usePerformanceView() {
  const [view, setView] = useState(bundledPerformance);
  useEffect(() => {
    let active = true;
    let pending = documentLoads.get(document);
    if (!pending) {
      pending = (async () => {
        const response = await fetch(atlasPath('/api/performance/latest'), { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(35_000) });
        if (response.status !== 200 || response.redirected || !/^application\/json(;|$)/i.test(response.headers.get('content-type') ?? '')) throw new Error('Invalid performance response');
        const next = parsePerformanceView(await response.json());
        if (performanceReleasedAt(next) < performanceReleasedAt(bundledPerformance)) throw new Error('Stale performance response');
        return next;
      })();
      documentLoads.set(document, pending);
    }
    pending.then(next => { if (active) setView(next); }).catch(() => { /* Keep the committed snapshot. */ });
    return () => { active = false; };
  }, []);
  return view;
}

export function ProvidedPerformanceCurves(props: Omit<ComponentProps<typeof PerformanceCurves>, 'data' | 'provenance'>) {
  const { feed, provenance } = usePerformanceView();
  const data = useMemo(() => selectPerformance(feed), [feed]);
  return <PerformanceCurves {...props} data={data} provenance={{ ...provenance, providerCommit: provenance.providerCommit ?? '' }} />;
}

export function ProvidedPaceReadings(props: Omit<ComponentProps<typeof PaceReadings>, 'data'>) {
  const { feed } = usePerformanceView();
  const data = useMemo(() => selectPace(feed), [feed]);
  return <PaceReadings {...props} data={data} />;
}
