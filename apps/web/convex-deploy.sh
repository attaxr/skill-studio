#!/bin/sh
# Runs inside the convex image. Needs CONVEX_SELF_HOSTED_URL and CONVEX_SELF_HOSTED_ADMIN_KEY.
set -eu

npx convex deploy

# Set the key only once: replacing it makes every saved API key and token unreadable.
if [ -z "$(npx convex env get SKILL_STUDIO_ENCRYPTION_KEY 2>/dev/null || true)" ]; then
  key=$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64'))")
  npx convex env set SKILL_STUDIO_ENCRYPTION_KEY "$key"
  echo "Set SKILL_STUDIO_ENCRYPTION_KEY on the Convex backend."
fi
