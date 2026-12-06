'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorState, StateEffect, StateField, type Range } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  drawSelection,
  highlightActiveLine,
  keymap,
  lineNumbers,
  type DecorationSet,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import type { EditorHighlight, TextSelection } from './types';

const markdownHighlight = HighlightStyle.define([
  { tag: [tags.heading1, tags.heading2, tags.heading3, tags.heading4, tags.heading5, tags.heading6], fontWeight: '600' },
  { tag: tags.strong, fontWeight: '600' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: [tags.link, tags.url], color: 'var(--primary)' },
  { tag: tags.monospace, color: 'var(--foreground)', backgroundColor: 'var(--muted)' },
  { tag: tags.quote, color: 'var(--muted-foreground)', fontStyle: 'italic' },
  { tag: [tags.processingInstruction, tags.contentSeparator, tags.list], color: 'var(--muted-foreground)' },
]);

const setHighlights = StateEffect.define<readonly EditorHighlight[]>();

const highlightField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    let next = decorations.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (!effect.is(setHighlights)) continue;
      const length = transaction.state.doc.length;
      const ranges: Range<Decoration>[] = [];
      for (const { from, to, severity, title } of effect.value) {
        const end = Math.min(to, length);
        if (from < 0 || from >= end) continue;
        ranges.push(
          Decoration.mark({
            class: severity === 'error' ? 'cm-finding cm-finding-error' : 'cm-finding',
            attributes: { title },
          }).range(from, end),
        );
      }
      next = Decoration.set(ranges, true);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

function selectionOf(state: EditorState): TextSelection | null {
  const range = state.selection.main;
  if (range.empty) return null;
  return { from: range.from, to: range.to, text: state.sliceDoc(range.from, range.to) };
}

interface SkillEditorProps {
  initialValue: string;
  label: string;
  isVisible: boolean;
  highlights: readonly EditorHighlight[];
  onChange: (value: string) => void;
  onSelectionChange: (selection: TextSelection | null) => void;
  viewRef: RefObject<EditorView | null>;
}

export function SkillEditor({
  initialValue,
  label,
  isVisible,
  highlights,
  onChange,
  onSelectionChange,
  viewRef,
}: SkillEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onChangeRef = useRef(onChange);
  const onSelectionChangeRef = useRef(onSelectionChange);

  useEffect(() => {
    onChangeRef.current = onChange;
    onSelectionChangeRef.current = onSelectionChange;
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: initialValue,
        extensions: [
          history(),
          lineNumbers(),
          drawSelection(),
          highlightActiveLine(),
          EditorView.lineWrapping,
          markdown(),
          syntaxHighlighting(markdownHighlight),
          highlightField,
          keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
          EditorView.contentAttributes.of({ 'aria-label': label, autocorrect: 'off', autocapitalize: 'off' }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) onChangeRef.current(update.state.doc.toString());
            if (update.docChanged || update.selectionSet) onSelectionChangeRef.current(selectionOf(update.state));
          }),
        ],
      }),
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [initialValue, label, viewRef]);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: setHighlights.of(highlights) });
  }, [highlights, viewRef]);

  useEffect(() => {
    if (isVisible) viewRef.current?.requestMeasure();
  }, [isVisible, viewRef]);

  return <div ref={hostRef} hidden={!isVisible} className="skill-editor" />;
}
