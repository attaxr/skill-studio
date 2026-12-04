---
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

1. Collect the merged pull requests from github since the last tag. You may want to check the tags with `git tag --sort=-creatordate`.
2. Group the changes into Added, Changed, Fixed, and Removed. Use a variety of categories as appropriate.
3. For each change, write one line in the form `- <what changed> (#<PR number>)`.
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
