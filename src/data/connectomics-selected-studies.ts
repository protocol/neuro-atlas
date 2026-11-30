import type { DraftObservation } from "@/lib/draft-chart-types";

/** Additive paper checkpoints; archived evidence and earlier releases stay intact. */
const observations: Record<string, DraftObservation[]> = {
  "largest-connectome-neurons": [{
    id: "banc-neurons-2026", x: 2026, y: 155916,
    label: "BANC · adult female fly brain and ventral nerve cord",
    group: "Adult female fly brain and cord",
    annotation: "BANC · combined proofread and roughly proofread neurons",
    exportAnnotation: "BANC · 2026 online publication · 155,916 proofread/roughly proofread neurons · female fly brain + cord; lamina and ocellar ganglion absent",
    dateLabel: "2026-06-08 · online publication",
    sourceUrl: "https://www.nature.com/articles/s41586-026-10735-w",
    sourceTitle: "Bates et al. (2026) · Distributed control circuits across a brain-and-cord connectome",
    quote: "Number of proofread and roughly proofread neurons (totalling 155,916)",
    note: "BANC adult female fruit fly brain and ventral nerve cord. The combined count comprises 150,841 backbone-proofread and 5,075 roughly proofread neurons. Lamina and ocellar ganglion are absent. Publication-year checkpoint; the first public reconstruction-release date is a separate quantity. Neuron proofreading status and synapse assignment completeness describe separate denominators.",
    exportNote: "155,916 combined proofread and roughly proofread neurons: 150,841 backbone-proofread + 5,075 roughly proofread. Adult female fly brain and ventral nerve cord, with lamina and ocellar ganglion absent. Publication basis; first public reconstruction-release date remains separate. Neuron proofreading and synapse assignment have separate denominators.",
  }],
  "largest-connectome-synapses": [{
    id: "banc-synapses-v2-2026", x: 2026, y: 218460852,
    label: "BANC · synapses_v2 detected links",
    group: "Adult female fly brain and cord",
    annotation: "BANC · v2 detected pre–post links",
    exportAnnotation: "BANC · 2026 online publication · v2 · 218,460,852 detected pre–post links · 18% both sides (74% pre, 23% post); female fly brain + cord, lamina and ocellar ganglion absent",
    dateLabel: "2026-06-08 · online publication",
    sourceUrl: "https://www.nature.com/articles/s41586-026-10735-w",
    sourceTitle: "Bates et al. (2026) · Distributed control circuits across a brain-and-cord connectome",
    quote: "This file lists 218,460,852 synaptic links (pre-post connections)",
    note: "BANC synapses_v2 counts detected pre–post links in an adult female fruit fly brain and ventral nerve cord. For 18% of links, identified neurons occur on both sides; attachment is 74% presynaptic and 23% postsynaptic. The paper also describes v3 with 259,409,001 links: a same-specimen alternate reconstruction version with overlapping tissue and links. Lamina and ocellar ganglion are absent. Publication basis; neuronal proofreading and link assignment have separate completeness criteria.",
    exportNote: "synapses_v2: 218,460,852 detected pre–post links; 18% have identified neurons on both sides (74% presynaptic, 23% postsynaptic attachment). v3 has 259,409,001 links from the same specimen as an alternate reconstruction version; the totals describe overlapping reconstructions. Adult female fly brain and cord; lamina and ocellar ganglion absent. Publication basis; proofreading and assignment have separate denominators.",
  }, {
    id: "nguyen-cerebellum-synapses-2022", x: 2022, y: 150000, qualifier: ">",
    label: "Nguyen · partial mouse cerebellum analyzed synapses",
    group: "Partial mouse cerebellum",
    annotation: "Nguyen · >150,000 analyzed cerebellar synapses",
    exportAnnotation: "Nguyen · 2022 online (2023 issue) · >150,000 analyzed synapses · partial adult mouse vermis, proximal lobule V. 116,571 + 34,932 = 151,503: component audit context",
    dateLabel: "2022-11-23 · online publication",
    sourceUrl: "https://www.nature.com/articles/s41586-022-05471-w",
    sourceTitle: "Nguyen et al. (2022 online; 2023 issue) · Structured cerebellar connectivity supports resilient pattern separation",
    quote: "analysed more than 150,000 synapses",
    note: "Published headline: more than 150,000 analyzed synapses in partial cerebellum from adult mouse vermis, proximal lobule V. The 116,571 mossy-fiber-bouton→granule-cell and 34,932 granule-cell→Purkinje-cell synapses sum to 151,503 as component audit context; the plotted value retains the paper's greater-than headline. Figure 1 mixes cells with cell bodies, mossy-fiber boutons and parallel-fiber objects, leaving its unique-neuron denominator unestablished. Online publication 2022-11-23; 2023-01-19 issue date.",
    exportNote: "Published >150,000 analyzed synapses in a proximal portion of lobule V, adult mouse vermis. Component counts: 116,571 mossy-fiber-bouton→granule-cell + 34,932 granule-cell→Purkinje-cell = 151,503 (audit context only). Figure 1 combines cells, boutons and parallel-fiber objects, rather than one unique-neuron denominator. Online November 23, 2022; issue January 19, 2023.",
  }],
  "paired-manual": [{
    id: "kuan-ppc-matched-cells-2024", x: 2024, y: 140,
    label: "Kuan · mouse PPC structure–function matches",
    group: "Mouse PPC",
    annotation: "Kuan · 140 functionally characterized reconstructed cells",
    exportAnnotation: "Kuan · 2024 online publication · 140 matched cells (124 + 16) · one mouse PPC; two-photon calcium + EM decision task; within-volume axons and dendrites. ≈0.1 mm³ and 233 synapses: separate context",
    dateLabel: "2024-02-21 · online publication",
    sourceUrl: "https://www.nature.com/articles/s41586-024-07088-7",
    sourceTitle: "Kuan et al. (2024) · Synaptic wiring motifs in posterior parietal cortex support decision-making",
    quote: "n = 124 (pyramidal) and n = 16 (non-pyramidal)",
    note: "140 functionally characterized reconstructed cells = 124 pyramidal + 16 non-pyramidal cells in one mouse posterior parietal cortex (PPC). Two-photon calcium imaging and EM identify the same cells during a virtual T-maze decision-making study, with within-volume axon and dendrite reconstruction. The ≈0.1 mm³ EM volume and 233 synapses between functionally characterized neurons are separate context, rather than matched-cell counts. Online publication 2024-02-21; 2024-03-14 issue date.",
    exportNote: "140 matched, functionally characterized reconstructed cells = 124 pyramidal + 16 non-pyramidal in one mouse PPC, co-registered between two-photon calcium imaging and EM during a virtual T-maze decision task. Axons and dendrites reconstructed within the volume. ≈0.1 mm³ EM volume and 233 synapses between functionally characterized neurons are separate quantities. Online publication February 21, 2024; issue March 14, 2024.",
  }],
  "tissue-cm3": [{
    id: "nguyen-cerebellum-volume-2022", x: 2022, y: 0.000028, qualifier: "≈",
    label: "Nguyen · partial mouse cerebellum volume",
    group: "Mouse",
    annotation: "Nguyen · partial cerebellum EM volume",
    exportAnnotation: "Nguyen · 2022 online (2023 issue) · ≈0.000028 cm³ (0.028 mm³; 28 million µm³) · partial adult mouse vermis, proximal lobule V",
    dateLabel: "2022-11-23 · online publication",
    sourceUrl: "https://www.nature.com/articles/s41586-022-05471-w",
    sourceTitle: "Nguyen et al. (2022 online; 2023 issue) · Structured cerebellar connectivity supports resilient pattern separation",
    quote: "a 37.2-trillion-voxel volume spanning approximately 28 million μm³",
    note: "Approximately 0.000028 cm³ = 0.028 mm³ = 28 million µm³ of partial cerebellum from adult mouse vermis, proximal lobule V. The 37.2-trillion-voxel image count is separate context. Volume is the paper's approximate EM extent. Online publication 2022-11-23; 2023-01-19 issue date.",
    exportNote: "Approximate EM volume: 28 million µm³ = 0.028 mm³ = 0.000028 cm³, a proximal portion of lobule V in adult mouse vermis. The image contains 37.2 trillion voxels, a separate quantity. Online publication November 23, 2022; issue January 19, 2023.",
  }],
};

export function selectedConnectomicsCheckpoints(plotId: string): DraftObservation[] {
  return observations[plotId] ?? [];
}
