'use client';

import { buttonPrimary } from '@/components/skill-studio/ui-classes';

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-start justify-center gap-3 p-6 md:p-10">
      <h1 className="text-xl font-semibold text-balance">The skill library could not be loaded</h1>
      <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
        Check that the Convex backend is running, then try again. Your last saved changes are kept in the database.
      </p>
      <button type="button" onClick={reset} className={buttonPrimary}>
        Try again
      </button>
    </main>
  );
}
