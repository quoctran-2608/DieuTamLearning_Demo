export type LessonAvailability = 'pilot_package' | 'draft_source_only' | 'planned';

export interface CatalogLessonEntry {
  id: string;
  title: string;
  scope: string;
  module: string;
  order: number;
  availability: LessonAvailability;
  packagePath: string | null;
}

export interface CourseCatalog {
  schemaVersion: string;
  courseId: string;
  title: string;
  catalogVersion: string;
  lessons: CatalogLessonEntry[];
}

export type LegalStatus =
  | 'unchecked'
  | 'source_checked_not_expert_approved'
  | 'expert_approved'
  | 'needs_update';

export type LearningStatus = 'internal_pilot' | 'approved_internal' | 'retired';
export type PublicationStatus = 'blocked' | 'approved' | 'published';

export interface LessonStatus {
  legal: LegalStatus;
  learning: LearningStatus;
  publication: PublicationStatus;
}

export interface LessonSource {
  id: string;
  title: string;
  url: string;
  sha256: string;
  text: string;
}

export type ReferenceKind = 'verbatim' | 'paraphrase' | 'illustration' | 'pedagogy';

export interface LessonReference {
  id: string;
  locator: string;
  kind: ReferenceKind;
  sourceId: string;
}

export interface LessonSection {
  id: string;
  title: string;
  markdown: string;
  refs: string[];
}

export type DebtRowKind = 'tax' | 'other' | 'late' | 'fine';

export interface CaseRow {
  id: string;
  label: string;
  kind: DebtRowKind;
  amountVnd: number;
  paidVnd: number;
  inScope: boolean;
  overdue: boolean;
}

export type VariantKind = 'additional_payment' | 'valid_extension_not_due';

export interface CaseVariant {
  id: string;
  kind: VariantKind;
  rowId: string;
  valueVnd: number;
  expectedDebtVnd: number;
}

export interface LessonCase {
  id: string;
  mode: 'worked_example' | 'practice';
  title: string;
  sectionId: string;
  assumptions: string;
  rows: CaseRow[];
  expectedDebtVnd: number;
  variant: CaseVariant;
  refs: string[];
}

export interface QuizOption {
  id: string;
  text: string;
}

export interface SingleChoiceQuizItem {
  id: string;
  type: 'single_choice';
  prompt: string;
  options: QuizOption[];
  correctOptionId: string;
  explanation: string;
  refs: string[];
  critical: boolean;
}

export interface SelfCheckQuizItem {
  id: string;
  type: 'self_check';
  prompt: string;
  rubric: string[];
  explanation: string;
  refs: string[];
  critical: boolean;
}

export type QuizItem = SingleChoiceQuizItem | SelfCheckQuizItem;

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  refs: string[];
}

export interface DiagramStep {
  id: string;
  question: string;
  yes: string;
  no: string;
}

export interface LessonDiagram {
  title: string;
  kind: 'decision_sequence';
  steps: DiagramStep[];
  note: string;
  refs: string[];
}

export type VideoReviewStatus =
  | 'unreviewed'
  | 'visual_review_only'
  | 'approved_internal'
  | 'approved_public';

export type TranscriptStatus = 'missing' | 'available_unreviewed' | 'reviewed';

export interface LegacyDriveVideo {
  id: string;
  title: string;
  driveFileId: string;
  url: string;
  durationSeconds: number;
  bytes: number;
  sha256: string;
  status: VideoReviewStatus;
  transcriptStatus: TranscriptStatus;
  qaUrl: string;
  caption: string;
}

export interface YouTubeVideo {
  id: string;
  title: string;
  provider: 'youtube';
  videoId: string;
  url: string;
  status: VideoReviewStatus;
  transcriptStatus: TranscriptStatus;
  qaUrl: string;
  caption: string;
}

export type LessonVideo = LegacyDriveVideo | YouTubeVideo | null;

export interface LessonReviewConfig {
  intervalDays: number[];
  passScore: number;
  maxScore: number;
  requireExplanation: boolean;
  blockOnCriticalError: boolean;
  practiceMax: number;
  practicePass: number;
  practiceRubric: string[];
}

export interface LessonPackage {
  schemaVersion: '1.0.0' | '1.1.0';
  id: string;
  courseId: string;
  title: string;
  module: string;
  order: number;
  contentVersion: string;
  packageVersion: string;
  language: 'vi-VN';
  legalAsOf: string;
  status: LessonStatus;
  scope: string;
  relatedIds: string[];
  introMarkdown: string;
  sources: LessonSource[];
  references: LessonReference[];
  sections: LessonSection[];
  video: LessonVideo;
  diagram: LessonDiagram | null;
  cases: LessonCase[];
  quiz: QuizItem[];
  flashcards: FlashcardItem[];
  review: LessonReviewConfig;
}

export type LessonTabId =
  | 'bai-giang'
  | 'video'
  | 'so-do'
  | 'vi-du'
  | 'flashcard'
  | 'trac-nghiem'
  | 'thuc-hanh'
  | 'on-tap'
  | 'tra-cuu';

export interface ValidationIssue {
  path: string;
  code: string;
  message: string;
}

export interface ValidationResult<T> {
  valid: boolean;
  data: T | null;
  errors: ValidationIssue[];
  summary?: {
    sectionsCount: number;
    sourcesCount: number;
    referencesCount: number;
    diagramStepsCount: number;
    casesCount: number;
    quizCount: number;
    flashcardsCount: number;
    verifiedSourceHashes: number;
  };
}
