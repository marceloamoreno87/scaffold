# Local design systems and prototypes

The scaffold provides a workflow for writing a brief, setting a visual direction, defining tokens and themes, building a component catalog, prototyping, and reviewing the result. The design files live in the repository and can be used before choosing an application stack. The generator uses Node.js and visual inspection uses a local browser. The workflow runs without external skills, design services, MCP servers, credentials, npm, or a CDN. Other application generators have their own prerequisites.

## Get started

```text
$design-system Create a visual language from the brief and the product journeys.
$screen-prototype Prototype the journey described in docs/F01-example/spec.md.
$frontend-ui-design Review the prototype and document each issue with evidence.
```

To prepare just the reference files before defining the brand or generating an application, run the following command.

```bash
node scripts/design-system.mjs init docs/design
```

Complete the brief and adjust the visual direction, components, and tokens. Rebuild the stylesheet after editing the source tokens.

```bash
node scripts/design-system.mjs build docs/design
```

Open `docs/design/catalog.html` in a browser to inspect the components. For a local HTTP preview, including in a test browser, run the preview command.

```bash
node scripts/design-system.mjs preview docs
```

The command prints a loopback URL on an available port. Press Ctrl+C to stop it. It serves files from `docs/`, including prototypes. Styles, interaction code, and system fonts are local, so the preview makes no requests to external services. For automated review, use an installed `playwright-cli` and record evidence. If the tool is unavailable, report the visual review as pending even if source generation succeeded.

`init` accepts a new or empty destination. `build` validates the token structure before writing CSS and preserves other documents. Use the starter kit as a sample and develop the actual design from the product brief. Create a design directory only for a project with a UI.

## Workflow and sources of truth

```mermaid
flowchart TD
    B["Brief, audience, and product journeys"] --> D["Visual direction and rules"]
    D --> M["MASTER.md and DESIGN.md"]
    D --> T["Source tokens in tokens.json"]
    T --> C["Generated tokens.css and themes"]
    C --> L["Local component catalog"]
    C --> P["Interactive prototypes"]
    C --> I["Implementation in the chosen stack"]
    L --> R["Visual, responsive, and accessibility review"]
    P --> R
    I --> R
    R --> D
```

| Artifact | Purpose |
|---|---|
| `docs/design/MASTER.md` | Brief, visual direction, decisions, assumptions, and open questions |
| `docs/design/DESIGN.md` | Layout, interaction, responsiveness, and token usage rules |
| `docs/design/tokens.json` | Authoritative editable source of values, aliases, and themes |
| `docs/design/tokens.css` | Generated CSS custom properties |
| `docs/design/COMPONENTS.md` | Component contracts, anatomy, variants, states, and acceptance criteria |
| `docs/design/components.css` and `catalog.html` | Shared styles and a local interactive catalog |
| `docs/FXX-slug/prototype/` | Feature screens, walkthrough, mock data, limitations, and evidence |

Until a feature is defined, use `docs/design/prototypes/<slug>/`. Adjust relative links so prototypes consume the shared styles and tokens. An implementation may generate another representation from the canonical source. Document the transformation and verify equivalence. Keep the source of truth in the repository when using copies of values in tools or screens.

The compiler checks names, missing aliases, cycles, CSS name collisions, and theme key coverage. Contrast, full CSS syntax, and accessibility require additional checks. The JSON format is specific to the scaffold. Use an explicit conversion when integrating tools with a different token format.

## Choose a workflow by objective

The external combinations below served as workflow references. The scaffold's local skills and templates cover the corresponding activities independently of those products.

| Objective | Reference combination | Repository-local workflow |
|---|---|---|
| Develop a design system directly in code | UI UX Pro Max + shadcn/ui + Storybook | `design-system`, tokens, contracts, and the local HTML catalog |
| Rapidly prototype a web UI with AI | Stitch Skills + UI UX Pro Max | `design-system` and `screen-prototype` with editable files |
| Create editable visual components | Penpot AI Kit or Figma MCP | Editable local HTML, CSS, and components. A visual editor requires a chosen integration. |
| Create a distinctive UI | Frontend Design + Impeccable | Product-specific visual direction from the brief and an evidence-based `frontend-ui-design` review |
| Build a consistent SaaS product | UI UX Pro Max + Frontend Design + shadcn/ui + 21st.dev + Impeccable + Storybook | Shared design system, prototyped journeys, components, implementation, and contract evaluation |

## Design responsibilities

- **Design rationale.** Relate audience, context, density, typography, color, content, and interaction to each journey. Record the reasons for the choices.
- **Visual direction.** Use the supplied references to choose a composition and visual language specific to the product.
- **Prototyping.** Demonstrate the main task and relevant states with clearly identified mock data. Show the transition for every action presented as functional.
- **Catalog.** Expose component variants and states, including keyboard interaction, focus, validation, disabled controls, messages, and dialogs where applicable.
- **Review and refinement.** Check token usage, hierarchy, measured contrast, responsive layout, long text, zoom, reduced motion, and accessible interaction. Distinguish confirmed findings from hypotheses and record evidence.

## After choosing the stack

Adapt tokens and contracts to the selected technology. The React and shadcn/ui combination is one possible choice. Local prototyping keeps the application framework open. Storybook or another catalog tool can be introduced with stories and tests for the defined states. Choose those tools during the foundation milestone.

The scaffold leaves global installations, `npx skills add`, Impeccable installation, personal MCP configuration, and Stitch/Figma/Penpot connections to the operator. When an external integration is requested, preserve the canonical tokens, document the synchronization direction, check for drift, and keep local artifacts usable. Store credentials in the environment.

## Delivery evidence

Record the paths, design direction, tokens and themes, demonstrated screens and states, limits of the mocks, and checks actually performed. Review the UI in narrow and wide viewports and in the supported themes. Store screenshots and the walkthrough alongside the feature. Assess the functional contract separately and list outstanding interaction, contrast, or integration issues.
