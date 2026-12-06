'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { convexQuery } from '@convex-dev/react-query';
import { Check, Copy, Download, FolderDown } from 'lucide-react';
import { Button } from '@ui-sdk/react/button';
import { Checkbox, CheckboxIndicator } from '@ui-sdk/react/checkbox';
import { Radio, RadioGroup, RadioIndicator } from '@ui-sdk/react/radio';
import { toast } from '@ui-sdk/react/toast';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import {
  buildExportFiles,
  buildUpdatePrompt,
  canWriteToFolder,
  downloadZip,
  PROMPT_FILE_NAME,
  writeToFolder,
} from '@/lib/skills/export';
import { SKILL_FILE_NAME } from '@/lib/skills/model';

type Scope = 'all' | 'shown';

interface ExportPanelProps {
  totalCount: number;
  /** Ids of the skills the library filters show, or null when no filter is active. */
  shownIds: string[] | null;
}

function Option({ checked, onChange, label, hint }: { checked: boolean; onChange: (next: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5">
      <Checkbox checked={checked} onCheckedChange={(next) => onChange(next === true)} className="mt-0.5">
        <CheckboxIndicator>
          <Check aria-hidden="true" className="size-3.5" />
        </CheckboxIndicator>
      </Checkbox>
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-xs leading-relaxed text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}

export function ExportPanel({ totalCount, shownIds }: ExportPanelProps) {
  const [scope, setScope] = useState<Scope>(shownIds ? 'shown' : 'all');
  const [groupByCategory, setGroupByCategory] = useState(false);
  const [includePrompt, setIncludePrompt] = useState(true);
  const ids = scope === 'shown' && shownIds ? (shownIds as Id<'skills'>[]) : undefined;
  const { data: skills, error } = useQuery(convexQuery(api.skills.exportAll, { ids }));
  const supportsFolders = canWriteToFolder();

  const studioUrl = typeof window === 'undefined' ? undefined : window.location.origin;
  const files = skills ? buildExportFiles(skills, { groupByCategory, includePrompt, studioUrl }) : [];
  const count = skills?.length ?? 0;
  const ready = skills !== undefined && count > 0;

  async function saveToFolder() {
    try {
      if (await writeToFolder(files)) toast.success(`Wrote ${count} ${count === 1 ? 'skill' : 'skills'} to the folder.`);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Could not write to that folder.');
    }
  }

  async function saveZip() {
    await downloadZip(files, 'skills');
    toast.success(`Downloaded skills.zip with ${count} ${count === 1 ? 'skill' : 'skills'}.`);
  }

  async function copyPrompt() {
    if (!skills) return;
    await navigator.clipboard.writeText(buildUpdatePrompt(skills, { groupByCategory, studioUrl }));
    toast.success('Prompt copied. Paste it to your agent; it can use the export folder or fetch the skills from Skill Studio.');
  }

  return (
    <div className="flex flex-col gap-5">
      {shownIds && (
        <RadioGroup
          aria-label="Skills to export"
          value={scope}
          onValueChange={(next) => next && setScope(next as Scope)}
          className="flex flex-col gap-2"
        >
          <label className="flex items-center gap-2.5 text-sm">
            <Radio value="shown">
              <RadioIndicator />
            </Radio>
            The {shownIds.length} {shownIds.length === 1 ? 'skill' : 'skills'} the filters show
          </label>
          <label className="flex items-center gap-2.5 text-sm">
            <Radio value="all">
              <RadioIndicator />
            </Radio>
            All {totalCount} skills
          </label>
        </RadioGroup>
      )}

      <div className="flex flex-col gap-3">
        <Option
          checked={groupByCategory}
          onChange={setGroupByCategory}
          label="Group into category folders"
          hint={`Puts each skill under its category, like review/code-review/${SKILL_FILE_NAME}.`}
        />
        <Option
          checked={includePrompt}
          onChange={setIncludePrompt}
          label="Include update prompt for an agent"
          hint={`Adds ${PROMPT_FILE_NAME}. Give it to a coding agent to update the skills already installed in a project, without renaming any.`}
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          Could not load the skills. Try again.
        </p>
      )}

      <div className="flex flex-col gap-3 border-t border-border pt-4">
        <p role="status" className="text-sm text-muted-foreground">
          {skills === undefined
            ? 'Preparing files…'
            : count === 0
              ? 'There are no skills to export.'
              : `${files.length} ${files.length === 1 ? 'file' : 'files'} ready.`}
        </p>
        <div className="flex flex-wrap gap-2">
          {supportsFolders && (
            <Button data-variant="solid" disabled={!ready} onClick={saveToFolder}>
              <FolderDown aria-hidden="true" className="size-4" />
              Save to folder…
            </Button>
          )}
          <Button data-variant={supportsFolders ? undefined : 'solid'} disabled={!ready} onClick={saveZip}>
            <Download aria-hidden="true" className="size-4" />
            Download ZIP
          </Button>
          <Button data-variant="ghost" disabled={!ready} onClick={copyPrompt}>
            <Copy aria-hidden="true" className="size-4" />
            Copy prompt
          </Button>
        </div>
      </div>
    </div>
  );
}
