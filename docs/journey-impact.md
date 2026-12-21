# Plan affected journeys

From a clean repository root with a committed map, run
`node scripts/journey-impact.mjs --base origin/main`. Use the real PR target
for a stack. Inspect the returned merge base, HEAD, risk, selected IDs and
fallback reasons. A plan alone records no test verdict.

Add `--run` after preparing the isolated environment to exercise the selection.
A blocked or failing test exits 1. Invalid input or a dirty checkout exits 2.
Keep the full suite before PR submission as described in AGENTS.md.

Declare shared dependencies under every affected journey's paths. Both sides
of moves count. Unknown paths, map edits and R3/R4 changes select every
mapped journey. This cannot discover undeclared consumers or recover entries
removed from the map. Review map changes against the target revision.
