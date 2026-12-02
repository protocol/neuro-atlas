import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";

const root = path.resolve(import.meta.dirname, "..");
const additions = [
  "envoy-medical", "neuropace", "augmental", "epianeura", "subsense",
  "coherence-neuro", "hemispheric", "neurobionics", "eon-systems",
  "nanochap", "zhiran-medical", "bci-sonics", "active-technology",
];

test("new milestone company icons survive regeneration without changing event evidence", () => {
  const before = JSON.parse(fs.readFileSync(path.join(root, "src/data/milestones.json")));
  const run = spawnSync(process.execPath, ["scripts/generate-derived.mjs"], { cwd: root, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  const after = JSON.parse(fs.readFileSync(path.join(root, "src/data/milestones.json")));
  for (const slug of additions) {
    const events = after.filter(row => row.slug === slug);
    assert.ok(events.length > 0, `${slug} has existing milestone events`);
    for (const event of events) {
      assert.equal(event.logo, `/logos/${slug}.png`, `${slug} should show its official icon, not initials`);
      assert.deepEqual(
        fs.readFileSync(path.join(root, "public", event.logo)),
        fs.readFileSync(path.join(root, "data", event.logo)),
      );
    }
  }
  const withoutLogos = rows => rows.map(row => Object.fromEntries(Object.entries(row).filter(([key]) => key !== "logo")));
  assert.deepEqual(withoutLogos(after), withoutLogos(before));
});


test("new icons retain official provenance, square aspect ratios, and exact integrity", () => {
  const { logos } = JSON.parse(fs.readFileSync(path.join(root, "data/logos/milestone-additions-sources.json")));
  assert.deepEqual(logos.map(row => row.slug).sort(), [...additions].sort());
  for (const logo of logos) {
    assert.equal(logo.file, `${logo.slug}.png`);
    assert.equal(new URL(logo.official_url).protocol, "https:");
    assert.equal(new URL(logo.source_url).protocol, "https:");
    assert.doesNotMatch(logo.source_url, /neurofounders/i);
    const bytes = fs.readFileSync(path.join(root, "data/logos", logo.file));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), logo.sha256);
    assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(bytes.readUInt32BE(16), logo.width);
    assert.equal(bytes.readUInt32BE(20), logo.height);
    assert.equal(logo.width, logo.height, "Existing object-cover must not crop a non-square mark");
  }
});
