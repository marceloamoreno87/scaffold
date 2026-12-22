function amounts(value, positive = false) {
  const { tokens, micros } = value ?? {};
  if (![tokens, micros].every(n => Number.isSafeInteger(n) && n >= Number(positive))) {
    throw new Error('Expected integer tokens and cost in micro-units');
  }
  return { tokens, micros };
}

// A coordinator-local ledger. Reserve synchronously before any worker starts.
export function waveBudget({ limit, ceiling, usage }) {
  if (typeof ceiling !== 'function' || typeof usage !== 'function') throw new Error('Missing metering policy');
  let available = amounts(limit);
  let blocked = false;
  return {
    status: () => ({ available: { ...available }, blocked }),
    reserve(batch) {
      if (blocked) return null;
      const entries = batch.map(task => ({ id: task.id, cap: amounts(ceiling(task.id), true) }));
      const remaining = { ...available };
      for (const { cap } of entries) {
        remaining.tokens -= cap.tokens;
        remaining.micros -= cap.micros;
        if (remaining.tokens < 0 || remaining.micros < 0) return null;
      }
      available = remaining;
      let settled = false;
      return async () => {
        if (settled) throw new Error('Reservation already settled');
        settled = true;
        const results = await Promise.allSettled(entries.map(async ({ id, cap }) => {
          const used = amounts(await usage(id));
          if (used.tokens > cap.tokens || used.micros > cap.micros) throw new Error('Overrun');
          return { tokens: cap.tokens - used.tokens, micros: cap.micros - used.micros };
        }));
        if (results.some(r => r.status !== 'fulfilled')) blocked = true;
        if (blocked) return false;
        for (const { value } of results) {
          available.tokens += value.tokens;
          available.micros += value.micros;
        }
        return true;
      };
    },
  };
}
