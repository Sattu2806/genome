/**
 * Every scroll chapter in one place. The 3D scene and the HTML read the same
 * ids and part lists, so a label in the model and a row in the text always
 * light up together.
 */

export type ChapterId = "hero" | "genome" | "cell" | "virus" | "blood" | "heart" | "brain" | "cta";

export type Part = { name: string; tag: string; desc: string };
export type Stat = { value: number; decimals?: number; prefix?: string; suffix: string; label: string };

export type Chapter = {
  id: Exclude<ChapterId, "hero" | "cta">;
  index: string;
  eyebrow: string;
  scale: string;
  accent: string;
  align: "left" | "right";
  /** Section height in viewport heights; more parts need more runway. */
  length: number;
  title: string[];
  emphasis: string;
  body: string;
  parts: Part[];
  stats: Stat[];
};

export const chapters: Chapter[] = [
  {
    id: "genome",
    index: "01",
    eyebrow: "Genomics",
    scale: "2 nm",
    accent: "#5cf2d8",
    align: "left",
    length: 4.2,
    title: ["Read the code.", "Then"],
    emphasis: "rewrite it.",
    body: "Every diagnosis starts in a molecule two nanometres wide. Helixa sequences, interprets and designs edits at base-pair resolution.",
    parts: [
      { name: "Double helix", tag: "Structure", desc: "Two antiparallel strands, 2 nm wide, twisting once every 10.5 base pairs." },
      { name: "Base pairs", tag: "A·T  G·C", desc: "Four letters, 3.2 billion pairs. A always pairs with T, G with C." },
      { name: "Cas9 + guide RNA", tag: "Search", desc: "A programmable enzyme scans the genome for one 20-letter address." },
      { name: "Precision edit", tag: "Repair", desc: "The strand is cut and repaired with the corrected sequence." },
    ],
    stats: [
      { value: 3.2, decimals: 1, suffix: "B", label: "Base pairs per genome" },
      { value: 99.9, decimals: 1, suffix: "%", label: "Variant call accuracy" },
      { value: 6, suffix: "h", label: "Sample to report" },
    ],
  },
  {
    id: "cell",
    index: "02",
    eyebrow: "Cell biology",
    scale: "20 µm",
    accent: "#a295ff",
    align: "right",
    length: 4.6,
    title: ["The cell,"],
    emphasis: "opened up.",
    body: "Thirty-seven trillion of them build a human. We model their machinery live, so a therapy can be tested on a digital cell before a real one.",
    parts: [
      { name: "Plasma membrane", tag: "Barrier", desc: "A lipid bilayer under 10 nm thick that decides what gets in and out." },
      { name: "Nucleus", tag: "Control", desc: "Stores the genome and the nucleolus, where ribosomes are assembled." },
      { name: "Mitochondria", tag: "Energy", desc: "Convert nutrients into ATP, the chemical fuel of every process." },
      { name: "Endoplasmic reticulum", tag: "Synthesis", desc: "A folded membrane network that builds and folds proteins." },
      { name: "Golgi apparatus", tag: "Export", desc: "Tags, sorts and packages proteins for delivery." },
    ],
    stats: [
      { value: 37, suffix: "T", label: "Cells in the human body" },
      { value: 2.4, decimals: 1, suffix: "M", label: "Cell states modelled" },
      { value: 42, suffix: "×", label: "Faster in-silico screens" },
    ],
  },
  {
    id: "virus",
    index: "03",
    eyebrow: "Immunology",
    scale: "100 nm",
    accent: "#ff6b5e",
    align: "left",
    length: 4.2,
    title: ["Know the threat", "down to its"],
    emphasis: "last spike.",
    body: "We map viral surface proteins in hours, then design antibodies that bind exactly where the virus is vulnerable.",
    parts: [
      { name: "Lipid envelope", tag: "Shell", desc: "A roughly 100 nm particle wrapped in membrane stolen from its host." },
      { name: "Spike proteins", tag: "Entry key", desc: "Bind the ACE2 receptor to unlock entry into human cells." },
      { name: "Neutralizing antibodies", tag: "Defense", desc: "Y-shaped proteins that lock onto spikes and block binding." },
      { name: "Neutralization", tag: "Cleared", desc: "A coated virion can no longer infect and is cleared by immune cells." },
    ],
    stats: [
      { value: 72, suffix: "h", label: "Pathogen to antibody design" },
      { value: 1.8, decimals: 1, suffix: "B", label: "Binding poses simulated" },
      { value: 94, suffix: "%", label: "Epitope prediction hit rate" },
    ],
  },
  {
    id: "blood",
    index: "04",
    eyebrow: "Targeted delivery",
    scale: "7.5 µm",
    accent: "#ff3f63",
    align: "left",
    length: 4.2,
    title: ["Ride the", "bloodstream"],
    emphasis: "to the target.",
    body: "Our nanocarriers travel roughly 100,000 km of vessels and release their payload only where the disease is.",
    parts: [
      { name: "Red blood cells", tag: "Oxygen", desc: "About 25 trillion biconcave discs, each carrying 270 million hemoglobin molecules." },
      { name: "Endothelium", tag: "Lining", desc: "A single layer of cells regulating flow, clotting and inflammation." },
      { name: "White blood cells", tag: "Patrol", desc: "Immune cells that roll along the vessel wall hunting infection." },
      { name: "Nanocarriers", tag: "Helixa Deliver", desc: "Engineered particles that release drugs only at the diseased site." },
    ],
    stats: [
      { value: 100, suffix: "k km", label: "Of vessels in one adult" },
      { value: 18, suffix: "×", label: "Higher dose at the target" },
      { value: 71, suffix: "%", label: "Fewer off-target effects" },
    ],
  },
  {
    id: "heart",
    index: "05",
    eyebrow: "Cardiology",
    scale: "12 cm",
    accent: "#ff4d6d",
    align: "right",
    length: 4.8,
    title: ["A digital twin", "of every"],
    emphasis: "heartbeat.",
    body: "Built from a single CT scan, each patient's heart twin simulates flow, pressure and electrical timing, beat by beat.",
    parts: [
      { name: "Aorta", tag: "Outflow", desc: "The body's largest artery, carrying oxygen-rich blood from the left ventricle." },
      { name: "Pulmonary artery", tag: "To lungs", desc: "Carries oxygen-poor blood from the right ventricle to the lungs." },
      { name: "Coronary arteries", tag: "Supply", desc: "Wrap the surface to feed the heart muscle itself." },
      { name: "Four chambers", tag: "Cross-section", desc: "Two atria receive blood; two ventricles pump it out." },
      { name: "Left ventricle", tag: "Pressure", desc: "The thickest wall of the heart, pumping blood to the whole body." },
    ],
    stats: [
      { value: 100, suffix: "k", label: "Beats every day" },
      { value: 7.5, decimals: 1, suffix: "k L", label: "Blood pumped daily" },
      { value: 0.93, decimals: 2, prefix: "r=", suffix: "", label: "Twin vs catheter flow" },
    ],
  },
  {
    id: "brain",
    index: "06",
    eyebrow: "Neurology",
    scale: "15 cm",
    accent: "#6fb2ff",
    align: "left",
    length: 5.2,
    title: ["Map the mind,", "one region"],
    emphasis: "at a time.",
    body: "Helixa Neuro fuses MRI and EEG into a living map of the brain, localising seizures, strokes and tumours to the millimetre.",
    parts: [
      { name: "Frontal lobe", tag: "Executive", desc: "Planning, decisions, personality and voluntary movement." },
      { name: "Parietal lobe", tag: "Sensory", desc: "Integrates touch, temperature, pain and spatial awareness." },
      { name: "Temporal lobe", tag: "Memory", desc: "Hearing, language comprehension and forming new memories." },
      { name: "Occipital lobe", tag: "Vision", desc: "The primary visual cortex, turning signals into sight." },
      { name: "Cerebellum", tag: "Balance", desc: "Coordinates posture, balance and precise movement." },
      { name: "Brainstem", tag: "Autonomic", desc: "Controls breathing, heart rate and sleep cycles." },
    ],
    stats: [
      { value: 86, suffix: "B", label: "Neurons" },
      { value: 20, suffix: "%", label: "Of the body's energy" },
      { value: 1.2, decimals: 1, suffix: " mm", label: "Localisation accuracy" },
    ],
  },
];

export const chapterIds: ChapterId[] = ["hero", ...chapters.map((c) => c.id), "cta"];

export const heroScale = "2 nm";
