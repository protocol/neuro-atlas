type ResearchUpdate = {
  date: string;
  title: string;
  summary: string;
  sources: readonly { label: string; url: string }[];
};

/** Reader-facing descriptions and research updates, separate from the archived signals. */
export const INFLECTION_COPY: Record<string, { signal: string; forecastScope?: string; research?: readonly ResearchUpdate[] }> = {
  "The BCI app store": {
    signal: "A regulator clears a standardized commercial BCI software/API layer with medical guardrails, and the first third-party app launches and is adopted.",
    forecastScope: "External proxy forecasts cover Neuralink implant counts and valuation.",
  },
  "Neural distillation": {
    signal: "A major lab matches frontier reasoning by training on human neural data at a fraction of the parameters/energy, or venture funding surges into consumer EEG to collect cognitive data for AI.",
    forecastScope: "External proxy forecast: brain emulation as a route to human-level AI.",
    research: [
      {
        date: "2026-12-09",
        title: "Universal Brain Model",
        summary: "Meta FAIR and collaborators trained a shared encoder for EEG, MEG, iEEG, fMRI, and fNIRS on about 113,100 hours from 526 existing public studies. UBM Large ranked first overall on each of the five modalities in the expanded 74-task NeuralBench under the authors’ fine-tuning protocol. The public weights are for smaller models trained on a subset; Large was unreleased at announcement.",
        sources: [
          { label: "Meta FAIR overview", url: "https://aidemos.atmeta.com/universal-brain/blog/" },
          { label: "Training data", url: "https://raw.githubusercontent.com/facebookresearch/universal-brain/8bb91c7dfe6336eb3839436aee4568d4b9bad0ed/paper/universal_brain_model.pdf#page=43" },
          { label: "Benchmark results", url: "https://raw.githubusercontent.com/facebookresearch/universal-brain/8bb91c7dfe6336eb3839436aee4568d4b9bad0ed/paper/universal_brain_model.pdf#page=5" },
          { label: "Public checkpoints", url: "https://huggingface.co/facebook/universal-brain-base" },
        ],
      },
      {
        date: "2026-12-10",
        title: "Brain Perception Decoder",
        summary: "Meta FAIR’s decoder built on UBM and often recovered the gist of a scene’s picture, audio, and dialogue from roughly 30-second blocks of fMRI recorded while participants watched shows and films. The technical report awaits peer review; clinical or live validation is outside the study’s scope.",
        sources: [
          { label: "Study overview", url: "https://github.com/facebookresearch/brain-perception-decoder" },
          { label: "Announcement", url: "https://x.com/JeanRemiKing/status/2130973845553090665" },
        ],
      },
    ],
  },
  "The neuromorphic energy pivot": {
    signal: "A brain-inspired model matches state-of-the-art performance at ≥1,000× the energy efficiency, and frontier labs begin acquiring neuromorphic startups.",
  },
  "Memory retrieval in simulation": {
    signal: "A simulation of a reconstructed mouse connectome reproduces a specific behavior learned by that mouse before its connectome was harvested.",
    forecastScope: "External proxy forecast: timing of human whole-brain emulation.",
  },
};
