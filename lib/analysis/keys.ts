import type { AiFinding } from './types';

export function aiFindingKey(finding: Pick<AiFinding, 'title' | 'quote'>): string {
  return `ai|${finding.title}|${finding.quote}`;
}
