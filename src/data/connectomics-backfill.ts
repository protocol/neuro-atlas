import type { DraftObservation, DraftPlot } from "@/lib/draft-chart-types";

export const CONNECTOMICS_CURATION_SOURCE = {
  title: "EM Datasets, shared by Forrest Collman",
  url: "https://docs.google.com/spreadsheets/d/1PukHvhxTqC72tau9HDnq1LKIl3F6V_FGr_y3G-jjZ-k/edit#gid=0",
} satisfies NonNullable<DraftPlot["curationSource"]>;

type ConnectomicsCheckpoint = {
  id: string;
  plotId: "largest-connectome-neurons" | "tissue-cm3";
  family: string;
  species: string;
  region: string;
  imagingMethod: string;
  scope: string;
  group: string;
  annotation: string;
  sheetRow: number | null;
  sourceVersion: string;
  sourceDate: string;
  sourceUrl: string;
  sourceTitle: string;
  quote: string;
  value: number;
  unit: "neurons" | "µm³";
  qualifier?: string;
};

/** Selected measurements from primary papers; sheet rows identify discovery provenance. */
export const CONNECTOMICS_BACKFILL: readonly ConnectomicsCheckpoint[] = [
  {
    id: "malecns-neurons-2025", // Keep the existing point identity after the publication update.
    plotId: "largest-connectome-neurons",
    family: "MaleCNS",
    species: "Drosophila melanogaster",
    region: "Adult male brain and nerve cord",
    imagingMethod: "Enhanced focused ion beam scanning electron microscopy (FIB-SEM)",
    scope: "Proofread and annotated neurons across the central nervous system, including sensory axons. MaleCNS v0.9 was first released in October 2025.",
    group: "Adult male fly CNS",
    annotation: "MaleCNS · adult male fly CNS",
    sheetRow: 115,
    sourceVersion: "Cell publication",
    sourceDate: "2026-09-03",
    sourceUrl: "https://doi.org/10.1016/j.cell.2026.08.015",
    sourceTitle: "Berg et al. · MaleCNS (Cell)",
    quote: "In total, we identified, proofread, and annotated 166,700 neurons (including sensory axons) across the entire volume",
    value: 166700,
    unit: "neurons",
  },
  {
    id: "eyewire-ii-neurons-2026",
    plotId: "largest-connectome-neurons",
    family: "Eyewire II",
    species: "Mus musculus",
    region: "Adult mouse retina",
    imagingMethod: "Electron microscopy (EM)",
    scope: "Partial retinal map. Lower bound from the sum of three cell classes after human proofreading: 8,000 bipolar + 13,000 amacrine + 4,000 retinal ganglion cells. Automated detection is complete for synaptic ribbons; conventional synapse detection is in progress.",
    group: "Partial mouse retina",
    annotation: "Eyewire II · partial mouse retina",
    sheetRow: 124,
    sourceVersion: "preprint v1",
    sourceDate: "2026-06-01",
    sourceUrl: "https://www.biorxiv.org/content/10.64898/2026.05.28.727403v1",
    sourceTitle: "Stroeh et al. · Eyewire II (bioRxiv v1)",
    quote: "Human proofreading of an automated reconstruction has so far yielded more than 8, 000 bipolar cells, 13, 000 amacrine cells, and 4, 000 retinal ganglion cells.",
    value: 25000,
    unit: "neurons",
    qualifier: ">",
  },
  {
    id: "white-1986-canonical-neurons",
    plotId: "largest-connectome-neurons",
    family: "White C. elegans",
    species: "Caenorhabditis elegans",
    region: "Canonical hermaphrodite nervous system",
    imagingMethod: "Serial-section electron microscopy with manual reconstruction",
    scope: "Canonical complement in a composite of overlapping specimen series; pharyngeal connectivity was reported previously.",
    group: "Canonical hermaphrodite worm",
    annotation: "White · canonical worm composite",
    sheetRow: 9,
    sourceVersion: "print publication",
    sourceDate: "1986-11-12",
    sourceUrl: "https://doi.org/10.1098/rstb.1986.0056",
    sourceTitle: "White et al. · The structure of the nervous system of C. elegans",
    quote: "The hermaphrodite nervous system has a total complement of 302 neurons, which are arranged in an essentially invariant structure.",
    value: 302,
    unit: "neurons",
  },
  {
    id: "helmstaedter-2013-retina-neurons",
    plotId: "largest-connectome-neurons",
    family: "Helmstaedter mouse retina",
    species: "Mus musculus",
    region: "Inner plexiform layer, partial mouse retina",
    imagingMethod: "Serial block-face electron microscopy with manual skeleton tracing and machine-learning segmentation",
    scope: "The neuronal cohort includes 840 classified neurons and 110 orphan reconstructions. The 173 glial cells are counted separately. Ganglion-cell dendrites and many amacrine dendrites are boundary-truncated.",
    group: "Partial mouse retina",
    annotation: "Helmstaedter · partial retina",
    sheetRow: 28,
    sourceVersion: "online publication",
    sourceDate: "2013-08-07",
    sourceUrl: "https://www.nature.com/articles/nature12346",
    sourceTitle: "Helmstaedter et al. · Connectomic reconstruction of the inner plexiform layer",
    quote: "Here we present for the mouse inner plexiform layer—the main computational neuropil region in the mammalian retina—the dense reconstruction of 950 neurons and their mutual contacts.",
    value: 950,
    unit: "neurons",
  },
  {
    id: "ryan-2016-ciona-cns-neurons",
    plotId: "largest-connectome-neurons",
    family: "Ryan Ciona larva",
    species: "Ciona intestinalis",
    region: "Larval central nervous system (CNS), otolith through caudal nerve cord",
    imagingMethod: "Serial-section transmission electron microscopy with manual tracing",
    scope: "Neurons with axons and presynaptic sites among 301 imaged CNS cells in one larva, two hours after hatching. The series omits rostral and caudal cells.",
    group: "Larval Ciona CNS",
    annotation: "Ryan · larval Ciona CNS",
    sheetRow: 39,
    sourceVersion: "online publication",
    sourceDate: "2016-12-06",
    sourceUrl: "https://elifesciences.org/articles/16962",
    sourceTitle: "Ryan et al. · The CNS connectome of a Ciona tadpole larva",
    quote: "Using serial-section EM we document the synaptic connectome of the larva’s 177 CNS neurons.",
    value: 177,
    unit: "neurons",
  },
  {
    id: "helmstaedter-2013-retina-volume",
    plotId: "tissue-cm3",
    family: "Helmstaedter mouse retina",
    species: "Mus musculus",
    region: "Inner retinal imaged stack",
    imagingMethod: "Serial block-face electron microscopy",
    scope: "Approximate physical imaged bounds: 132 × 114 × 80 µm = 1,203,840 µm³ (0.00120384 mm³). The dimensions describe unexpanded, processed EM tissue. The volume retains processed-tissue dimensions; living-tissue shrinkage correction is unspecified.",
    group: "Mouse",
    annotation: "Helmstaedter · retina imaged bounds",
    sheetRow: 28,
    sourceVersion: "online publication",
    sourceDate: "2013-08-07",
    sourceUrl: "https://www.nature.com/articles/nature12346",
    sourceTitle: "Helmstaedter et al. · Connectomic reconstruction of the inner plexiform layer",
    quote: "this corresponds to a physical size of about 132 µm × 114 µm for each slice and a total thickness of 80 µm.",
    value: 1203840,
    unit: "µm³",
    qualifier: "≈",
  },
];

export function connectomicsCheckpoints(plotId: string): DraftObservation[] {
  return CONNECTOMICS_BACKFILL.filter(record => record.plotId === plotId).map(record => ({
    id: record.id,
    x: Number(record.sourceDate.slice(0, 4)),
    y: record.unit === "µm³" ? record.value / 1e12 : record.value,
    label: record.family,
    group: record.group,
    annotation: record.annotation,
    exportAnnotation: `${record.annotation} · ${record.sourceDate.slice(0, 4)} ${record.sourceVersion} · ${record.qualifier ?? ""}${record.value.toLocaleString("en-US")} ${record.unit}`,
    ...(record.qualifier ? { qualifier: record.qualifier } : {}),
    dateLabel: `${record.sourceDate} · ${record.sourceVersion}`,
    sourceUrl: record.sourceUrl,
    sourceTitle: record.sourceTitle,
    quote: record.quote,
    note: `${record.region} (${record.species}). ${record.imagingMethod}. ${record.scope}${record.sheetRow === null ? "" : ` EM Datasets row ${record.sheetRow}.`}`,
  }));
}
