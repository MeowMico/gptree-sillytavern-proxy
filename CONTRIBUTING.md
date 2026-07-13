# Contributing

Thanks for helping improve this unofficial compatibility adapter.

## Project Boundaries

Contributions must preserve these boundaries:

- Users provide and use only their own GPTree accounts and credits.
- Do not add registration automation, credential sharing, quota bypasses,
  access-control evasion, or public proxy features.
- Do not commit GPTree source bundles, logos, proprietary assets, captured
  conversations, or complete network dumps.
- Protocol observations must come from an account and traffic you are
  authorized to inspect.
- Never place real tokens, cookies, CSRF values, or API keys in tests or docs.

## Development

~~~bash
npm ci
cp .env.example .env
npm run dev
~~~

The automated test suite uses fake upstream responses and does not need a
working `.env`:

~~~bash
npm run verify
~~~

Run `npm run smoke` only when you intentionally want to make one real GPTree
model call with your own account.

Read the [Adapter Playbook](docs/ADAPTER_PLAYBOOK.md) before adding another
upstream integration or changing the observed GPTree request lifecycle.

## Documentation Languages

`README.md` is the English maintenance baseline. `README.zh-CN.md` and
`README.fr-CA.md` are complete localized editions, not abbreviated summaries.

`AUTHORS.md` is the trilingual co-creator record. Attribution changes must keep
its English, Simplified Chinese, and Canadian French sections aligned with the
credits in all three READMEs.

Changes to installation, configuration, security boundaries, supported
features, limitations, or licensing summaries must update all three READMEs in
the same pull request. Keep the language navigation at the top of each file.
The legal `LICENSE` text remains in English and must not be translated or
modified as part of localization work.

## Pull Requests

- Keep changes focused and explain any observed GPTree behavior they rely on.
- Add or update fake-response tests for protocol and routing changes.
- Update documentation when configuration or user-visible behavior changes.
- Keep English, Simplified Chinese, and Canadian French README content aligned.
- Confirm that logs and screenshots are fully redacted before submitting.

By contributing, you agree that your contribution is distributed under the
repository's PolyForm Noncommercial License 1.0.0.
