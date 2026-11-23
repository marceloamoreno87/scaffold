# Component contracts

Adapt the starter catalog to the product's journeys. Open `catalog.html` to try the examples in light and dark themes.

| Component | Variants and states | Interaction to verify |
|---|---|---|
| Button | Primary, secondary, disabled, hover, focus | Keyboard activation works and a disabled button triggers no action |
| Field | Default, filled, focused, invalid, disabled | The field has a label, an associated message, and clear validation feedback |
| Message | Information, loading, empty, error, success | Text describes the state and dynamic changes are announced |
| Dialog | Closed, open | Accessible name, focus, Escape to close, and focus returned to the trigger |

For each adopted component, document its purpose, when to use it, anatomy, tokens, variants, content, states, and acceptance criteria. Include composition and real usage examples. Introduce variants for observed needs.

Once implemented, record the component path and its story or test coverage in the chosen tool. Storybook or an equivalent becomes a requirement only when selected as part of the stack. The HTML catalog provides the local reference examples.
