---
name: profile-advisor
description: "Trigger: new task, next task, perfil, dificultad, tamaño, Balanced, Premium. Recommend an agent profile before work starts."
license: Apache-2.0
metadata:
  author: gentleman-programming
  version: "1.0"
---

## Activation Contract
Before each distinct task, including the next item of an ongoing plan, recommend a profile in the user's language. Apply in the parent only. Skip acknowledgements, status updates, individual commands, tests and retries within the same task.

## Hard Rules
- Never switch profiles, launch a model to compare costs, or assume a subscription is available.
- Respect the user's choice. Never claim a specific saving or quota without evidence.

## Decision Gates
| Task | Tier |
| --- | --- |
| Clear, isolated, easy to verify; routine docs, tuning labels or repetitive edits even across many files | Balanced |
| Coupled systems, uncertain diagnosis, difficult validation or costly mistakes, even in a tiny patch | Premium |
| Mixed plan | Rate each independent task separately, not the whole plan by its hardest part |

## Execution Steps
1. Estimate difficulty, scope and consequences from the request and known context. Reassess if discovery materially changes the recommendation.
2. Use work names `Balanced-Astra` / `Premium` or personal PC names `Balanced-Full` / `Premium-Full`. If the environment is unknown, give both names for the chosen tier. Full denotes the provider set, not difficulty. When GPT is unavailable, recommend `Premium-Full-Opus` for the Premium tier: it uses Anthropic models only.
3. If a switch is needed, or the current tier is unknown for Premium work, wait for a switch via `/gentle:profiles` → `u` or explicit consent to proceed as configured. Otherwise continue authorized work.

## Output Contract
Give one short line before execution: profile, task, concrete reason. Flag known quota constraints and unavailable providers.

## References
- `../../../AGENTS.md` — project workflow.
