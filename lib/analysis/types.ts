export type Severity = 'error' | 'warning' | 'suggestion';

export type AnalysisCategory =
  | 'clarity'
  | 'instructions'
  | 'redundancy'
  | 'structure'
  | 'grammar'
  | 'frontmatter'
  | 'overlap'
  | 'style';

export interface TextFix {
  from: number;
  to: number;
  original: string;
  insert: string;
  label: string;
}

export type Confidence = 'high' | 'medium' | 'low';

export type FindingKind = 'objective' | 'subjective';

export type FindingSource = 'rule' | 'ai';

export interface Finding {
  id: string;
  category: AnalysisCategory;
  rule: string;
  severity: Severity;
  title: string;
  explanation: string;
  suggestion: string;
  from?: number;
  to?: number;
  excerpt?: string;
  fix?: TextFix;
  /** One change per place, applied together, for findings that count something across the skill. */
  fixes?: TextFix[];
  kind?: FindingKind;
  confidence?: Confidence;
  source?: FindingSource;
}

export interface OutlineItem {
  level: number;
  title: string;
  from: number;
  lineEnd: number;
  bodyFrom: number;
  bodyTo: number;
  sectionTo: number;
}

export type SectionKind = 'general' | 'specialised' | 'mixed' | 'neutral';

export interface SectionProfile {
  title: string;
  level: number;
  from: number;
  kind: SectionKind;
  generalSentences: number;
  specialisedSignals: number;
}

export interface ScoreDeduction {
  label: string;
  count: number;
  points: number;
}

export interface DimensionScore {
  id: AnalysisCategory;
  label: string;
  score: number;
  deductions: ScoreDeduction[];
}

export interface DocumentStats {
  words: number;
  sentences: number;
  estimatedTokens: number;
  readingMinutes: number;
  readability: import('./computational-rules').Readability | null;
}

export interface FrontmatterStatus {
  present: boolean;
  valid: boolean;
  errorCount: number;
  warningCount: number;
}

export interface AnalysisReport {
  findings: Finding[];
  scores: DimensionScore[];
  overall: number;
  stats: DocumentStats;
  outline: OutlineItem[];
  sections: SectionProfile[];
  frontmatter: FrontmatterStatus;
}

export interface AiFinding {
  category: 'clarity' | 'instructions' | 'redundancy' | 'structure' | 'style';
  severity: Severity;
  kind: FindingKind;
  confidence: Confidence;
  title: string;
  explanation: string;
  suggestion: string;
  quote: string;
  replacement: string;
}
