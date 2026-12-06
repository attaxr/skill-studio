import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/app-shell';
import { ConvexClientProvider } from '@/components/providers/convex-provider';
import './globals.css';

const geistSans = Geist({ subsets: ['latin'], variable: '--font-geist-sans' });
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' });

export const metadata: Metadata = {
  title: 'Skill Studio',
  description:
    'Write and check SKILL.md files for AI agents. Frontmatter, clarity, structure, grammar, and knowledge overlap are scored as you type.',
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = {
  themeColor: '#f3f5f8',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} bg-background`}>
      <body className="font-sans text-foreground antialiased">
        <ConvexClientProvider>
          <AppShell>{children}</AppShell>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
