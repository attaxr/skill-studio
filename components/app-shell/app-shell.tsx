'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { BookOpen, Settings, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BrandMark } from './brand-mark';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  isActive: (pathname: string) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Skills', icon: BookOpen, isActive: (pathname) => pathname === '/' || pathname.startsWith('/skills') },
  { href: '/settings', label: 'Settings', icon: Settings, isActive: (pathname) => pathname.startsWith('/settings') },
];

/** A slim top bar, so the editor keeps the full width of the window. */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-6 border-b border-border bg-background/95 px-4 backdrop-blur md:px-6">
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight no-underline">
          <BrandMark className="size-[18px] shrink-0" />
          Skill Studio
        </Link>
        <nav aria-label="Primary" className="flex items-center gap-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon, isActive }) => {
            const active = isActive(pathname);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm no-underline transition-colors',
                  active ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {label}
              </Link>
            );
          })}
        </nav>
      </header>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
