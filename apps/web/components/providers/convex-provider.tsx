'use client';

import { ConvexQueryClient } from '@convex-dev/react-query';
import { QueryClient, QueryClientProvider, skipToken } from '@tanstack/react-query';
import { ConvexProvider, ConvexReactClient } from 'convex/react';
import { OverlayHost } from '@ui-sdk/react/overlays';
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

function createClients() {
  const url = getAbsoluteConvexUrl();
  if (!url) return null;
  const isServer = typeof window === 'undefined';
  // Convex's default logger draws a random id, which prerendering rejects. The server render only reads
  // the initialData the page passes in, so it gets no logger and no live connection.
  const convex = new ConvexReactClient(url, isServer ? { logger: false } : undefined);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Convex pushes updates, so cached results never go stale; keep subscriptions warm across navigations.
        staleTime: Infinity,
        gcTime: 5 * 60_000,
        // Data loads in the browser, where Convex streams it; the server render never fetches.
        enabled: !isServer,
        // The browser client swaps in Convex's queryFn below; skipToken tells TanStack the server one never fetches.
        queryFn: isServer ? skipToken : undefined,
      },
    },
  });
  if (!isServer) {
    const convexQueryClient = new ConvexQueryClient(convex);
    queryClient.setDefaultOptions({
      queries: {
        ...queryClient.getDefaultOptions().queries,
        queryKeyHashFn: convexQueryClient.hashFn(),
        queryFn: convexQueryClient.queryFn(),
      },
    });
    convexQueryClient.connect(queryClient);
  }
  return { convex, queryClient };
}

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  const [clients] = useState(createClients);

  if (!clients) {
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
  return (
    <ConvexProvider client={clients.convex}>
      <QueryClientProvider client={clients.queryClient}>
        {children}
        <OverlayHost />
      </QueryClientProvider>
    </ConvexProvider>
  );
}
