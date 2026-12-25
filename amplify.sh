#!/bin/sh
# Installs and packages the app for AWS Amplify, which runs this through amplify.jsonc.
set -e

if [ "$1" = install ]; then
    # Not the terminal: it needs a compiler, and Amplify doesn't support WebSockets.
    for dir in frontend backend backend/gateway backend/services/auth backend/services/project \
        backend/services/file backend/services/ai backend/services/payment; do
        (cd "$dir" && npm ci --no-audit --no-fund)
    done
    exit
fi

# Public Firebase web key, not a secret. The page stays blank without it.
if [ -z "$VITE_FIREBASE_API_KEY" ]; then
    echo "VITE_FIREBASE_API_KEY is not set"
    exit 1
fi

(cd frontend && npm run build)
(cd backend && node build.js)

# Only these files are published, laid out as start-all.js expects them.
rm -rf .bundle
mkdir -p .bundle/backend .bundle/frontend
cp backend/start-all.js backend/package.json .bundle/backend/
cp -r backend/dist .bundle/backend/dist
cp -r frontend/dist .bundle/frontend/dist

# One server answers every request, so its security headers also cover the pages.
npx --yes @aws-amplifygen3/adapter-nodejs@1.0.1 build .bundle --entrypoint backend/start-all.js --no-trace
rm -rf .amplify
mv .bundle/.amplify .amplify
