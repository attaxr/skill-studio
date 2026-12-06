/** The Skill Studio mark: an outline of three rows, with one block (the skill) in the brand colour. Same geometry as public/icon.svg. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="6 6.5 20 19" aria-hidden="true" className={className}>
      <rect x="6" y="6.5" width="20" height="5" rx="1.5" fill="currentColor" />
      <rect x="6" y="13.5" width="12" height="5" rx="1.5" fill="currentColor" />
      <rect x="20" y="13.5" width="6" height="5" rx="1.5" fill="var(--primary)" />
      <rect x="12" y="20.5" width="14" height="5" rx="1.5" fill="currentColor" />
    </svg>
  );
}
