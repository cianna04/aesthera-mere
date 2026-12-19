import type { ResultAlignment } from "./result-alignment";

const photo = (name: string) => `/images/results/photos/${name}.webp`;
const ultraBefore = photo("ultraformer-01-before");
const ultraAfter = photo("ultraformer-01-after");
const ultraFollowUp = photo("ultraformer-01-follow-up");
const ultraFrontBefore = photo("ultraformer-02-before");
const ultraFrontAfter = photo("ultraformer-02-after");
const ultraRightBefore = photo("ultraformer-right-before");
const ultraRightAfter = photo("ultraformer-right-after");
const ultraLeftBefore = photo("ultraformer-left-before");
const ultraLeftAfter = photo("ultraformer-left-after");
const foreheadBefore = photo("botox-forehead-before");
const foreheadAfter = photo("botox-forehead-after");
const frownBefore = photo("botox-frown-before");
const frownAfter = photo("botox-frown-after");
const peelBefore = photo("body-peel-before");
const peelAfter = photo("body-peel-after");
const noseBefore = photo("nose-thread-before");
const noseAfter = photo("nose-thread-after");
const juvelookBefore = photo("juvelook-before");
const juvelookAfter = photo("juvelook-after");

export const resultsSource = "https://www.canva.com/design/DAHbd0CCIT8/fpu1wCdH52TcnZ8J5yXveg/edit";

export type ResultPhoto = {
  before: string;
  after: string;
  view: string;
  layout?: "stacked";
  combined?: boolean;
  showOnHomepage?: boolean;
  homepageOrder?: number;
  homepageTitle?: string;
  homepageBefore?: string;
  homepageAfter?: string;
  alignment?: ResultAlignment;
};
export type TreatmentResult = {
  id: string;
  title: string;
  photos: ResultPhoto[];
  sourcePages: number[];
  labelEvidence: string;
  isPublished?: boolean;
};

// Individual photo files downloaded from the COPY, not page screenshots.
// Processing is limited to orientation, separating existing photo montages,
// resizing, and compression. Original source files are retained outside Git.
// Preserve source-provided privacy blurs; do not infer treatments from appearance.
export const treatmentResults: TreatmentResult[] = [
  {
    id: "ultraformer-01", title: "Ultraformer MPT", sourcePages: [48, 49, 53, 54, 55],
    labelEvidence: "Pages 48–49 and 53/55 explicitly say ‘of Ultraformer MPT’.",
    photos: [
      { before: ultraBefore, after: ultraAfter, view: "Front comparison" },
      { before: ultraBefore, after: ultraFollowUp, view: "Additional front comparison" },
    ],
  },
  {
    id: "ultraformer-02", title: "Ultraformer MPT", sourcePages: [74, 75, 78, 79],
    labelEvidence: "Pages 74 and 78 explicitly name Ultraformer MPT; 75/79 are the matching side views.",
    photos: [
      { before: ultraFrontBefore, after: ultraFrontAfter, view: "Front view" },
      { before: ultraRightBefore, after: ultraRightAfter, view: "Right angled view" },
      { before: ultraLeftBefore, after: ultraLeftAfter, view: "Left angled view" },
    ],
  },
  {
    id: "botox-forehead", title: "Botox", sourcePages: [92, 97],
    labelEvidence: "The Botox source sequence 91–98 includes these forehead comparisons. Original montage has AFTER above BEFORE, so its halves are assigned accordingly.",
    photos: [{ before: foreheadBefore, after: foreheadAfter, view: "Forehead", layout: "stacked" }],
  },
  {
    id: "botox-frown", title: "Botox", sourcePages: [93, 96],
    labelEvidence: "Pages 93 and 96 explicitly say ‘Botox can help with’ next to these photos.",
    photos: [{ before: frownBefore, after: frownAfter, view: "Frown lines", layout: "stacked" }],
  },
  {
    id: "body-peel", title: "Thera Korean Body Peel", sourcePages: [151, 156],
    labelEvidence: "Exact treatment name printed on pages 151 and 156. Do not assume it is interchangeable with a differently named treatment-menu item.",
    photos: [{ before: peelBefore, after: peelAfter, view: "Back skin" }],
  },
  {
    id: "nose-thread", title: "Nose Thread Lift", sourcePages: [232, 246, 251],
    labelEvidence: "Page 232 describes a ‘thread lift’ for the ‘nose bridge’ and ‘tip’; 246/251 reuse the same photo pair.",
    photos: [{ before: noseBefore, after: noseAfter, view: "Side profile" }],
  },
  {
    id: "juvelook", title: "Juvelook", sourcePages: [165],
    labelEvidence: "Page 165 explicitly says ‘Book your Juvelook consultation’ below this pair.",
    photos: [{ before: juvelookBefore, after: juvelookAfter, view: "Front view" }],
  },
];
