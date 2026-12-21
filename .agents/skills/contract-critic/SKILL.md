---
name: contract-critic
description: Check a feature contract against its PRD for missing requirements, ambiguity and failure cases before implementation.
---

# Review a feature contract

Read the feature's PRD entry, dependencies, spec, plan and contract. Work read-only.
Run `node scripts/critique-contract.mjs docs/FXX-slug/contract.md` with the actual path.
Treat missing inputs and structural errors as blockers. A clean structural check
still requires the following review.

1. Start from the in-scope PRD acceptance criteria. Match each to a manifest row
   and an item whose observable result actually proves it. Flag missing or
   contradictory outcomes and unsupported scope additions.
2. Try to construct a failing implementation that would satisfy every listed item.
   Consider relevant boundaries, denied access, partial failure, concurrent writes,
   retries and existing clients. For a retryable payment, a success response alone
   cannot rule out a duplicate charge. Check the resulting charge count.
3. Flag unclear outcomes as questions. Cite the source and item, give the smallest
   counterexample and propose a measurable assertion. Do not invent business rules
   or block on unrelated cases.
4. Return READY or BLOCKED with findings and residual risks. Route changes through
   spec-writer and repeat the review on revised inputs. Do not change progress,
   approve a release or claim that the implementation passed.
