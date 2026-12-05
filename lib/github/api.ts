import { ConvexError } from 'convex/values';

const GITHUB_API = 'https://api.github.com';
const REQUEST_HEADERS = {
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'skill-studio',
};

export const GITHUB_NAME_PATTERN = /^[A-Za-z0-9_.-]{1,100}$/;

export interface GitHubRepoResponse {
  name: string;
  private: boolean;
  default_branch: string;
  updated_at: string;
  owner: { login: string };
}

export interface GitHubRepository {
  owner: string;
  name: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  updatedAt: string;
}

export function toRepository(repo: GitHubRepoResponse): GitHubRepository {
  return {
    owner: repo.owner.login,
    name: repo.name,
    fullName: `${repo.owner.login}/${repo.name}`,
    private: repo.private,
    defaultBranch: repo.default_branch,
    updatedAt: repo.updated_at,
  };
}

export async function githubGet<T>(token: string, path: string): Promise<T> {
  const response = await fetch(`${GITHUB_API}${path}`, {
    headers: { ...REQUEST_HEADERS, Authorization: `Bearer ${token}` },
  });
  if (response.ok) return (await response.json()) as T;

  if (response.status === 401) {
    throw new ConvexError('GitHub rejected the saved token. Connect GitHub again with a valid token.');
  }
  if (response.status === 403) {
    throw new ConvexError(
      'GitHub denied this request. Check that the token has Contents and Metadata read access, and try again if you hit a rate limit.',
    );
  }
  if (response.status === 404) {
    throw new ConvexError('GitHub could not find that repository, or the token cannot access it.');
  }
  throw new ConvexError(`GitHub returned HTTP ${response.status}. Try again shortly.`);
}

export function decodeBase64Utf8(encoded: string): string {
  const bytes = Uint8Array.from(atob(encoded.replace(/\s/g, '')), (char) => char.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
