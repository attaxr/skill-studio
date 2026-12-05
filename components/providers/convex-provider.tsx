'use client';

import { ConvexProvider, ConvexReactClient } from 'convex/react';
import type { ReactNode } from 'react';

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;

export function ConvexClientProvider({ children }: { children: ReactNode }) {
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
