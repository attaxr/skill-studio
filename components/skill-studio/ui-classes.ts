const buttonBase =
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50';

export const buttonPrimary = `${buttonBase} h-9 bg-primary px-3 text-primary-foreground hover:bg-primary/90`;
export const buttonSecondary = `${buttonBase} h-9 border border-border bg-card px-3 hover:bg-muted`;
export const buttonDanger = `${buttonBase} h-9 px-3 text-destructive hover:bg-destructive/10`;
export const buttonSmall = `${buttonBase} h-7 border border-border bg-card px-2.5 text-xs hover:bg-muted`;
export const iconButton = `${buttonBase} size-7 text-muted-foreground hover:bg-muted hover:text-foreground`;
export const fieldInput =
  'h-9 w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring';
