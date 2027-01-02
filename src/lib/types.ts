// Shared shapes for src/data/*.json. Editing a JSON file is the only step
// needed to update content; these types just document the expected shape.
// Any field may be null when the value isn't known yet — pages must hide
// null fields silently rather than render placeholder text.

export interface Profile {
  name: string;
  initials: string;
  photo: string | null;
  oneLiner: string;
  pronunciation: string | null;
  researchStatement: {
    paragraph: string;
    openQuestion: string;
  };
  links: {
    email: string | null;
    cvPdf: string | null;
    scholar: string | null;
    orcid: string | null;
    github: string | null;
    linkedin: string | null;
  };
  now: {
    now: string | null;
    openTo: string | null;
  };
}

export type PaperType = "journal" | "conference" | "chapter" | null;
export type PaperStatus = "published" | "under_review" | null;

export interface Reproducibility {
  dataset: string | null;
  splitStrategy: string | null;
  metrics: string | null;
  baseline: string | null;
  code: string | null;
  myRole: string | null;
}

export interface Paper {
  slug: string;
  title: string;
  authors: string[];
  myName: string;
  venue: string | null;
  year: number | null;
  type: PaperType;
  status: PaperStatus;
  selected: boolean;
  order: number | null;
  doi: string | null;
  paperUrl: string | null;
  codeUrl: string | null;
  finding: string | null;
  role: string | null;
  award: string | null;
  citation: string | null; // human-readable formatted citation, shown in the "Cite" block
  bibtex: string | null; // real BibTeX entry, copied by the BibTeX button
  abstract: string | null;
  figure: string | null;
  figureCaption: string | null; // shown under the figure, e.g. an "Adapted from ..." attribution
  reproducibility: Reproducibility | null;
  oneLiner: string; // one sentence for the home and /papers line lists, with **topic** and __result__ markup
}

export interface PapersPageItem {
  line: string; // one sentence, with **name** markup for the bold short name
  slug?: string; // the matching papers.json entry, which gives the link, year and first author
  href?: string; // replaces the link from papers.json, or gives one when there is no slug
  domain?: string; // key of its option in papers.sorts in site.json
  venue?: string; // short venue or book publisher, counted at the top of the page
  date?: string; // when it came out, for the newest first order
}

export interface PapersPageGroup {
  key: string;
  filter: string; // the pill
  label: string; // small label above the group when all work is shown
  headingTemplate: string; // side heading when only this group is shown
  allLine?: string; // replaces the lists when all work is shown
  lists: { label?: string; items: PapersPageItem[] }[];
}

export interface Project {
  slug: string;
  title: string;
  description: string;
  image: string | null;
  imageCaption: string | null; // shown under the image, e.g. an "Adapted from ..." attribution
  metrics: string[];
  tags: string[];
  domain: string;
  codeUrl: string | null;
  liveDemoUrl?: string | null; // a working live demo, shown only when set
  liveDemoLabel?: string | null; // link text when liveDemoUrl is set, e.g. "Sample cases" for a pre-computed demo; falls back to "Live demo"
  order: number;
  cover?: { base: string; mid: string; highlight: string } | null; // cover band shader colors; omitted or null uses the indigo/violet/amber default
  coverImage?: string | null; // static cover image path; overrides the shader when set
  coverVideo?: { mp4: string; webm: string; poster: string } | null; // cover video; overrides coverImage and the shader when set
}

export interface ProjectFilmStep {
  stage: string; // short stage name shown on the timeline and as the caption's bold label, e.g. "Train"
  yearIndex: number; // index into ProjectFilm.years, which year this step's claim is about
  text: string; // sentence shown when this step is active
  tag: string | null; // short status tag shown under the caption, or null for no tag
  note: string | null; // one extra short line shown only for this step, or null
}

export interface ProjectFilm {
  years: string[]; // timeline labels in order, e.g. ["2012-2013", "2014", "2015"]
  steps: ProjectFilmStep[];
  takeaway: string; // one constant bold sentence shown under the film, never swapped per step
  result: string; // one constant sentence shown under the controls, never swapped per step
}

export interface HybridFilmTicketSample {
  id: string;
  customer: string;
  text: string;
}

export interface HybridFilmExample {
  ticketId: string;
  orderId: string;
  text: string; // short truncated real clause, shown inline in the diagram
  excerpt: string; // full genuine ticket text, for the accessible description
  answer: string;
}

export interface HybridFilmCounts {
  total: number;
  flatRag: number;
  graphAlone: number;
  hybrid: number;
}

export interface HybridFilm {
  ticketSamples: HybridFilmTicketSample[]; // the two neutral, non-matching ticket rows, real values
  savea: HybridFilmExample; // the worked graph-plus-ticket example, real values
  counts: HybridFilmCounts;
}

export interface CompressionFilmConfig {
  hiddenDim: number;
  params: number;
  fileBytes: number;
  correct: number;
  total: number; // test-set size, same for baseline and compressed
}

export interface CompressionFilm {
  inputDim: number; // frozen embedding width feeding the classifier head
  reductionPct: number; // hidden-unit reduction, e.g. 75
  baseline: CompressionFilmConfig;
  compressed: CompressionFilmConfig;
  note: string; // small muted experimental-context line shown under the benchmark table
}

export interface ExperimentFilmScore {
  label: string; // e.g. "Logistic regression"
  score: number; // AUC-PR
}

export interface ExperimentFilmSplit {
  label: string; // e.g. "Training"
  stepRange: string; // e.g. "Time steps 1\u201334"
  steps: number; // step count, used to size the segment proportionally
}

export interface ExperimentFilm {
  baseline: ExperimentFilmScore; // logistic regression
  gat: ExperimentFilmScore;
  gnn: ExperimentFilmScore; // GraphSAGE, the strongest result
  splits: ExperimentFilmSplit[]; // training, validation, testing, in order
  conclusion: string; // typed character by character, first line of the final stage
  resultSuffix: string; // appended after "GraphSAGE achieved {computed ratio}\u00d7 ", typed character by character
}

export interface ProjectResultsTable {
  columns: string[];
  rows: string[][];
  caption: string;
}

export interface ProjectDetail {
  heading: string; // first-person sentence, with **phrase** markup for one bolded phrase
  intro: string;
  stack: string[];
  status: string | null;
  year: string | null;
  idea: string;
  walkthroughHeading: string | null;
  film: ProjectFilm | null; // the stepper-driven schematic film, or null for no figure
  hybridFilm: HybridFilm | null; // the structured-plus-semantic retrieval film, or null for no figure
  compressionFilm: CompressionFilm | null; // the structured-pruning film, or null for no figure
  experimentFilm: ExperimentFilm | null; // the model-selection and signal-ablation film, or null for no figure
  figureCaption: string | null;
  designedIn: string;
  howFarItGoes: string;
  whyHeading: string;
  why: string | null;
  resultsTable?: ProjectResultsTable | null; // the one table a project page may hold, or omitted for none
}

export interface Experience {
  slug: string;
  org: string;
  orgShort: string | null; // short form for the compact homepage status line
  title: string;
  shortTitle: string | null; // short form for the compact homepage status line
  team: string | null; // e.g. "Payment Integrity", shown in parens on the status line
  logo: string | null; // shown only on the career list and detail pages, never the home page
  location: string | null;
  startDate: string | null;
  endDate: string | null;
  current: boolean;
  bullets: string[];
  tags: string[];
  oneLiner: string; // one sentence for the career line lists, with __result__ markup for bold-grey metrics; a line that opens with the **organization** is shown without a separate name in front
  homeLine?: string | null; // replaces oneLiner on the home page when set
  cvOnly: boolean;
  order: number;
}

export interface CareerChart {
  title: string;
  note: string; // the line above the bars
  caption: string;
  max: number; // the end of the axis, which starts at zero
  bars: { label: string; value: number }[]; // the first one is the darkest
}

export interface CareerSection {
  heading: string;
  paragraphs: string[];
  topics?: { name: string; text: string }[]; // short named parts under the paragraphs
  figureCaption?: string | null; // shows the role's film as Figure 1 under this section
  chart?: CareerChart | null; // a bar chart under the film
  links?: { label: string; href: string }[]; // a path on this site, or a full address
}

export interface CareerFilm {
  title: string;
  description: string; // read out by screen readers in place of the drawing
  controlsHelp: string; // read out when the drawing takes keyboard focus
  labels: Record<string, { name: string | null; notes: string[]; impact: string | null }>; // shown beside the parts of the drawing that career-film.js names
  stages: { name: string; caption: string }[]; // in the order the film draws them
  answer: string; // closing line, shown once the whole model is in view
  answerName?: string; // the bold words before it, "Answer" when omitted
  scripts?: string[]; // the files that draw it, career-film.js when omitted
  tone?: "lavender" | "forest"; // the accent of its labels, teal when omitted
}

export interface CareerDetail {
  heading: string; // page title, with **bold** markup
  intro: string; // here and in the sections, **result** is black and __count__ dark grey
  role: string;
  where?: string; // replaces the longer location from experience.json, empty string hides it
  type?: string; // e.g. "Part time", shown after When
  factsOrder?: ("where" | "when" | "type")[]; // after Role, default is where, when, type
  coverId: string; // a coverLibrary.json id, e.g. "02"
  roomBelow?: boolean; // more space between the chips and the footer
  factsInRow?: boolean; // When joins Role and Where on one row, if there is room
  sections: CareerSection[];
  chips?: string[]; // tools and methods, after the last section
  film?: CareerFilm | null;
}

export interface CourseworkItem {
  code: string | null;
  title: string;
}

export interface CourseworkGroup {
  group: string | null; // null when there's a single ungrouped list
  items: CourseworkItem[];
}

export interface Education {
  institution: string;
  degree: string;
  location: string | null;
  startDate: string | null;
  endDate: string | null;
  gpa: string | null;
  wesGpa: string | null;
  coursework: CourseworkGroup[];
  order: number;
}

export interface NewsItem {
  date: string | null; // "YYYY-MM" or null if unconfirmed
  text: string;
}

export interface AwardItem {
  type: "award" | "copyright" | "design";
  title: string;
  venue: string | null;
  year: string | null;
  context: string | null;
  home: boolean;
}

export interface ServiceData {
  reviewer: string[];
  memberships: string[];
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface SkillGroup {
  group: string;
  items: string[];
}

export interface WritingItem {
  title: string;
  date: string | null;
  url: string;
  source: string;
}

export interface PaperFilm {
  title: string;
  description: string;
  test: { records: number; strokes: number; models: { name: string; wrong: number }[] };
  setup: { records: number; strokes: number; folds: number; found: [string, number][] }; // the data of the follow up, and the strokes each model found
  steps: { name: string; text: string }[];
  answer: string;
  caption: string;
}

export interface SignalFilm {
  title: string;
  description: string; // read out in place of the drawing
  steps: { name: string; text: string }[];
  answerName: string;
  answer: string;
  caption: string;
}

export interface MalwareFilm {
  title: string;
  controlsHelp: string; // read out with the 3D model's keys
  steps: { name: string; text: string; about: string }[]; // about is read out in place of the drawing
  answerName?: string;
  answer: string;
  caption: string;
}

export type SensorFilm = Omit<MalwareFilm, "controlsHelp">; // its camera is fixed, so it has no controls to explain

export type EdgeFilm = SensorFilm & { labels: Record<string, string> };

export interface AttentionFilm extends MalwareFilm {
  spoken: string; // the generated caption, word for word what the audio says
  audio: string;
}

export interface MalwareChart {
  title: string;
  legend: [string, string]; // before, after
  rows: { name: string; before: number; after: number; gain: number; strong?: boolean }[];
  mean: { before: number; after: number };
  axis: { min: number; max: number; step: number };
  caption: string;
}

export interface MergingChart {
  title: string;
  finding: string;
  caption: string;
  tableCaption: string;
}

export interface NoiseChart {
  title: string;
  levels: number[]; // signal to noise ratio in dB, from quiet to loud noise
  lines: { name: string; tone: "green" | "rose" | "sage"; values: number[] }[];
  gap: { from: string; to: string }; // the two methods compared at the last level
  caption: string;
}

export interface CaptionComparison {
  title: string;
  reference: string; // the human reference caption, shown whole
  model: string; // the model's generated caption, shown whole
  rows: { label: string; reference: string; model: string; match: string; outcome: "agree" | "differ" | "omit" }[];
  bleu: string; // dark grey line, the example's own per n-gram BLEU scores
  caption: string; // figcaption text after the "Fig. N" label
}

export interface PaperDetail {
  heading: string;
  intro: string;
  coverId: string; // a coverLibrary.json id, e.g. "11"
  facts: [string, string][];
  factsSpanFirst?: boolean; // the first fact spans two grid columns, splitting the rest into a 3-and-2 layout
  factsLastSpan?: boolean; // the last fact spans two grid columns and moves to the row's far side, instead of sitting beside the one before it
  factsVenueGrows?: boolean; // in the venue/publisher/date row, venue takes all the room the other two don't need, so a long venue never wraps
  factsTwoRows?: boolean; // facts are exactly [Venue, Date, My role, Publisher], laid out as two rows (Venue+Date, then My role+Publisher); Venue and Publisher take all the room Date and My role don't need, so neither wraps
  film?: PaperFilm;
  signalFilm?: SignalFilm;
  sensorFilm?: SensorFilm;
  edgeFilm?: EdgeFilm;
  malwareFilm?: MalwareFilm;
  clusterFilm?: MalwareFilm;
  attentionFilm?: AttentionFilm;
  speechFilm?: MalwareFilm;
  overlapChart?: { title: string; caption: string } | null; // Fig. 2 on the brain tumor page, its values come from boundaryExperiment.json
  brainFilm?: MalwareFilm;
  resumeFilm?: MalwareFilm;
  wristFilm?: MalwareFilm;
  bistFilm?: MalwareFilm;
  rfmFilm?: MalwareFilm;
  paymentsChart?: { title: string; finding: string; caption: string }; // Fig. 2 on the fintech page, its values come from pulse-lockdown.json
  congestionChart?: { title: string; finding: string; caption: string; tableCaption: string }; // Fig. 2 on the VLSI page, its values come from congestionExperiment.json
  mergingChart?: MergingChart; // Fig. 2 on the grid computing page, its values come from clusterLifetime.json
  malwareChart?: MalwareChart;
  noiseChart?: NoiseChart;
  wordingChart?: { title: string; caption: string };
  gestureChart?: { title: string; finding: string; caption: string }; // Fig. 2 on the smart wearables page, its values come from gestureExperiment.json
  captionComparison?: CaptionComparison;
  printedTitle?: string; // the title and authors as printed, when papers.json writes them another way
  authors?: string[]; // the names as printed there, with her own in ** marks when it differs from papers.json
  publisherLabel?: string; // the link to the published version, "View on IEEE" when left out
  sections: {
    heading: string;
    paragraphs: string[];
    stat?: { number: string; label: string; inline?: boolean; lead?: boolean }; // a big figure under the heading, left column on desktop; inline shows it between the first two paragraphs, lead above the first one
    stats?: { number: string; label: string; after: number }[]; // several figures in the right column, each shown right after paragraphs[after], styled like an inline stat
    table?: { label: string; caption: string; columns: string[]; rows: string[][] }; // a cell can end in a range in brackets
    film?: boolean; // shows the film after the paragraphs
    chart?: boolean; // shows the page's own chart after the paragraphs
    afterChart?: string | string[]; // more text under the chart, one paragraph each
    figure?: boolean; // shows the caption comparison figure after the paragraphs
  }[];
  authorsVersionLabel?: string; // the link to that file, "Paper" when left out
  authorsVersionUrl: string | null; // a file on this site, her own manuscript and not the publisher's copy
  recheckLabel?: string; // the link to the code, "Experiment code" when left out
  recheckUrl: string | null; // code of a later recheck
  certificateUrl?: string; // a certificate for the paper, a file on this site
  sourceCredit?: string; // a verified, approved credit for a figure or table source, shown in small text beneath Authors
}
