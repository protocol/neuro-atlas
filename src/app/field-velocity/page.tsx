import { atlasMetadata } from "@/lib/atlas-metadata";
import { PlateHero } from "@/components/plate-header";
import { VelocityTabs } from "@/components/sections/velocity-tabs";
import { ProvidedPaceReadings, ProvidedPerformanceCurves } from "@/components/performance-provider";
import { GoogleTrends } from "@/components/google-trends";

export const metadata = atlasMetadata("/field-velocity", "Field velocity — Neuro Atlas");

export default function FieldVelocityPage() {
  return (
    <>
      <PlateHero kicker="Pace" meta={["PL R&D metrics"]} title="Field velocity" description="Measurements and inflection points across neurotechnology." stats={[]} />
        <div className="mt-8">
          <VelocityTabs engagementPreview={<GoogleTrends flat selection={["neurotech"]} />} references={{
            recording: <ProvidedPerformanceCurves flat selection={["simultaneously-recorded-neurons"]} />,
          }} performance={<ProvidedPaceReadings flat />} />
        </div>
    </>
  );
}
