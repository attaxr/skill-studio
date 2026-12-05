const buttonBase =
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50';

export const buttonPrimary = `${buttonBase} h-11 bg-primary px-4 text-primary-foreground hover:bg-primary/90 md:h-9 md:px-3`;

export const buttonSecondary = `${buttonBase} h-11 border border-border bg-background px-4 hover:bg-muted md:h-9 md:px-3`;

export const buttonGhost = `${buttonBase} h-11 px-3 text-muted-foreground hover:bg-muted hover:text-foreground md:h-8 md:px-2`;

export const buttonDanger = `${buttonBase} h-11 px-3 text-destructive hover:bg-destructive/10 md:h-9`;

export const buttonSmall = `${buttonBase} h-9 border border-border bg-background px-3 text-xs hover:bg-muted md:h-7 md:px-2.5`;

export const iconButton = `${buttonBase} size-11 text-muted-foreground hover:bg-muted hover:text-foreground md:size-8`;

export const fieldInput =
  'h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring md:h-9 md:text-sm';

export const segmentedGroup = 'inline-flex rounded-md bg-muted p-0.5';

export const segmentedItem = `${buttonBase} h-8 px-3 text-sm text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm`;
