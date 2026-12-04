import type { TextChange } from '@/lib/editing/changes';

export interface EditorActions {
  focusRange: (from: number, to?: number) => void;
  applyChanges: (changes: TextChange[]) => void;
}

export interface SectionActions {
  move: (headingFrom: number, direction: 'up' | 'down') => void;
  remove: (headingFrom: number) => void;
  add: (title: string) => void;
}
