'use client';

import { ConvexProvider, ConvexReactClient } from 'convex/react';
import { useState, type ReactNode } from 'react';

function getAbsoluteConvexUrl(): string | null {
  const value = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!value) return null;
  try {
    new URL(value);
    return value;
  } catch {
    return null;
  }
}

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  const [convex] = useState(() => {
    const url = getAbsoluteConvexUrl();
    return url ? new ConvexReactClient(url) : null;
  });

  if (!convex) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-6">
        <div role="alert" className="flex max-w-prose flex-col gap-2 text-sm leading-relaxed">
          <p className="font-semibold">Convex is not connected.</p>
          <p>
            Start the local backend with {'pnpm exec convex dev'} so {'NEXT_PUBLIC_CONVEX_URL'} is set, then reload.
          </p>
        </div>
      </main>
    );
  }
  return <ConvexProvider client={convex}>{children}</ConvexProvider>;
}
