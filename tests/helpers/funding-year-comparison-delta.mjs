import assert from 'node:assert/strict';
import { sha256 } from '../../scripts/qa/build-reviewed-delta.mjs';

// Historical source replay only. Both endpoints are the exact Funding page,
// so unrelated edits cannot pass by hiding inside this three-line projection.
const path = 'src/app/funding/page.tsx';
const current = 'f253f9d92350814360f03e08877fe50219b017471634ee7b1f0cd9eebdca03bf';
const parent = 'bf4fd394e7ac68c430a9b85f3b7d6e4941e087c3a7e1bedfc37ad1703dd89997';
const additions = [
  'import { FundingYearComparison } from "@/components/funding-year-comparison";\n',
  'import { buildFundingYearComparisons } from "@/lib/funding-year-comparison";\n',
  '      <FundingYearComparison comparisons={buildFundingYearComparisons(data, new Date().toISOString().slice(0, 10))} reviewedAsOf={data.summary.asOf} />\n',
];

export function rewindFundingYearComparison(text, file) {
  if (file !== path || sha256(text) !== current) return text;
  const restored = additions.reduce((value, line) => value.replace(line, ''), text);
  assert.equal(sha256(restored), parent, `${file}: exact pre-comparison bytes`);
  return restored;
}
