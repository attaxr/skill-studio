---
name: api-contract-review
description: Reviews changes to REST API contracts for breaking changes and missing documentation. Use when: the user shares an OpenAPI diff, a route handler change, or asks whether an API change is backwards compatible.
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

1. Diff the OpenAPI file against the base branch: `git diff origin/main -- openapi/v1.yaml`.
2. For each changed operation, list the request and response schema changes.
3. Classify each change with the rules above and cite the line number.
4. Confirm that `x-deprecated` is set on every removed field that still has a replacement.

## Output format

Return a table with the columns `Operation`, `Change`, `Severity`, and `Migration`. Put breaking changes first.

| Operation | Change | Severity | Migration |
| --- | --- | --- | --- |
| `POST /v1/invoices` | `currency` now required | major | Default to `USD` server-side for one release |

## Constraints

- Never approve a change to `/v1/auth/*` without a security review note.
- Read `SHARED_SCHEMA_VERSION` from `config/api.env` before comparing versions.
