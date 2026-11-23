---
name: screen-prototype
description: Create or review navigable screen and journey prototypes with simulated data and local design tokens while keeping the application stack open.
---

# Prototype screens and journeys

Read the [design guide](../../../docs/design-workflow.md), the requirements or screen specification, and the design in `docs/design/`. Use `design-system` if there is no design yet. Clarify any decision that changes the journey while preparing the parts that can proceed independently.

1. Identify the actor, goal, primary action, information needed, inputs, outputs, and transitions. Fill in the [journey outline](references/journey-template.md). Identify confirmed rules, assumptions, real behavior, and simulation boundaries.
2. Before choosing a stack, use local HTML, CSS, and JavaScript from the [screen template](templates/screen.html). It works without a framework, CDN, remote font, or installation. Once a stack is chosen, use it when integration is part of the authorized scope.
3. Save the prototype next to its feature in `docs/FXX-slug/prototype/`. Without a defined feature, use `docs/design/prototypes/<slug>/`. Adjust relative links to the canonical `tokens.css` and `components.css` rather than copying token values into screens.
4. Adapt the hierarchy, navigation, content, and layout to the brief. Make the main actions navigable and demonstrate the relevant loading, empty, error, success, validation, and unavailable states. Label the local simulated data. Explain what each action demonstrates and identify any unimplemented integrations.
5. Serve local files with `node scripts/design-system.mjs preview docs` and stop the preview when finished. With `playwright-cli` available, check the primary journey, keyboard, focus, dialogs, relevant themes, long text, and narrow and wide viewports. Inspect screenshots. Use `frontend-ui-design` to review the visuals, tokens, and component contracts. If browser tools are unavailable, deliver the local sources and record the pending checks.
6. Deliver editable sources, the journey outline, simulation limits, and evidence next to the feature. When handing the design over for implementation, link screens and states to the existing components, tokens, and acceptance criteria. Functional acceptance requires separate execution against the product.

The template provides an editable starting point. Derive business rules and composition from each product. External integrations require a request and token synchronization. The local workflow needs no external installation.
