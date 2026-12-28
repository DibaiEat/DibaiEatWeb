/**
 * Tiny chainable fake of the Supabase query builder. Awaiting a chain calls `respond(state)`
 * with { table, op, filters, payload, single }, so tests can assert on what the API tried to do
 * and decide the result (including RLS-style errors).
 */
export function fakeDb(respond = () => ({ data: [], error: null })) {
  const log = [];
  const from = (table) => {
    const state = { table, op: "select", filters: [], payload: null, single: null };
    const builder = {
      select: () => builder,
      insert: (payload) => ((state.op = "insert"), (state.payload = payload), builder),
      update: (payload) => ((state.op = "update"), (state.payload = payload), builder),
      delete: () => ((state.op = "delete"), builder),
      upsert: (payload) => ((state.op = "upsert"), (state.payload = payload), builder),
      eq: (col, val) => (state.filters.push([col, val]), builder),
      neq: (col, val) => (state.filters.push([`${col}!=`, val]), builder),
      not: (col, op, val) => (state.filters.push([`${col} not ${op}`, val]), builder),
      is: (col, val) => (state.filters.push([`${col} is`, val]), builder),
      in: (col, val) => (state.filters.push([col, val]), builder),
      gte: (col, val) => (state.filters.push([`${col}>=`, val]), builder),
      lte: (col, val) => (state.filters.push([`${col}<=`, val]), builder),
      lt: (col, val) => (state.filters.push([`${col}<`, val]), builder),
      gt: (col, val) => (state.filters.push([`${col}>`, val]), builder),
      ilike: (col, val) => (state.filters.push([`${col} ilike`, val]), builder),
      contains: (col, val) => (state.filters.push([`${col} contains`, val]), builder),
      or: (expr) => (state.filters.push(["or", expr]), builder),
      order: () => builder,
      range: () => builder,
      limit: () => builder,
      maybeSingle: () => ((state.single = "maybe"), builder),
      single: () => ((state.single = "one"), builder),
      then: (resolve, reject) => {
        log.push(state);
        return Promise.resolve(respond(state)).then(resolve, reject);
      },
    };
    return builder;
  };
  return { from, log, rpc: async () => ({ data: [], error: null }) };
}
