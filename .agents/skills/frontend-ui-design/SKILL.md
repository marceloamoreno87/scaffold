---
name: frontend-ui-design
description: Evaluate a project interface using visual evidence for design, originality, polish, and usability.
---

Read the [criteria](references/criteria.md) and any project design in `docs/design/`. Use `playwright-cli` to observe the screen and collect evidence. Use `design-system` to create or evolve the design, and `screen-prototype` for simulated journeys. Check the UI against the canonical `tokens.json`, component contracts, and defined states. Record discrepancies and measured contrast for the themes and viewports examined. Accessibility and functional acceptance need evidence beyond an aesthetic score.

For a design critique, score design, originality, polish, and functionality from 1 to 10, with concrete examples. Weight design and originality at 2 each, and polish and functionality at 1 each. Report the weighted average and actionable issues, including responsiveness, contrast, clipping, and overlays.

When asked to match a visual reference, compare screenshots taken with the same state, viewport, scale, theme, data, and loaded fonts. Preserve the reference image and report differences by region. If pixel equality is required, use an image comparison tool with the agreed dimensions and tolerance and report the number of differing pixels. For visual inspection alone, identify the method and states examined.

If the project design has yet to be defined, report that limitation and assess only observable criteria. A contract PASS requires an observable criterion.
