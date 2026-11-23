# Design guidelines

## Tokens and themes

Edit values in `tokens.json`. Group base tokens and define semantic aliases in the themes. The local format uses `version: 1`, `defaultTheme`, `tokens`, and `themes`. Keys use kebab-case and references use `{group.name}`. Every theme defines the same semantic keys. Check compatibility explicitly when exchanging data with other tools.

From the project root, generate `tokens.css` with `node scripts/design-system.mjs build docs/design`. Adjust the directory to suit your project. Regenerating the CSS replaces manual edits. The compiler checks aliases, cycles, naming collisions, and theme structure. Review visual quality, contrast, and suitability in the browser.

The catalog, prototypes, and application share one source. Consume CSS variables or generate a local adapter from the JSON for the selected stack. Record its command and verify equivalence. Configure libraries to use the existing tokens and palette.

## Layout

Define hierarchy, spacing, density, line length, alignment, and navigation around the user journeys. Use tokens for visual values and document exceptions. Structural dimensions such as `100%` and `1fr` can stay in the layout. System fonts are available by default. Custom fonts and images require local files and appropriate licenses.

## Responsive behavior

Change the layout where content stops fitting. Check narrow and wide viewports, long text, zoom, and orientation where relevant. Record the actual sizes reviewed. Preserve reading order and access to actions.

## Interaction and accessibility

Use semantic elements, associated labels, visible focus, and keyboard support. Define error, loading, empty, and success states and communicate them in text as well as color. Respect reduced-motion preferences and provide usable touch targets. Measure contrast for the actual foreground and background pairs in each theme and document the method and results.

## Updating the system

Regenerate styles after token changes and review the affected screens in each relevant theme. Distinguish a proposal, a working prototype, and an implemented component. When an external integration is requested, verify that its token import or export preserves the source values.
