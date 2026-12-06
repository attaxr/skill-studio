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
  hoverTooltip,
  keymap,
  lineNumbers,
  type DecorationSet,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import type { Finding } from '@/lib/analysis';
import { canSuggest, SEVERITY } from './findings-list';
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
      for (const { from, to, severity, finding } of effect.value) {
        const end = Math.min(to, length);
        if (from < 0 || from >= end) continue;
        ranges.push(
          Decoration.mark({
            class: severity === 'error' ? 'cm-finding cm-finding-error' : 'cm-finding',
            finding,
          }).range(from, end),
        );
      }
      next = Decoration.set(ranges, true);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

export interface FindingActions {
  onApply: (finding: Finding) => void;
  onSuggest: (finding: Finding) => void;
  onRewrite: (finding: Finding) => void;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function actionButton(label: string, onClick: (button: HTMLButtonElement) => void, variant = 'solid'): HTMLButtonElement {
  const button = element('button', '', label);
  button.type = 'button';
  Object.assign(button.dataset, { slot: 'button', variant, size: 'sm' });
  button.addEventListener('click', () => onClick(button));
  return button;
}

function findingCard(finding: Finding, actions: FindingActions): HTMLElement {
  const card = element('div', 'flex max-w-80 flex-col gap-1.5 p-3 font-sans text-sm');
  card.append(
    element('p', `text-xs font-medium ${SEVERITY[finding.severity].tone}`, SEVERITY[finding.severity].label),
    element('p', 'font-medium text-foreground', finding.title),
    element('p', 'text-muted-foreground', finding.suggestion),
  );
  const fix = finding.fix;
  if (fix && fix.insert !== fix.original) {
    const preview = element('p', 'rounded-md bg-muted/60 px-2 py-1 font-mono text-xs break-words');
    if (fix.original.trim()) preview.append(element('del', 'bg-destructive/10 text-destructive', fix.original.trim()), ' → ');
    preview.append(element('ins', 'bg-success/10 text-success no-underline', fix.insert.trim() || '(removed)'));
    card.append(preview);
  }
  const buttons = element('div', 'mt-1 flex flex-wrap gap-1.5');
  if (fix) {
    buttons.append(actionButton(fix.label, () => actions.onApply(finding)));
  } else if (canSuggest(finding)) {
    buttons.append(
      actionButton('Suggest a fix', (button) => {
        button.disabled = true;
        button.textContent = 'Suggesting…';
        actions.onSuggest(finding);
      }),
    );
  }
  if (canSuggest({ ...finding, fix: undefined })) {
    buttons.append(actionButton('Rewrite with a prompt', () => actions.onRewrite(finding), 'outline'));
  }
  if (buttons.childElementCount > 0) card.append(buttons);
  return card;
}

function findingTooltip(actionsRef: RefObject<FindingActions>) {
  return hoverTooltip((view, pos) => {
    let hit: { from: number; to: number; finding: Finding } | null = null;
    view.state.field(highlightField).between(pos, pos, (from, to, decoration) => {
      if (!hit || to - from < hit.to - hit.from) hit = { from, to, finding: decoration.spec.finding as Finding };
    });
    if (!hit) return null;
    const { from, to, finding } = hit;
    return { pos: from, end: to, above: true, create: () => ({ dom: findingCard(finding, actionsRef.current) }) };
  }, { hideOnChange: true });
}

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
  findingActions: FindingActions;
  onChange: (value: string) => void;
  onSelectionChange: (selection: TextSelection | null) => void;
  viewRef: RefObject<EditorView | null>;
}

export function SkillEditor({
  initialValue,
  label,
  isVisible,
  highlights,
  findingActions,
  onChange,
  onSelectionChange,
  viewRef,
}: SkillEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onChangeRef = useRef(onChange);
  const onSelectionChangeRef = useRef(onSelectionChange);
  const findingActionsRef = useRef(findingActions);

  useEffect(() => {
    onChangeRef.current = onChange;
    onSelectionChangeRef.current = onSelectionChange;
    findingActionsRef.current = findingActions;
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
          findingTooltip(findingActionsRef),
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
