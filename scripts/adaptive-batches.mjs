// Split only within a planned batch. Resumption after yield means that
// workers, integration and evidence verification all succeeded.
export async function* adaptiveBatches(batches, limit, policy, clock = () => performance.now()) {
  if (policy === undefined) {
    yield* batches;
    return;
  }
  const { initial = 1, targetMs, pressure } = policy;
  if (!Number.isSafeInteger(initial) || initial < 1 || initial > limit
      || !Number.isSafeInteger(targetMs) || targetMs < 1 || typeof pressure !== 'function') {
    throw new Error('Invalid adaptive concurrency policy');
  }
  let width = initial;
  let previous = null;
  for (const batch of batches) {
    let offset = 0;
    while (offset < batch.length) {
      const signal = await pressure({ width, limit, previous: previous && { ...previous } });
      if (signal === 'pause') {
        yield null;
        return;
      }
      if (!['busy', 'healthy'].includes(signal)) throw new Error('Unknown capacity signal');
      if (signal === 'busy' || previous?.elapsedMs > targetMs) {
        width = Math.max(1, Math.floor(width / 2));
      } else if (previous?.size === width) {
        width = Math.min(limit, width + 1);
      }
      const ids = batch.slice(offset, offset + width);
      offset += ids.length;
      const start = clock();
      yield ids;
      previous = { size: ids.length, elapsedMs: clock() - start };
    }
  }
}
