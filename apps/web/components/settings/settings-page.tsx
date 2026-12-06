import { AiProvidersSection } from './ai-providers-section';
import { GithubSection } from './github-section';

export function SettingsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 py-6 md:px-8 md:py-10">
      <header className="flex flex-col gap-1">
        <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">Skill Studio</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Settings</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Connect AI providers and GitHub. Credentials are encrypted on the server and never shown again.
        </p>
      </header>
      <AiProvidersSection />
      <GithubSection />
    </main>
  );
}
