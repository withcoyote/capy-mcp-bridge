# Contributing

Thanks for looking. This is a small project with one maintainer, so please open an issue before a large change.

## Working on it

Use Node 22.13 or newer and a Git checkout. Follow [INSTALL.md](INSTALL.md) to obtain the reviewed API description, then run the checks locally.

```sh
npm ci --ignore-scripts
npm run verify -- --openapi /private/reviewed.json
```

`npm run verify` checks the tracked file list and SHA-256 hashes, verifies the local contract, runs `npm test`, builds the Worker and smoke-tests that bundle. Add `--fetch` for an explicit contract download, or `--openapi <file>` to use a retained source. With neither option it uses the existing generated contract. These checks run on your computer or development workspace; no GitHub Actions workflow is required.

For changes, review the diff, stage new files and deletions, run `npm run manifest`, inspect and stage `MANIFEST.sha256`, then run `npm run verify` again. The manifest hashes the working files named by Git's index, including tracked dotfiles. It cannot authenticate the publisher.

Both `npm test` and `npm run test:serial` include the [contract audit](tools/contract-audit/README.md). The latter runs one file at a time. Tests and builds require the verified local contract and never fetch it automatically. To work on the audit alone, run `npm run test:audit` with synthetic fixtures and no contract. This covers only the audit.

From a source archive without Git metadata, check `shasum -a 256 -c MANIFEST.sha256` before installation. After generating the contract run `npm test`, `npm run build` and `npm run smoke`. The two Git-specific provenance tests are skipped in an archive.

## What a change needs

- A test that fails without it.
- No new runtime dependency without discussion. The Worker bundles two packages; each addition changes `THIRD-PARTY-NOTICES.md`.
- No third-party logos, artwork, mascots, screenshots or look-alike design, and nothing that suggests a partnership. Other products are named only to say what this works with.
- Nothing of Capy's in the repository: no API description, no generated contract, no schema or description text copied into code, tests or fixtures, no built Worker. Fixtures use made-up operations.
- No real names, account ids, addresses, keys or tokens in code, tests, fixtures or commit messages. Use obviously synthetic values such as `user_agent`, `project_1`, `owner@example.com`.
- Features outside v0.1 stay off unless a setting turns them on.
- `TARGET` values and event identities must not change for an install that already runs; `tests/generic-target.test.mjs` pins this.

## Security problems

Do not open a public issue. See [SECURITY.md](SECURITY.md).

## Licence

By contributing you agree that your contribution is licensed under the MIT licence in [LICENSE](LICENSE).
