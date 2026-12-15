import assert from 'node:assert/strict';
import { validateFeatureCompletion } from './completion.mjs';

const states = new Set(['pending', 'implementing', 'implemented', 'done', 'fail', 'pr-blocked', 'removed']);

function timestamp(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value) && Number.isFinite(Date.parse(value));
}

export function validateProgress(progress, root) {
  assert.equal(progress.schema_version, 1);
  assert.equal(progress.prd_path, 'docs/PRD.md');
  assert.ok(timestamp(progress.generated_at), 'invalid generated_at');
  assert.ok(progress.features && !Array.isArray(progress.features));
  const entries = Object.entries(progress.features);
  for (const [id, feature] of entries) {
    assert.match(id, /^F\d{2,}$/);
    assert.ok(states.has(feature.status), `Invalid status: ${id}`);
    assert.ok(typeof feature.name === 'string' && feature.name.trim(), `${id}: name is required`);
    assert.ok([1, 2, 3].includes(feature.priority), `${id}: invalid priority`);
    assert.ok(Number.isInteger(feature.wave) && feature.wave >= 1, `${id}: invalid wave`);
    assert.ok(Number.isInteger(feature.cycles) && feature.cycles >= 0, `Invalid cycle count: ${id}`);
    assert.ok(Array.isArray(feature.dependencies), `Invalid dependencies: ${id}`);
    for (const dependency of feature.dependencies) {
      assert.ok(dependency !== id && dependency in progress.features, `Invalid dependency: ${id} -> ${dependency}`);
    }
    assert.ok(timestamp(feature.updated_at), `${id}: invalid updated_at`);
    assert.ok(feature.started_at === null || timestamp(feature.started_at), `${id}: invalid started_at`);
    if (['fail', 'pr-blocked'].includes(feature.status)) {
      assert.ok(typeof feature.failure_reason === 'string' && feature.failure_reason.length > 0 && feature.failure_reason.length <= 200,
        `${id}: failure_reason is required and must not exceed 200 characters`);
    } else if (feature.status !== 'removed') {
      assert.ok(feature.failure_reason == null, `${id}: failure_reason must be null`);
    }
    if (feature.status === 'done') validateFeatureCompletion(root, id, feature);
    else assert.ok(feature.completed_at === null, `${id}: completed_at must be null unless status is done`);
  }

  const visiting = new Set();
  const visited = new Set();
  function visit(id) {
    assert.ok(!visiting.has(id), `Dependency cycle includes ${id}`);
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of progress.features[id].dependencies) visit(dependency);
    visiting.delete(id);
    visited.add(id);
    const dependencies = progress.features[id].dependencies;
    const expectedWave = dependencies.length ? Math.max(...dependencies.map((dependency) => progress.features[dependency].wave)) + 1 : 1;
    assert.equal(progress.features[id].wave, expectedWave, `${id}: wave does not match dependencies`);
  }
  for (const id of Object.keys(progress.features)) visit(id);
  return entries.length;
}
