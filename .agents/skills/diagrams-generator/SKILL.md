---
name: diagrams-generator
description: Generate C4 or Mermaid diagrams from a feature specification or architecture document using the scaffold’s local procedures.
---

# Generate diagrams

Use `$diagrams-generator c4|mermaid <document> [folder] [--no-images]`.

- For C4, read [c4-generate](references/upstream/commands/c4-generate.md) and [c4-diagram-generator](references/upstream/agents/c4-diagram-generator.md).
- For Mermaid, read [mermaid-generate](references/upstream/commands/mermaid-generate.md) and [mermaid-diagram-generator](references/upstream/agents/mermaid-diagram-generator.md).

Treat the provided `spec.md` or architecture document as the feature design document (FDD) mentioned in the reference. Run the procedure sequentially in the current Codex session by default. Use agents only when authorized in the current request.

Generate levels or views supported by the source. Preserve the `.puml` or `.mmd` source and the accompanying analysis. When the procedure calls for separate files, link to the diagram source from the analysis. Check syntax and links. Render images when the request or operation calls for them and the renderer is available. Report the files created, the images actually rendered and the reasons for any omitted levels.
