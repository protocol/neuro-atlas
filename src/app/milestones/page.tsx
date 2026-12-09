import { atlasMetadata } from "@/lib/atlas-metadata";
import { PlateHero } from "@/components/plate-header";
import { MilestonesSection } from "@/components/sections/milestones-section";
import { MilestoneSourceContext } from "@/components/milestone-source-context";
import { getCuratedMilestones } from "@/lib/curated-data-server";

export const metadata = atlasMetadata("/milestones", "Milestones — Neuro Atlas");

export default async function MilestonesPage(props: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const source = (await props?.searchParams)?.source;
  const MILESTONES = await getCuratedMilestones();
  const years = new Set(MILESTONES.filter((row) => row.date).map((row) => row.date!.slice(0, 4))).size;
  const companies = new Set(MILESTONES.map((row) => row.company)).size;
  return (
    <>
      <PlateHero
        kicker="Field events"
        meta={[`${years} years`]}
        title="Milestones"
        description="Deals, partnerships, first-in-human trials, and regulatory milestones across neural interfaces and the broader neurotechnology field, shown year by year."
        stats={[
          { value: String(MILESTONES.length), label: "tracked events" },
          { value: String(companies), label: "companies" },
          { value: "3", label: "lanes · capital, clinical/regulatory, commercial" },
          { value: "2024–26", label: "visible timeline years" },
        ]}
      />
      <MilestoneSourceContext source={source} />
      <div className="mt-8">
        <MilestonesSection milestones={MILESTONES} />
      </div>
    </>
  );
}
