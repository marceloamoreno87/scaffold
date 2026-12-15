#!/usr/bin/env node
// Stable entry point for contracts and evaluations. The gates live in scaffold.config.json.
process.argv.splice(2, 0, 'gates');
await import('./project.mjs');
