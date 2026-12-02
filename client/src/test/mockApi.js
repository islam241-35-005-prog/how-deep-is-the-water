import { vi } from 'vitest';

/**
 * Stubs global fetch with a route table.
 *   const calls = mockApi({ 'POST /api/reports': (body, req) => [201, { report }] , 'GET /api/areas': [404, {...}] });
 * A handler is either [status, json] or a function returning [status, json].
 * Unmatched routes return 404. Returns the list of recorded calls.
 */
export function mockApi(routes) {
  const calls = [];
  const fetchMock = vi.fn(async (url, init = {}) => {
    const method = init.method || 'GET';
    const [path, qs] = String(url).split('?');
    const body = init.body ? JSON.parse(init.body) : undefined;
    const call = { method, path, query: new URLSearchParams(qs || ''), body, headers: init.headers || {} };
    calls.push(call);
    const handler = routes[`${method} ${path}`];
    let [status, json] = [404, { error: { code: 'NOT_FOUND', message: 'Not found' } }];
    if (handler) [status, json] = typeof handler === 'function' ? handler(body, call) : handler;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => json,
    };
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

export const parsedKnee = {
  depthCm: 45,
  depthMinCm: 40,
  depthMaxCm: 55,
  severity: 3,
  passability: 'difficult',
  isClosed: false,
  confidence: 0.85,
  rule: 'body:knee',
  status: 'parsed',
  explanation: 'Read "knee" as ≈ 45 cm',
};

export function report(overrides = {}) {
  return {
    id: 1,
    volunteerId: 1,
    volunteerName: 'Rahim',
    rawText: 'Knee deep near the school',
    locationText: null,
    lat: null,
    lng: null,
    observedAt: '2026-07-01T10:00:00.000Z',
    submittedAt: '2026-07-01T10:00:00.000Z',
    depthCm: 45,
    depthMinCm: 40,
    depthMaxCm: 55,
    severity: 3,
    passability: 'difficult',
    isClosed: false,
    parseConfidence: 0.85,
    parseRule: 'body:knee',
    parseStatus: 'parsed',
    locationId: 10,
    locationName: 'School',
    locationConfidence: 0.9,
    locationStatus: 'resolved',
    deletedAt: null,
    ...overrides,
  };
}
