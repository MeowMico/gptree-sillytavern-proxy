# Security Policy

## Supported Versions

Only the latest release and the current `main` branch receive security fixes.

## Never Publish Credentials

Do not include any of the following in Issues, Discussions, pull requests,
screenshots, logs, or example files:

- `GPTREE_AUTH_TOKEN`
- `GPTREE_COOKIE`
- `GPTREE_CSRF_TOKEN`
- `PROXY_API_KEY`
- complete GPTree request headers

If a credential is exposed, remove the public content, refresh or revoke the
GPTree login session, and rotate `PROXY_API_KEY`. Treat copied cookies and
Bearer tokens as passwords.

## Reporting a Vulnerability

Use GitHub private vulnerability reporting when it is available. If it is not
available, open a public Issue titled `Security contact request` without
including technical details, credentials, logs, or an exploit. A maintainer can
then arrange a private channel.

Useful reports include authentication bypasses, credential leakage, unsafe
default network exposure, request isolation failures, and dependency issues.
GPTree outages and undocumented upstream API changes can be filed as normal
compatibility bugs after all sensitive values are removed.

## Deployment Boundary

This project is designed for local, single-user operation. Do not deploy it as
a public proxy, share upstream credentials, or expose its port to the internet.
