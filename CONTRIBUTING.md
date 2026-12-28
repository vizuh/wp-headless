# Contributing

Read [docs/standard.md](docs/standard.md) first. It says what belongs in the core and what belongs in a client folder.

## Checks

Run the checks for the side you change. CI runs all of them.

```bash
npm ci && npm run typecheck && npm test              # Next.js, needs curl and jq
cd wordpress && composer install && composer test    # PHP standards, static analysis, config
wordpress/tests/check.sh                             # the plugin on a real WordPress, needs Podman and jq
```

## Rules

- This repository is public. Never commit client names, addresses, logins, server details or credentials.
- One change per pull request, with a changelog line.
- Meta keys, constants, GraphQL names and webhook messages are used by live sites. Changing one is a major version.

## Releases

1. Set the same version in `package.json`, `wordpress/mu-plugins/vizuh-cms.php` (header and constant), `README.md` and `CHANGELOG.md`.
2. Merge with green CI.
3. Tag the merge commit `vX.Y.Z` and create the GitHub release.
