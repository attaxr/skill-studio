'use client';

import { useState } from 'react';
import { FileText, Plus, X } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { confirm } from '@ui-sdk/react/alert-dialog';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog';
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import { Textarea } from '@ui-sdk/react/textarea';
import { errorMessage } from '@/lib/hooks/use-skills';
import { checkFilePath, type SkillFile } from '@/lib/skills/files';

interface FilesPanelProps {
  files: SkillFile[] | undefined;
  onSave: (files: SkillFile[]) => Promise<unknown>;
  onRemove: (path: string) => Promise<unknown>;
}

type Editing = { mode: 'new' } | { mode: 'edit'; file: SkillFile } | null;

export function FilesPanel({ files, onSave, onRemove }: FilesPanelProps) {
  const [editing, setEditing] = useState<Editing>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(path: string) {
    const agreed = await confirm({
      title: `Delete ${path}?`,
      description: 'Agents will no longer get this file. Update any line in SKILL.md that points to it.',
      confirmLabel: 'Delete file',
    });
    if (!agreed) return;
    try {
      await onRemove(path);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Files under references/, scripts/ and assets/ ship beside SKILL.md. Agents read them only when SKILL.md says to.
        </p>
        <Button data-size="sm" className="shrink-0" onClick={() => setEditing({ mode: 'new' })}>
          <Plus aria-hidden="true" className="size-4" />
          Add file
        </Button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {files === undefined ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading files…
        </p>
      ) : files.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No bundled files yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-background">
          {files.map((file) => (
            <li key={file.path} className="flex items-center gap-2 px-3 py-2">
              <FileText aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate font-mono text-xs">{file.path}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{file.content.split('\n').length} lines</span>
              <Button data-size="sm" data-variant="ghost" onClick={() => setEditing({ mode: 'edit', file })}>
                Edit
              </Button>
              <Button data-size="sm" data-variant="ghost" aria-label={`Delete ${file.path}`} onClick={() => void remove(file.path)}>
                Delete
              </Button>
            </li>
          ))}
        </ul>
      )}

      <FileDialog
        key={editing?.mode === 'edit' ? editing.file.path : 'new'}
        editing={editing}
        taken={files?.map((file) => file.path) ?? []}
        onClose={() => setEditing(null)}
        onSave={onSave}
      />
    </div>
  );
}

interface FileDialogProps {
  editing: Editing;
  taken: string[];
  onClose: () => void;
  onSave: (files: SkillFile[]) => Promise<unknown>;
}

function FileDialog({ editing, taken, onClose, onSave }: FileDialogProps) {
  const existing = editing?.mode === 'edit' ? editing.file : null;
  const [path, setPath] = useState(existing?.path ?? 'references/');
  const [content, setContent] = useState(existing?.content ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function save() {
    const checked = checkFilePath(path);
    if (!checked.ok) return setError(checked.message);
    if (!existing && taken.includes(checked.path)) return setError(`${checked.path} already exists. Edit it instead.`);
    setIsSaving(true);
    try {
      await onSave([{ path: checked.path, content }]);
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={editing !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogBackdrop />
      <DialogContent className="w-[min(44rem,calc(100vw-2rem))]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <DialogTitle>{existing ? `Edit ${existing.path}` : 'Add a file'}</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              Add a line to SKILL.md that says when an agent should read this file.
            </DialogDescription>
          </div>
          <DialogClose data-variant="ghost" aria-label="Close" className="size-8 shrink-0 px-0">
            <X aria-hidden="true" className="size-4" />
          </DialogClose>
        </div>
        <form
          className="mt-5 flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          {!existing && (
            <Field name="path">
              <FieldLabel>Path</FieldLabel>
              <Input value={path} onValueChange={setPath} className="font-mono" required />
              <FieldDescription>Inside references/, scripts/ or assets/, like references/api-errors.md.</FieldDescription>
            </Field>
          )}
          <Field name="content">
            <FieldLabel>Content</FieldLabel>
            <Textarea value={content} onValueChange={setContent} rows={16} className="font-mono text-xs" />
          </Field>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <DialogClose data-variant="ghost">Cancel</DialogClose>
            <Button type="submit" data-variant="solid" disabled={isSaving}>
              {isSaving ? 'Saving…' : 'Save file'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
