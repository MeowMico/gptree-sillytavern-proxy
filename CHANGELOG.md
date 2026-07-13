# Changelog

All notable changes to this project are documented here.

## [Unreleased]

## [0.2.1] - 2026-07-12

### Added

- Reusable adapter-development playbook and troubleshooting guidance.

### Fixed

- Retry GPTree conversation creation once with a compact conversation-level
  system prompt after an upstream 5xx response, while preserving the original
  system instructions in the generation payload. This improves compatibility
  with large SillyTavern character, world-info, and history prompts.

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
