# ADR-0052: Realistic, human-like avatars are in scope; cartoon stays supported

- Status: Accepted (VIK-159). Supersedes [ADR-0005](0005-cartoon-first-avatars-no-human-mimicry.md).
- Date: 2026-12-25
- Deciders: Jian

## Context

ADR-0005 (2026-10-07) made cartoon-first a deliberate choice and called photorealism and human mimicry non-goals, because the cute look was the project's identity and a realistic option risked the uncanny valley and per-stream GPU cost. That was right for the MVP, and the cartoon avatars, the poker table and the doodle idea all stand on it.

Jian now wants an AI podcast (a separate project, `~/projects/agent-tools/ai-podcast`) with an invented expert guest who looks like a real person: full body, seated, with arms and legs, first recorded and later live. A cartoon cannot be that guest, and the speech, timing, phoneme and protocol layers Vikaki already has are what the podcast needs under it.

## Decision

1. **Realistic, human-like avatars are in scope.** ADR-0005 is superseded. Photoreal and neural renderers, hosted or self-hosted, may be added.
2. **Cartoon stays supported and stays the default** for the demo, the poker table and the extension. Nothing existing is removed.
3. **Renderers stay behind the `AvatarRenderer` interface** ([ADR-0008](0008-allow-2d-renderers-alongside-vrm.md)). A realistic renderer is another implementation, or a separate consumer of the WebSocket protocol, not a rewrite of lip sync or behaviour.
4. **Which technology is not decided here.** Realistic 3D in the browser, a hosted real-time avatar service and a self-hosted neural renderer differ in cost, latency, licence and how human they look. A spike compares them on the same audio before an ADR picks one.
5. **Disclosure.** An avatar that looks like a real person is meant to be seen as AI. Vikaki's docs and examples say so; the podcast labels its guest as AI. Vikaki does not ship features for imitating a real, named person's face or voice.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Keep ADR-0005; build realism only in the podcast repo | Loses the shared speech, timing and protocol layers' direction and splits the avatar work across two repos; Jian chose to extend Vikaki |
| Edit ADR-0005 in place | Loses the record of why cartoon came first; ADRs are superseded, not rewritten |
| Choose the renderer now | Unproven: realism, latency and licence differ widely and none has been tried on our audio |

## Consequences

- CLAUDE.md, CONTRIBUTING.md, PLAN.md and QUESTIONS.md stop forbidding realism; ADR-0005 is marked superseded.
- Per-stream GPU or per-minute vendor cost may enter the project; any paid compute needs Jian's OK first (as for Chatterbox).
- ADR-0002's and ADR-0008's rejections of neural talking heads and hosted avatars no longer rest on a non-goal, only on cost and fit; the spike decides.
- Next: a renderer spike (card to follow), then an ADR choosing the realistic path.
