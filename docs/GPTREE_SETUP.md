**English** | [简体中文](GPTREE_SETUP.zh-CN.md)

# GPTree Integration Guide

This is an unofficial adapter for personal use. GPTree does not expose a
public OpenAI-compatible API. The implementation follows endpoints used by its
browser client:

- `GET /api/providers`
- `POST /api/conversations`
- `POST /api/messages/generate`
- `content`, `done`, and `error` events from `text/event-stream`

GPTree web-application changes may require corresponding adapter updates.

## 1. Model Catalog and Fallback Profile

When a client connects to `GET /v1/models`, the proxy reads GPTree's
`/api/providers`, converts the available profiles into a model list, and caches
it for 10 minutes. Each chat request then resolves the requested `model` to its
Profile ID without fetching the list again.

The following values are used only when the GPTree model catalog is temporarily
unavailable:

~~~text
Provider: google-ai · Profile #4
Gemini (gemini-2.5-flash)
~~~

~~~dotenv
GPTREE_PROVIDER_PROFILE_ID=4
GPTREE_MODEL_ID=gemini-2.5-flash
GPTREE_MODEL_CACHE_TTL_MS=600000
~~~

If the same model exists in multiple profiles, the proxy adds a provider prefix
to keep the client-visible model IDs unique. Restart the proxy to refresh the
catalog immediately after adding or removing a GPTree model, or wait for the
cache to expire.

## 2. Browser Credentials

Never send Token, Cookie, or CSRF values in chat or commit them to Git.

Sign in to GPTree in your own Chrome profile, then:

1. Open Developer Tools and select the Network panel.
2. Send a short test message in a normal GPTree conversation.
3. Select the `generate` request whose path is `/api/messages/generate`.
4. If Request Headers contains `Authorization: Bearer ...`, write only the
   value after `Bearer` to `GPTREE_AUTH_TOKEN` in your local `.env`.
5. If Authorization is empty, write the request's complete `Cookie` and
   `X-CSRF-TOKEN` values to `GPTREE_COOKIE` and `GPTREE_CSRF_TOKEN`.

Quote Cookie values because they contain semicolons:

~~~dotenv
GPTREE_AUTH_TOKEN=
GPTREE_COOKIE="cookie-name=value; another=value"
GPTREE_CSRF_TOKEN=csrf-value
~~~

Browser sessions expire. Update these values after a 401, 403, or 419 response,
or when GPTree returns a login HTML page.

## 3. Run

~~~bash
npm ci
cp .env.example .env
npm run build
npm start
~~~

Check credentials first without making a model call or consuming credits:

~~~bash
npm run check-auth
~~~

After access succeeds, the optional end-to-end test makes one real model call:

~~~bash
npm run smoke
~~~

## 4. SillyTavern

- API: `Chat Completion`
- Source: `Custom (OpenAI-compatible)`
- Endpoint: `http://127.0.0.1:3000/v1`
- API Key: `PROXY_API_KEY` from `.env`
- Model: any GPTree model returned after connecting

Do not append `/chat/completions`; SillyTavern adds it automatically.

## 5. Conversation Behavior

SillyTavern sends the complete context with every request. The proxy therefore
creates a fresh GPTree conversation for each generation, places system messages
in `system_prompt`, and converts the remaining role history into one structured
message. This prevents old GPTree history from being added to the same context
again.

By default, the proxy:

- enables GPTree Temporary mode;
- disables GPTree Memory; and
- keeps proxy-created conversations for troubleshooting.

To prevent those conversations from accumulating in GPTree, set:

~~~dotenv
GPTREE_DELETE_CONVERSATION=true
~~~

This option deletes only the conversation created for the current proxy request.
