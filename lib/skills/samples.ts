export interface SampleSkill {
  id: string;
  content: string;
}

const RELEASE_NOTES_WRITER = `---
name: release-notes-writer
description: Writes release notes for software projects from merged pull requests and commit history. Use when the user asks for release notes, a changelog entry, or a summary of what shipped.
license: MIT
---

# Release Notes Writer

In today's fast-paced software landscape, release notes are a crucial way to keep users informed. It is important to note that good release notes are clear and specific. This skill is designed to help you write release notes that readers can act on.

## Background

Git is a distributed version control system that tracks changes to files over time. Developers record changes as commits and isolate work on branches.

Release notes describe what changed in a release. Make sure to write clear release notes. Release notes describe what changed in a release.

## Workflow

1. Collect the merged pull requests from github since the last tag. You may want to check the tags with \`git tag --sort=-creatordate\`.
2. Group the changes into Added, Changed, Fixed, and Removed. Use a variety of categories as appropriate.
3. For each change, write one line in the form \`- <what changed> (#<PR number>)\`.
4. In order to keep readers informed, add a short summary at the top of the release.

## Writing rules

- Always include the PR number for each entry.
- Never include PR numbers in the summary paragraph.
- Always lead with the user-visible effect of the change.
- Keep each entry under 20 words. Consider using short sentences as needed.
- Be sure to list breaking changes in a separate **Breaking changes** section.

## Breaking changes

Breaking changes are very important. Breaking changes should be listed first.

Breaking changes should be listed first.

## Summary

In conclusion, release notes help users understand what changed. Overall, a good release note is clear, concise, and actionable. Remember that the goal is to inform readers.
`;

const API_CONTRACT_REVIEW = `---
name: api-contract-review
description: Reviews changes to REST API contracts for breaking changes and missing documentation. Use it when the user shares an OpenAPI diff, a route handler change, or asks whether an API change is backwards compatible.
allowed-tools: Read, Grep, Bash(git diff:*)
---

# API Contract Review

Use this skill to check whether a change to a public endpoint is safe for existing clients.

## Breaking change rules

- Removing a field from a response body is breaking. Mark the change as **major**.
- Adding a required request field is breaking. Adding an optional field is not.
- Renaming an enum value is breaking. Old clients receive values they cannot parse.
- Changing a status code for an existing error case is breaking when clients branch on it.

## Procedure

1. Diff the OpenAPI file against the base branch: \`git diff origin/main -- openapi/v1.yaml\`.
2. For each changed operation, list the request and response schema changes.
3. Classify each change with the rules above and cite the line number.
4. Confirm that \`x-deprecated\` is set on every removed field that still has a replacement.

## Output format

Return a table with the columns \`Operation\`, \`Change\`, \`Severity\`, and \`Migration\`. Put breaking changes first.

| Operation | Change | Severity | Migration |
| --- | --- | --- | --- |
| \`POST /v1/invoices\` | \`currency\` now required | major | Default to \`USD\` server-side for one release |

## Constraints

- Never approve a change to \`/v1/auth/*\` without a security review note.
- Read \`SHARED_SCHEMA_VERSION\` from \`config/api.env\` before comparing versions.
`;

export const SAMPLE_SKILLS: SampleSkill[] = [
  { id: 'release-notes-writer', content: RELEASE_NOTES_WRITER },
  { id: 'api-contract-review', content: API_CONTRACT_REVIEW },
];
