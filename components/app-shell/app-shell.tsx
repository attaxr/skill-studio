'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { BookOpen, Settings, type LucideIcon } from 'lucide-react';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  isActive: (pathname: string) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'Skills',
    icon: BookOpen,
    isActive: (pathname) => pathname === '/' || pathname.startsWith('/skills'),
  },
  {
    href: '/settings',
    label: 'Settings',
    icon: Settings,
    isActive: (pathname) => pathname.startsWith('/settings'),
  },
];

const NAV_LINK_BASE =
  'flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring lg:h-9';

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <aside className="sticky top-0 z-10 border-b border-border bg-background lg:h-dvh lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0 lg:bg-muted/40">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:h-full lg:flex-col lg:items-stretch lg:gap-8 lg:px-4 lg:py-6">
          <Link
            href="/"
            className="rounded-sm px-1 text-sm font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-ring lg:px-3"
          >
            Skill Studio
          </Link>
          <nav aria-label="Primary" className="flex items-center gap-1 lg:flex-col lg:items-stretch">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.isActive(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`${NAV_LINK_BASE} ${
                    active
                      ? 'bg-muted text-foreground lg:border lg:border-border lg:bg-background lg:shadow-sm'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground lg:hover:bg-background'
                  }`}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
