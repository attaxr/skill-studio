'use client';

import { Button } from '@ui-sdk/react/button';

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-start justify-center gap-3 p-6 md:p-10">
      <h1 className="text-xl font-semibold text-balance">The skill library could not be loaded</h1>
      <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
        Check that the Convex backend is running, then try again. Your last saved changes are kept in the database.
      </p>
      <Button data-variant="solid" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
