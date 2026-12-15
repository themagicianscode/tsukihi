import { parseDate, type ISODate } from "../../src/core/index.ts";

/** Test helper: a known-valid date literal. */
export function d(s: string): ISODate {
  const parsed = parseDate(s);
  if (parsed === null) throw new Error(`bad test date ${s}`);
  return parsed;
}
