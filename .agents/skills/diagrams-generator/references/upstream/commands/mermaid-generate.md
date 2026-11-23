# Generate Mermaid diagrams

Use `$diagrams-generator mermaid <document.md> [folder] [--no-images]`.

The default destination is `docs/mermaid`. Read the entire source and apply [mermaid-diagram-generator](../agents/mermaid-diagram-generator.md) in the current session. Select diagrams that clarify core flows, difficult behavior, architectural decisions, contracts or relationships.

Write `{feature}-diagrams.md` with the analysis and diagrams. Preserve separate `.mmd` sources when needed for validation or rendering. Use English headings and labels and preserve technical terms. Let the source material determine the number of diagrams.

Validate syntax and consistency with the source. Remove redundant or unsupported elements. Render images only when requested and a renderer is available. With `--no-images`, deliver only the sources and analysis. Report the files, diagram count, selection rationale and checks performed.
