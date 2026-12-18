import NEURACLE_SOURCES from "../../data/market-memo-q1-2026/sources/neuracle-neo-20261210.json";
import CMS_SOURCES from "../../data/market-memo-q1-2026/sources/cms-icd10-20261203.json";

// Key by the exact original record citation; a shared publisher is not a match.
const sources: Readonly<Partial<Record<string, { url: string; label: string }>>> = { ...NEURACLE_SOURCES, ...CMS_SOURCES };

export function supportingRecordSource(primary: string | null) {
  return primary && Object.hasOwn(sources, primary) ? sources[primary] : undefined;
}
