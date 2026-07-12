# Changelog

All notable changes to this project are documented here.

## [0.2.0] - 2026-07-12

Initial public release candidate.

### Added

- OpenAI-compatible models and chat-completions endpoints.
- Automatic GPTree model discovery, caching, and per-request profile routing.
- Bearer Token and Cookie plus CSRF authentication modes.
- Isolated temporary conversations with optional automatic cleanup.
- Buffered OpenAI-compatible SSE responses for streaming clients.
- Local proxy API-key protection, Docker support, and fake-upstream self-tests.
- Complete English, Simplified Chinese, and Canadian French README editions.

### Security

- Localhost-only default binding.
- Minimum proxy API-key length and rejection of the example key.
- Credential handling and vulnerability-reporting guidance.
