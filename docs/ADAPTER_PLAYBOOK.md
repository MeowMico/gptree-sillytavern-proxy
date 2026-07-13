**English** | [简体中文](ADAPTER_PLAYBOOK.zh-CN.md)

# Browser-Backed Adapter Playbook

This playbook records the reusable engineering process learned while building
the GPTree-to-OpenAI compatibility adapter. It applies only to services and
traffic that the developer is authorized to access and inspect.

The central idea is that this kind of project is not merely a URL proxy. It is
a protocol, lifecycle, identity, context, and error-semantics adapter.

## 1. Start With the Downstream Contract

Define the smallest client-facing contract before studying upstream details.
For an OpenAI-compatible text client, that can be limited to:

- `GET /v1/models`
- `POST /v1/chat/completions`
- OpenAI-compatible JSON errors
- non-streaming JSON and, when required, SSE

Do not promise images, tools, audio, usage accounting, or true token streaming
until the upstream behavior can support them reliably.

## 2. Observe One Complete Authorized Transaction

Capture the sequence of a successful browser action, not only the final
generation request. Build a timeline such as:

~~~text
check access
  -> discover models or provider profiles
  -> create an upstream conversation or job
  -> apply optional settings
  -> generate
  -> parse completion events
  -> clean up the created resource
~~~

For each step, record the method, path, required headers, request shape,
response shape, identifiers created, and failure behavior. Store only redacted
schemas and synthetic fixtures. Never commit credentials, complete network
dumps, proprietary assets, or captured conversations.

## 3. Separate the Stable Core From the Volatile Adapter

Keep client compatibility independent from undocumented upstream details.

| Stable core | Upstream adapter |
| --- | --- |
| OpenAI routes and schemas | Browser endpoint paths |
| proxy authentication | upstream Token, Cookie, and CSRF behavior |
| normalized messages and results | provider-specific payload fields |
| error envelope | upstream error recognition |
| model cache policy | provider-profile parsing |
| test harness | redacted upstream fixtures |

The current separation between [routes](../src/routes),
[translators](../src/translator), and the [GPTree adapter](../src/gptree)
already follows most of this shape.

## 4. Normalize Before Translating

Use a small internal contract between the client layer and each upstream:

~~~ts
interface UpstreamAdapter {
  checkAccess(): Promise<void>;
  listModels(): Promise<Model[]>;
  resolveModel(requested: string): Promise<Model | undefined>;
  execute(input: NormalizedGenerationInput): Promise<NormalizedResult>;
}
~~~

Translate client messages into a normalized request, then translate that
request into the upstream format. Parse upstream output into normalized events
or a normalized result before emitting OpenAI JSON or SSE. This prevents one
provider's field names from leaking through the whole server.

## 5. Treat Model Selection as Data

Do not assume a client-visible model name is the value required by the
generation endpoint. GPTree demonstrated that:

- generation may require a provider Profile ID rather than a model slug;
- Profile IDs may be numbers or opaque strings;
- multiple providers may expose the same model name; and
- the catalog may change while the proxy is running.

Discover models dynamically, create deterministic public IDs, cache the
catalog, share an in-flight refresh, refresh once after an unknown-model miss,
and keep an explicit fallback for temporary catalog failures. See
[models.ts](../src/gptree/models.ts) and
[client.ts](../src/gptree/client.ts).

## 6. Reconcile Stateless and Stateful Context

Many OpenAI-compatible clients send the complete conversation on every request,
while browser applications store conversation history upstream. Reusing both
histories duplicates context.

Prefer one isolated upstream conversation per downstream generation unless the
client and upstream state can be reconciled explicitly. Apply temporary and
memory settings where available, and make cleanup opt-in or best-effort when
the upstream resource is useful for troubleshooting.

Keep system instructions in the strongest upstream role that works reliably.
If a conversation-creation endpoint rejects a large or complex system prompt,
retry only the affected server-error case with a compact conversation prompt
and preserve the original instructions in a structured `system` block in the
generation payload. Never silently truncate them.

## 7. Parse Streams Before Re-Emitting Them

SSE chunks do not align with events, JSON values, lines, or Unicode boundaries.
A reusable parser must buffer partial input, recognize blank-line event
boundaries, join multiple `data:` lines, ignore comments, and handle a final
unterminated block. See [sse.ts](../src/gptree/sse.ts).

Map upstream `content`, `done`, and `error` events to neutral events first.
Then choose explicitly between:

- true downstream streaming with cancellation and backpressure; or
- buffered OpenAI-compatible SSE for clients that require the wire format but
  not token-by-token delivery.

Do not label buffered output as true streaming in documentation.

## 8. Make Authentication a Strategy

Browser applications may use Bearer Tokens, Cookie plus CSRF, or both. Keep
these modes explicit and validate their required combinations at startup.

- send only headers observed to be necessary;
- recognize redirects and HTML login pages as expired authentication;
- never log credential values or prompt bodies;
- bind the local proxy to `127.0.0.1` by default;
- require an independent local API key; and
- do not turn a personal adapter into a public shared proxy.

## 9. Preserve Error Meaning

Classify failures before converting them to the downstream error envelope:

- authentication or expired session;
- quota or credits;
- rate limit;
- invalid request or unsupported capability;
- not found or stale identifier;
- timeout or network failure;
- upstream server failure; and
- malformed or empty upstream output.

Retry only narrowly understood and bounded cases. For non-idempotent resource
creation, require a high-signal request difference and accept or mitigate the
small risk of an untracked duplicate resource. Never retry authentication,
quota, rate-limit, or validation errors as though they were transient server
failures. Log status, operation, model ID, elapsed time, and character counts,
but not credentials or user content.

## 10. Build the Test Ladder Before the Real Smoke Test

Use four layers:

1. pure tests for message, model, and response translation;
2. a fake Fetch implementation for the complete upstream lifecycle;
3. chunk-fragmented SSE fixtures and error-path tests; and
4. explicit real-account commands for access checks and one-call smoke tests.

The fake lifecycle should cover string identifiers, duplicate model names,
cache behavior, optional settings, cleanup, malformed responses, and retry
rules. The real smoke test should be small, opt-in, and clearly marked as
consuming upstream usage. See [selftest.ts](../scripts/selftest.ts).

## 11. Diagnose Differences, Not Just Failures

When a small smoke test succeeds but a real client fails, compare the request
dimensions before blaming authentication:

- system-prompt and history size;
- message roles and multimodal parts;
- selected model and resolved profile;
- temperature and optional parameters;
- conversation or project configuration; and
- streaming mode.

The first public GPTree incident followed this pattern: account access and a
short smoke prompt succeeded, while a full SillyTavern request received a
generic 500 during conversation creation. The high-signal difference was the
large, structured system prompt. The compatibility retry is regression-tested
without storing a real character card or making a real model call.

## 12. Extraction Target for Future Adapters

A reusable repository can converge on this layout:

~~~text
src/core/
  contract/
  errors/
  streaming/
  catalog/
  security/
src/upstreams/
  service-a/
    auth.ts
    client.ts
    schemas.ts
    mapping.ts
scripts/
  check-auth.ts
  selftest.ts
  smoke.ts
~~~

Adding a service should primarily mean implementing one upstream directory and
its synthetic fixtures. The core routes, local security, error envelope,
stream parser, and test ladder should remain unchanged.

## Adapter Checklist

- [ ] The downstream capability contract is deliberately narrow.
- [ ] Observation used only an authorized account and traffic.
- [ ] The complete upstream lifecycle is documented.
- [ ] Models are discovered and mapped dynamically.
- [ ] Stateful upstream context cannot duplicate client history.
- [ ] Streaming is parsed across arbitrary chunk boundaries.
- [ ] Authentication expiry is distinguishable from bad JSON.
- [ ] Retries are narrow, bounded, and idempotent.
- [ ] Logs and fixtures contain no credentials or user content.
- [ ] Fake lifecycle tests pass without a real account.
- [ ] Real smoke tests are explicit about usage and side effects.
- [ ] Undocumented assumptions and known limitations are public.
