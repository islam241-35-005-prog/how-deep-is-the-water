/**
 * Small fetch wrapper used by every feature. Errors are thrown as ApiError with the server's
 * { error: { code, message, details } } body (server/src/shared/errors.js).
 */
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details || [];
  }
}

const TOKEN_KEY = 'hdw.coordinatorToken';

export const tokenStore = {
  get() {
    try {
      return window.localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      if (token) window.localStorage.setItem(TOKEN_KEY, token);
      else window.localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* storage unavailable (private mode) - session simply won't persist */
    }
  },
};

/**
 * @param {string} path - e.g. '/api/reports'
 * @param {object} [opts]
 * @param {string} [opts.method]
 * @param {object} [opts.body]
 * @param {Record<string,string|number|undefined>} [opts.query]
 * @param {string} [opts.reportToken] - volunteer personal-link token (X-Report-Token)
 * @param {boolean} [opts.auth=true] - send the coordinator token if we have one
 * @param {AbortSignal} [opts.signal]
 */
export async function api(path, { method = 'GET', body, query, reportToken, auth = true, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (reportToken) headers['X-Report-Token'] = reportToken;
  const coordinatorToken = auth && !reportToken ? tokenStore.get() : null;
  if (coordinatorToken) headers.Authorization = `Bearer ${coordinatorToken}`;

  let url = path;
  if (query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    const s = qs.toString();
    if (s) url += `?${s}`;
  }

  let res;
  try {
    res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError(0, 'NETWORK', 'No connection. Check your internet and try again.');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error || {};
    throw new ApiError(res.status, e.code || 'HTTP_ERROR', e.message || `Request failed (${res.status})`, e.details);
  }
  return data;
}

/** First field-level message for a given field, for showing next to inputs. */
export function fieldError(err, field) {
  return err?.details?.find((d) => d.field === field)?.message || null;
}
