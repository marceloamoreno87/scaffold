---
name: design-system
description: Create or evolve a local design system with a brief, visual direction, tokens, themes, components, and a catalog while keeping the application stack open.
---

# Local design system

Use this workflow to define a visual language and component contracts. The [design guide](../../../docs/design-workflow.md) describes the full process. All required resources ship with the project. Commercial tools and third-party skills mentioned in the guide are optional references.

1. Read the requirements, user journeys, and existing design. Identify the audience, context, priority actions, content, constraints, and visual references. Make assumptions that affect the direction explicit and preserve the user's existing choices.
2. For a new design, run `node scripts/design-system.mjs init docs/design`. The command preserves nonempty destinations. For an existing design, edit the relevant files while retaining its history and decisions. Adapt the sample values to the brief.
3. Fill in [MASTER.md](templates/MASTER.md) with the brief, creative direction, and decisions. Distinguish proposed alternatives from choices the team has made. Select a visual style and stack appropriate to this product.
4. Keep [tokens.json](templates/tokens.json) as the source of token values. Define base tokens, semantic aliases, and themes. Explain how to use them in [DESIGN.md](templates/DESIGN.md). Run `node scripts/design-system.mjs build docs/design`. Derive the CSS and stack-specific adapters from this source.
5. Define component contracts in [COMPONENTS.md](templates/COMPONENTS.md). Update the [catalog](templates/catalog.html) and its [local styles](templates/components.css) with the variants, states, and interactions the product needs. Use local fonts and assets. Add component libraries after an explicit stack decision.
6. Run `node scripts/design-system.mjs preview docs` and open the reported local URL to review the catalog and prototypes with `playwright-cli` when available. Stop the preview when finished. Build the tokens before review. Check themes, keyboard navigation, focus, measured contrast, long text, and narrow and wide layouts. Use `frontend-ui-design` for visual review and report evidence and outstanding checks.

Deliver the file paths, decisions, assumptions, components, commands run, and limitations. Generating and validating the HTML/CSS kit requires Node.js. It works without npm, a CDN, an MCP, credentials, or a remote service. Browser verification requires a local browser. Use `screen-prototype` to exercise journeys across screens.
