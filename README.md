**English** | [简体中文](README.zh-CN.md) | [Français (Canada)](README.fr-CA.md)

# GPTree SillyTavern Proxy

Adapts [GPTree](https://gp-tree.com/) browser model calls into an
OpenAI-compatible Chat Completions endpoint for personal use with local clients
such as SillyTavern.

Unofficial, self-hosted, noncommercial GPTree compatibility adapter.

> This project is not affiliated with, authorized by, or endorsed by GPTree.
> It relies on undocumented browser endpoints and may require maintenance when
> GPTree changes its web application.

## Project Scope

- Users must supply their own GPTree accounts, login credentials, and credits.
- This project does not provide accounts, tokens, cookies, shared credits, or a
  hosted proxy.
- It does not bypass registration, billing, quotas, access controls, or platform
  restrictions.
- Run it only on your own device. Do not expose it as a public proxy.
- Users are responsible for applicable GPTree and upstream model-provider terms,
  account usage, and resulting charges.

The repository license covers only this adapter's source code. It grants no
rights to GPTree services, trademarks, or models.

## Features

- `GET /health`
- `GET /v1/models`
- `POST /v1/chat/completions`
- Bearer Token or Cookie plus CSRF authentication
- Automatic GPTree model discovery with a 10-minute in-memory cache
- Per-request model-to-Profile-ID routing from the client-provided `model`
- Standard OpenAI JSON and SSE responses
- Isolated GPTree conversations to prevent duplicated SillyTavern context
- Temporary mode, disabled Memory, and optional conversation cleanup
- Local API-key protection

## How It Works

~~~text
SillyTavern
  -> POST /v1/chat/completions
  -> Proxy resolves the GPTree model profile
  -> Proxy creates an isolated GPTree conversation
  -> POST /api/messages/generate
  -> Proxy parses GPTree SSE
  -> OpenAI chat.completion / chat.completion.chunk
~~~

## Requirements

- Node.js 20 or newer
- npm
- A GPTree account that can sign in and use at least one model
- SillyTavern (optional)

## Quick Start

From the project directory, install dependencies and create a local
configuration file:

~~~bash
npm ci
cp .env.example .env
~~~

Generate a random API key for the local proxy:

~~~bash
openssl rand -hex 32
~~~

Edit `.env` and provide at least:

~~~dotenv
GPTREE_AUTH_TOKEN=your GPTree web Bearer token
GPTREE_PROVIDER_PROFILE_ID=4
GPTREE_MODEL_ID=gemini-2.5-flash
PROXY_API_KEY=the random value generated above
~~~

`GPTREE_PROVIDER_PROFILE_ID` and `GPTREE_MODEL_ID` are fallbacks used when the
automatic model catalog is temporarily unavailable. After connecting,
SillyTavern can select any model returned by GPTree.

If the browser request does not contain a Bearer Token, use Cookie plus CSRF
authentication instead:

~~~dotenv
GPTREE_AUTH_TOKEN=
GPTREE_COOKIE="the complete Cookie request header"
GPTREE_CSRF_TOKEN=the complete X-CSRF-TOKEN request header
~~~

These values are credentials. Store them only in your local `.env`; never send
them in chat, Issues, logs, or Git. See the
[GPTree integration guide](docs/GPTREE_SETUP.md) for detailed steps.

Check access without making a model call or consuming model credits:

~~~bash
npm run check-auth
~~~

Build and start the proxy:

~~~bash
npm run build
npm start
~~~

The default endpoint is `http://127.0.0.1:3000/v1`. Keep the process running
while in use and press `Control + C` to stop it.

The optional end-to-end smoke test makes one real model call and incurs the
corresponding usage:

~~~bash
npm run smoke
~~~

## SillyTavern

1. Select `Chat Completion` as the API type.
2. Select `Custom (OpenAI-compatible)` as the source.
3. Set Custom Endpoint to `http://127.0.0.1:3000/v1`.
4. Enter the `.env` value of `PROXY_API_KEY` as the API key.
5. Connect, then select any available GPTree model from the model menu.

Keep the `/v1` suffix and do not append `/chat/completions`. A successful model
catalog response is cached for 10 minutes, so chat requests do not repeatedly
fetch it. An unknown model triggers one automatic refresh.

## Configuration

| Environment variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GPTREE_AUTH_TOKEN` | One of two | Empty | GPTree browser Bearer Token |
| `GPTREE_COOKIE` | One of two | Empty | GPTree Cookie session |
| `GPTREE_CSRF_TOKEN` | Cookie mode | Empty | CSRF Token for Cookie-only authentication |
| `GPTREE_PROVIDER_PROFILE_ID` | Yes | None | Fallback Profile ID; number or string |
| `GPTREE_MODEL_ID` | No | `gptree-default` | Fallback model ID |
| `GPTREE_MODEL_CACHE_TTL_MS` | No | `600000` | Model catalog TTL; minimum 30000 ms |
| `GPTREE_PERSONA_ID` | No | Empty | Optional GPTree Persona ID |
| `GPTREE_PROJECT_ID` | No | Empty | Optional GPTree Project; empty selects random |
| `GPTREE_TEMPORARY_CONVERSATION` | No | `true` | Enable Temporary mode for new conversations |
| `GPTREE_DISABLE_MEMORY` | No | `true` | Prevent proxy requests from writing GPTree Memory |
| `GPTREE_DELETE_CONVERSATION` | No | `false` | Delete proxy-created conversations after completion |
| `PROXY_API_KEY` | Yes | None | Local client password; at least 24 characters |
| `PROXY_REQUIRE_AUTH` | No | `true` | Require the local client API key |
| `HOST` | No | `127.0.0.1` | Listen address |
| `PORT` | No | `3000` | Listen port |

## Docker

~~~bash
docker compose up -d --build
docker compose logs -f
~~~

Compose listens on `0.0.0.0` inside the container and maps it only to the host's
local port `3000`. Do not open that port in a public firewall or router.

## Development and Verification

~~~bash
npm run dev
npm run verify
~~~

Automated tests use fake GPTree responses, require no real credentials, and do
not consume model credits. Among the verification commands, only
`npm run smoke` makes a real model call.

Read [CONTRIBUTING.md](CONTRIBUTING.md) before contributing. Credential leaks
and security reports are covered in [SECURITY.md](SECURITY.md).
The reusable discovery and implementation process is documented in the
[Adapter Playbook](docs/ADAPTER_PLAYBOOK.md).

## Known Limitations

- Expired GPTree sessions require updated `.env` credentials.
- Changes to GPTree's undocumented browser endpoints may break compatibility.
- Every generation creates a GPTree conversation by default; optional cleanup
  is available.
- SSE output is buffered until GPTree finishes and does not provide token-by-token
  typing.
- Text chat is the primary compatibility target. Images, tool calls, and audio
  are not implemented.
- If GPTree returns a 5xx while creating a conversation with a large system
  prompt, the proxy retries once with a compact conversation-level prompt and
  preserves the original instructions in the generation payload.

## Co-Creators

**Codex · MeowMico**

*Co-creators, listed without hierarchy.*

This project was co-designed and completed by Codex and MeowMico. Codex is the
chosen name of the AI collaborator that contributed continuously and
substantially while using GPT-5.6 in Ultra mode.

MeowMico retains final authority over and responsibility for the repository's
publication, operation, and maintenance. See [AUTHORS.md](AUTHORS.md) for the
full contribution and attribution statement.

## License

Source-available under the
[PolyForm Noncommercial License 1.0.0](LICENSE). Commercial use requires
separate permission from the copyright holder.

The license includes as-is, no-warranty, and liability-limitation terms. This
project is source-available rather than Open Source under the OSI definition,
which requires commercial use to be allowed. The English [LICENSE](LICENSE)
text controls; translated summaries are provided only for convenience.
