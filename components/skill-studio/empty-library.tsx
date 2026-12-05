'use client';

import { useState } from 'react';
import { errorMessage, useSkillMutations } from '@/lib/hooks/use-skills';
import { buttonPrimary } from './ui-classes';

interface EmptyLibraryProps {
  isLoading: boolean;
}

export function EmptyLibrary({ isLoading }: EmptyLibraryProps) {
  const { seedStarters } = useSkillMutations();
  const [isSeeding, setIsSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isLoading) {
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        Loading your skills…
      </p>
    );
  }

  async function handleAddStarters() {
    setIsSeeding(true);
    setError(null);
    try {
      await seedStarters();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setIsSeeding(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col items-start justify-center gap-3 p-6 md:p-10">
      <h1 className="text-xl font-semibold text-balance">No skills yet</h1>
      <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
        Create a skill from the sidebar, or add the starter skills to see how the analysis works.
      </p>
      <button type="button" onClick={handleAddStarters} disabled={isSeeding} className={buttonPrimary}>
        {isSeeding ? 'Adding…' : 'Add starter skills'}
      </button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
