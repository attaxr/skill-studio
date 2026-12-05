'use client';

import { useState, type FormEvent } from 'react';
import type { GitHubRepository } from '@/lib/github/api';
import { useGithubActions, useGithubStatus } from '@/lib/hooks/use-library';
import { errorMessage } from '@/lib/hooks/use-skills';
import { buttonDanger, buttonPrimary, buttonSecondary, fieldInput } from '@/components/skill-studio/ui-classes';
import { ImportProgress, ImportReport, summariseResults, type ImportSummary } from '@/components/skill-library/import-report';

const TOKEN_SETTINGS_URL = 'https://github.com/settings/personal-access-tokens/new';

const TOKEN_STEPS = [
  'Open GitHub token settings and choose Generate new token (fine-grained). Set an expiration date.',
  'Under Repository access, select the repositories that contain your skills, or All repositories.',
  'Under Repository permissions, set Contents to Read-only. Metadata is read-only and added automatically.',
  'Generate the token and paste it below. Classic tokens also work with the repo scope, but grant broader access.',
];

function TokenGuide() {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium text-foreground">Create a token with read-only access</p>
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm leading-relaxed text-muted-foreground">
        {TOKEN_STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <a
        href={TOKEN_SETTINGS_URL}
        target="_blank"
        rel="noreferrer"
        className="w-fit text-sm font-medium text-foreground underline-offset-4 hover:underline"
      >
        Open GitHub token settings
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      <p className="text-sm text-muted-foreground">
        The token is encrypted before it is stored. It is used only on the server and is never shown again.
      </p>
    </div>
  );
}

function ConnectForm({ onConnect }: { onConnect: (token: string) => Promise<void> }) {
  const [token, setToken] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token.trim()) return;
    setIsConnecting(true);
    setError(null);
    try {
      await onConnect(token);
      setToken('');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setIsConnecting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3" autoComplete="off">
      <label htmlFor="github-token" className="text-sm font-medium text-foreground">
        Personal access token
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="github-token"
          name="github-token"
          type="password"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          placeholder="github_pat_…"
          className={fieldInput}
        />
        <button type="submit" disabled={isConnecting || !token.trim()} className={buttonPrimary}>
          {isConnecting ? 'Connecting…' : 'Connect'}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

function RepositoryList({
  repositories,
  importingName,
  onImport,
}: {
  repositories: GitHubRepository[];
  importingName: string | null;
  onImport: (repository: GitHubRepository) => void;
}) {
  const [filter, setFilter] = useState('');
  const needle = filter.trim().toLowerCase();
  const visible = repositories.filter((repository) => repository.fullName.toLowerCase().includes(needle));

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor="repository-filter" className="sr-only">
        Filter repositories
      </label>
      <input
        id="repository-filter"
        type="search"
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
        placeholder="Filter repositories"
        className={fieldInput}
      />
      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">No repositories match this filter.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {visible.map((repository) => {
            const isImporting = importingName === repository.fullName;
            return (
              <li key={repository.fullName} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate font-mono text-sm text-foreground">{repository.fullName}</span>
                  <span className="text-xs text-muted-foreground">
                    {repository.private ? 'Private' : 'Public'} · default branch {repository.defaultBranch}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onImport(repository)}
                  disabled={importingName !== null}
                  className={buttonSecondary}
                >
                  {isImporting ? 'Importing…' : 'Import skills'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function GithubPanel() {
  const status = useGithubStatus();
  const { connect, disconnect, listRepositories, importRepository } = useGithubActions();
  const [repositories, setRepositories] = useState<GitHubRepository[] | null>(null);
  const [isLoadingRepositories, setIsLoadingRepositories] = useState(false);
  const [importingName, setImportingName] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (status === undefined) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Checking GitHub connection…
      </p>
    );
  }

  async function handleConnect(token: string) {
    await connect(token);
  }

  async function handleDisconnect() {
    setError(null);
    try {
      await disconnect();
      setRepositories(null);
      setSummary(null);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function loadRepositories() {
    setIsLoadingRepositories(true);
    setError(null);
    try {
      setRepositories(await listRepositories());
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setIsLoadingRepositories(false);
    }
  }

  async function importFrom(repository: GitHubRepository) {
    setImportingName(repository.fullName);
    setSummary(null);
    setError(null);
    try {
      const result = await importRepository(repository.owner, repository.name);
      setSummary(summariseResults(result.results, result.warnings));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setImportingName(null);
    }
  }

  if (!status.connected) {
    return (
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
        <TokenGuide />
        <ConnectForm onConnect={handleConnect} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-foreground">
          Connected as <span className="font-mono">@{status.login}</span>
        </p>
        <button type="button" onClick={handleDisconnect} className={buttonDanger}>
          Disconnect
        </button>
      </div>

      {repositories === null ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">
            Load the repositories your token can access, then import the SKILL.md files from one of them.
          </p>
          <button type="button" onClick={loadRepositories} disabled={isLoadingRepositories} className={buttonPrimary}>
            {isLoadingRepositories ? 'Loading repositories…' : 'Load repositories'}
          </button>
        </div>
      ) : (
        <RepositoryList repositories={repositories} importingName={importingName} onImport={importFrom} />
      )}

      {importingName && <ImportProgress done={0} total={0} label={`Scanning ${importingName} for SKILL.md files…`} />}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {summary && <ImportReport summary={summary} />}
    </div>
  );
}
