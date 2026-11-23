# Generate C4 diagrams

Use `$diagrams-generator c4 <document.md> [folder] [--no-images]`.

The default destination is `docs/c4`. Read the document and run the phases in [c4-diagram-generator](../agents/c4-diagram-generator.md) in the current session. A specification or architecture document can provide the context called an FDD in the procedure.

Create separate `.puml` files for the levels supported by the source. Write the analysis in a Markdown file linking to the PlantUML source. Use English labels and explain omitted levels.

With `--no-images`, deliver the sources and analysis. Otherwise, render PNGs with an available local renderer and try correcting syntax errors up to three times per file. If the tool is unavailable, deliver the sources and record rendering as pending. Tool installation requires its own authorization.

Check consistency, syntax and deliverables. Report the output language, levels generated or omitted, files and actual rendering results.
