import type { Finding, Severity } from '@/lib/analysis';
import type { TextChange } from '@/lib/editing/changes';

export type EditorMode = 'edit' | 'preview';

export interface TextSelection {
  from: number;
  to: number;
  text: string;
}

export interface EditorHighlight {
  from: number;
  to: number;
  severity: Severity;
  finding: Finding;
}

export type ApplyStatus = 'applied' | 'stale' | 'empty';

export interface EditorActions {
  applyChanges(changes: TextChange[]): ApplyStatus;
  /** Where new text goes: the selection, the cursor, or the end when the cursor sits in the frontmatter. */
  insertionRange(): { from: number; to: number };
}

export interface SectionActions {
  move(headingFrom: number, direction: 'up' | 'down'): void;
  remove(headingFrom: number): void;
  add(title: string): void;
}

export type AiReviewState =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'done'; count: number }
  | { status: 'error'; message: string };
