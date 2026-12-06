import { GithubPanel } from './github-panel';

export function GithubSection() {
  return (
    <section id="github" aria-labelledby="github-heading" className="flex scroll-mt-20 flex-col gap-5 border-t border-border pt-8 lg:scroll-mt-6">
      <div className="flex flex-col gap-1">
        <h2 id="github-heading" className="text-lg font-semibold text-foreground">
          GitHub
        </h2>
        <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
          Connect a personal access token to import SKILL.md files from public and private repositories.
        </p>
      </div>
      <GithubPanel />
    </section>
  );
}
