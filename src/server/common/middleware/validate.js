/**
 * Validates and REPLACES the request part with the parsed value, so handlers only ever see
 * known fields. Pass `.strict()` schemas to reject unknown keys (mass-assignment defence).
 * @param {"body" | "query" | "params"} source
 * @param {import("zod").ZodTypeAny} schema
 */
export function validate(source, schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req[source]);
    if (!parsed.success) return next(parsed.error);
    // Express 5 makes req.query a getter, so define the property explicitly.
    Object.defineProperty(req, source, {
      value: parsed.data,
      writable: true,
      configurable: true,
      enumerable: true,
    });
    next();
  };
}
