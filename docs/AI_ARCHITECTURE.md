# Svach AI HQ — AI Architecture (Phase 1)

## Core Rule

> OOA may analyze, recommend, and prepare actions. OOA must never execute
> business-impacting actions without explicit Owner approval.

(`DECISION_LOG.md` §5, verbatim.) Every design choice below exists to make this rule
true in practice, not just in policy.

---

## Two AI Surfaces

HQ's runtime AI splits into two distinct surfaces with different risk profiles. Don't
conflate them — they're built differently on purpose.

| | AI-Assist (per-module) | OOA (cross-module) |
|---|---|---|
| Runs where | Inside HQ — a Supabase Edge Function | HQ's Action Queue; no reasoning engine runs today (`DECISION_LOG.md` §10) |
| Triggered by | A human, in the moment (e.g. "draft this email") | HQ's own functions, when something needs the Owner |
| Output | A draft — always reviewed/edited before use | A recommendation in the Action Queue |
| Can it act on its own? | No — never sends, never saves without the human doing so | No — only after Approve (see Core Rule) |
| Where it shows up | Lead/Client/Knowledge detail pages (`INFORMATION_ARCHITECTURE.md` §3–5) | Dashboard (`INFORMATION_ARCHITECTURE.md` §2) |

HQ builds and owns both. For OOA that means displaying recommendations, capturing the
Owner's approve/dismiss decision, executing on approval, and recording the result.

---

## Provider Abstraction Layer

Per `DECISION_LOG.md` §7, the runtime LLM provider isn't chosen yet, and no
implementation decision should depend on which one it ends up being. Concretely, that
means one interface, implemented once per provider:

```
AIProvider {
  complete(systemPrompt, userPrompt, context) → { text, tokensUsed }
}

AnthropicProvider implements AIProvider   // not built until a provider is chosen
OpenAIProvider implements AIProvider      // not built until a provider is chosen
```

**Scope: AI-assist only.** Every AI-assist action goes through this interface, never a
provider SDK directly — swapping providers later means writing one new class and
flipping a config value, not touching any Edge Function, prompt template, or UI code.
This is also why the schema doesn't have a `llm_provider` column baked into business
tables (`audit_logs.metadata` can carry which provider handled a given call, for
observability, without the schema depending on it).

---

## Security: AI Calls Are Server-Side Only

HQ is a Vite SPA (`Claude.md.txt`) — there is no server rendering the page, which means
**no LLM API key can ever ship in the client bundle.** Every AI call — AI-assist or
OOA — routes through a Supabase Edge Function, never directly from the browser:

```
Browser → Supabase Edge Function → AIProvider → LLM API
              (holds the key)
```

This isn't optional hardening; it's the only place the key can safely live given the
chosen stack. Edge Functions also verify the caller's Supabase auth session before
doing anything, so an unauthenticated request can't spend API credits.

---

## AI-Assist Architecture

One generic Edge Function, `ai-assist`, parameterized by `task_type` — not one function
per feature. Reasoning: drafting an outreach email, summarizing a call, and drafting a
follow-up message are the same shape (fetch entity → fetch context → prompt → return
draft), just different prompt templates. One function with a template map is less to
maintain than four nearly-identical ones, and a fifth AI-assist feature later is a new
template, not a new function.

**Flow:**
1. Client calls `ai-assist` with `{task_type, entity_type, entity_id}` (e.g.
   `task_type: "draft_outreach_email", entity_type: "lead", entity_id: "..."`).
2. Edge Function verifies the session, then fetches the entity record and its
   `activities` timeline (`DATABASE_SCHEMA.md`) using service-role access.
3. Fetches relevant Knowledge context — see below.
4. Builds the prompt from the `task_type`'s template, calls `AIProvider.complete()`.
5. Returns the draft text to the client. **Nothing is sent, saved, or executed** — the
   human edits and explicitly sends/saves from the UI.
6. Writes one row to `audit_logs` (`actor_type: "agent"`, e.g.
   `action: "ai_assist.email_drafted"`) — not because drafting is business-impacting,
   but because "monitor every AI agent" (`DECISION_LOG.md` §5) needs something to
   monitor even here: latency, failure rate, and usage all become visible this way.

## Knowledge Integration

Per `DECISION_LOG.md` §4, every module and agent can draw on Knowledge. For Phase 1,
that's **simple, not semantic**: the `ai-assist` function matches the current
`task_type`/entity against `knowledge_documents.category` and `.tags`
(`DATABASE_SCHEMA.md`) and includes any matches' content in the prompt context — e.g.
drafting a Sales email pulls documents tagged "sales playbook." No embeddings/vector
search in Phase 1, consistent with `INFORMATION_ARCHITECTURE.md` §3.1's retrieval
scope — this can be upgraded to semantic search later behind the same interface
without changing how AI-assist or OOA call it.

---

## OOA Architecture

There is no OOA reasoning engine at present (`DECISION_LOG.md` §10). This section
covers how recommendations reach the Owner and how a decision is carried out.

### System Health lens
Mostly **n8n-native, not LLM-based**, and structurally unchanged from the original
design. n8n already knows when its own workflows succeed, fail, or retry — it reports
that via a webhook into `ooa_system_health_events` (`DATABASE_SCHEMA.md`) on every run.
No AI call is needed to know a workflow failed; the Dashboard's System Health panel is
close to a direct read of this table.

### Business Insights lens
Recommendations are rows in `ooa_recommendations`, raised by HQ's own functions
(`source: "system"`) when something needs the Owner's decision.

### Approve-to-execute flow
1. User clicks **Approve** on a card in the Action Queue.
2. Client calls the `ooa-execute-action` Edge Function with the recommendation `id`.
3. The function marks it approved only if it is still `pending` (no double execution if
   two tabs are open), then runs the action named in `suggested_action`.
4. The approval and the result are written to `audit_logs`.

### Dismiss
`status = dismissed`, `resolved_by`, `resolved_at`, one `audit_logs` row.

---

## Guardrails & Failure Handling

- **LLM failures are visible, not silent.** A timed-out or errored `AIProvider` call
  returns a clear error to the client ("Draft failed, try again") rather than an empty
  or partial draft presented as complete.
- **Prompt-injection surface is real but contained.** Lead notes, client activity, and
  Knowledge documents are user-authored content that ends up inside prompts. The
  mitigation isn't trying to sanitize every input — it's structural: AI-assist output
  is always a human-reviewed draft, and OOA's suggested actions always require
  human Approve. Even a manipulated prompt can't skip either checkpoint, because
  nothing in this architecture lets an AI-generated action execute without one.
- **Every AI call is logged** (`audit_logs`), so a bad draft or a bad recommendation is
  traceable to exactly which call produced it — provider, prompt template, and input
  entity.

## Open Items

- **LLM provider** — **resolved: Gemini (Google)** (`DECISION_LOG.md` §7). Being built
  now: `GeminiProvider` class + the `ai-assist` Edge Function, with `GEMINI_API_KEY` as
  the one new secret. The adapter pattern above means swapping providers later is still
  just a new class, not a UI/prompt-template rewrite.
- **Cost/rate-limit policy** — not addressed here; V1 is single-user, so usage is
  naturally bounded. Worth a real answer now that a provider (and its pricing) is known.
