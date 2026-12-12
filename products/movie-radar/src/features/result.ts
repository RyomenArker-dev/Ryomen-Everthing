export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string; fields?: Record<string, string> };

export const initialState = { ok: true } as ActionResult;

export function fail(error: string, fields?: Record<string, string>): ActionResult<never> {
  return { ok: false, error, fields };
}
export function done<T>(message?: string, data?: T): ActionResult<T> {
  return { ok: true, message, data };
}
