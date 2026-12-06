'use client';

import type { ComponentProps, ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipShortcut, TooltipTrigger } from '@ui-sdk/react/tooltip';

interface IconButtonProps extends Omit<ComponentProps<typeof TooltipTrigger>, 'children'> {
  label: string;
  /** Like "mod+z"; shown for the platform and announced through aria-keyshortcuts. */
  shortcut?: string;
  children: ReactNode;
}

/** An icon-only button whose tooltip is its accessible name, so it never ships unnamed. */
export function IconButton({ label, shortcut, children, ...props }: IconButtonProps) {
  return (
    <Tooltip type="label" shortcut={shortcut}>
      <TooltipTrigger data-variant="ghost" className="size-8 px-0" {...props}>
        {children}
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut && <TooltipShortcut />}
      </TooltipContent>
    </Tooltip>
  );
}
