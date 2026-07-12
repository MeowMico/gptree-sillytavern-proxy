# Release Checklist

## Before the First Push

- [ ] Confirm the repository owner and public repository name.
- [ ] Confirm that `LICENSE` is the unmodified PolyForm Noncommercial 1.0.0 text.
- [ ] Run `npm run verify`.
- [ ] Run the repository credential scan.
- [ ] Confirm `.env`, `node_modules`, `dist`, logs, and OS metadata are ignored.
- [ ] Verify language navigation among `README.md`, `README.zh-CN.md`, and `README.fr-CA.md`.
- [ ] Confirm installation, configuration, limitations, and license summaries match across all three READMEs.
- [ ] Review `git diff --cached` before the first commit.
- [ ] Do not add screenshots that show account names, emails, conversations, or headers.

## GitHub Settings

- [ ] Set the description to identify the project as unofficial and self-hosted.
- [ ] Add topics such as `sillytavern`, `openai-compatible`, `self-hosted`, and `proxy`.
- [ ] Enable private vulnerability reporting.
- [ ] Enable Dependabot alerts and secret scanning where available.
- [ ] Keep Actions permissions read-only by default.

## Release

- [ ] Push the `main` branch and wait for CI to pass.
- [ ] Create tag `v0.2.0` from the verified commit.
- [ ] Create a GitHub release using the matching `CHANGELOG.md` entry.
- [ ] Do not attach `.env`, credentials, cookies, captured traffic, or account data.

## Suggested CLI Flow

Run only after the owner and repository name are confirmed:

~~~bash
gh repo create gptree-sillytavern-proxy --public --source=. --remote=origin --push
gh release create v0.2.0 --title "v0.2.0" --notes-file CHANGELOG.md
~~~

Review the release notes before publishing; `CHANGELOG.md` contains more than
the single release section and may be shortened for the final release.
