# Contributing

## Setup

```bash
vp install
vp config
```

`vp config` installs the Git hooks in `.vite-hooks/`. Without a global Vite+,
run `pnpm install` first and call it as `pnpm exec vp`.

## Checks

```bash
vp run verify
vp run test:compat
```

`vp run test:compat` needs `bun` on `PATH`, a one-time
`vp run test:compat:browser:install`, and on Linux Playwright OS libraries
(`pnpm exec playwright install-deps`).

Use `vp run test:compat -- ./package.tgz` to test an existing SDK archive
across all runtimes. Each check installs the minimum Effect version declared
in the archive. Without a path, the checks pack the checkout.

[CI](./.github/workflows/ci.yml) runs `verify` and the Node and Bun checks on
pull requests. The browser checks run before a release, on the released commit.

## Offline file tests

Run `brew install putdotio/tap/putilator`, then `putilator start` in a separate
terminal. Run `vp run test:putilator` to upload, list, move, restore and delete files with
the built SDK. The test creates and closes its own world on loopback.

## Live Tests

Live tests are opt-in and call the real put.io API. Use them for behavior the
fixtures cannot prove.

```bash
vp run bootstrap:tokens
vp run test:live
vp run test:live:targets -- test/live/<file>.test.ts
```

Supply `PUTIO_TOKEN_FIRST_PARTY` and `PUTIO_TOKEN_THIRD_PARTY` for the same
test account to the process. For two-account fixtures, supply `PUTIO_TOKEN_SECONDARY`
for a different test account. See [the environment example](./.env.example) for
other inputs. `bootstrap:tokens` checks account identities without logging in,
saving tokens or revoking sessions. Replace missing or expired tokens at the source.

The live accounts are shared and real:

- Use read-only calls, reversible probe mutations, and roundtrips that clean
  up after themselves.
- Never add password reset, 2FA changes, account destroy, revoke-all sessions,
  or anything else that can lock out or materially alter the account.
- `vp run bootstrap:live-fixtures -- --seed-invite-codes` spends the secondary
  account's invite quota; use it only when the codes run out.

## Pull Requests

Follow the [Agent guide](./AGENTS.md) for package proof and hazards.
