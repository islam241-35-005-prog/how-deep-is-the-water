import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SeverityBadge from '../SeverityBadge.jsx';
import { formatDepth, timeAgo } from '../format.js';
import { api, ApiError } from '../../api/client.js';
import { collectFeatures, registry } from '../../featureRegistry.js';
import App from '../../App.jsx';
import { AuthProvider } from '../../auth/AuthContext.jsx';
import { mockApi } from '../../test/mockApi.js';

describe('SeverityBadge', () => {
  it('renders level, label and color', () => {
    render(<SeverityBadge severity={3} />);
    const badge = screen.getByText('3 · Knee');
    expect(badge).toHaveAttribute('data-severity', '3');
    expect(badge).toHaveStyle({ background: '#fb8c00' });
  });
  it('handles unknown and Bangla', () => {
    render(
      <>
        <SeverityBadge severity={null} />
        <SeverityBadge severity={4} lang="bn" />
      </>,
    );
    expect(screen.getByText('Unknown')).toBeInTheDocument();
    expect(screen.getByText('4 · কোমর')).toBeInTheDocument();
  });
});

describe('format', () => {
  it('formats depth and relative time', () => {
    expect(formatDepth(45.7)).toBe('46 cm (1.5 ft)');
    expect(formatDepth(10)).toBe('10 cm (4 in)');
    expect(formatDepth(null)).toBe('—');
    const now = Date.parse('2026-07-01T12:00:00Z');
    expect(timeAgo('2026-07-01T11:55:00Z', now)).toBe('5 min ago');
    expect(timeAgo('2026-07-01T09:00:00Z', now)).toBe('3 h ago');
    expect(timeAgo('2026-07-01T12:00:00Z', now)).toBe('just now');
  });
});

describe('api client', () => {
  it('sends the coordinator token and query, throws ApiError with details', async () => {
    window.localStorage.setItem('hdw.coordinatorToken', 'jwt');
    const calls = mockApi({ 'GET /api/x': [400, { error: { code: 'BAD_REQUEST', message: 'Validation failed', details: [{ field: 'a', message: 'bad' }] } }] });
    await expect(api('/api/x', { query: { a: 1, b: '', c: undefined } })).rejects.toMatchObject({ status: 400, details: [{ field: 'a', message: 'bad' }] });
    expect(calls[0].headers.Authorization).toBe('Bearer jwt');
    expect(calls[0].query.toString()).toBe('a=1');
  });
  it('uses the volunteer token instead of the coordinator token', async () => {
    window.localStorage.setItem('hdw.coordinatorToken', 'jwt');
    const calls = mockApi({ 'POST /api/y': [200, { ok: true }] });
    await api('/api/y', { method: 'POST', body: {}, reportToken: 'vol' });
    expect(calls[0].headers['X-Report-Token']).toBe('vol');
    expect(calls[0].headers.Authorization).toBeUndefined();
  });
  it('maps network failures', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    const err = await api('/api/z').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.code).toBe('NETWORK');
  });
});

describe('feature registry and App', () => {
  it('collects routes and nav from every feature folder', () => {
    expect(registry.features.map((f) => f.name)).toEqual(['dashboard', 'intake', 'locations', 'volunteers']);
    expect(registry.routes.map((r) => r.path)).toEqual(expect.arrayContaining(['/r/:token', '/reports', '/login', '/volunteers']));
    expect(registry.nav.map((n) => n.path)).toEqual(['/reports', '/review/parsing', '/volunteers']);
  });

  it('applies defaults', () => {
    const { routes } = collectFeatures({ './features/x/index.jsx': { default: { routes: [{ path: '/x', element: null }] } } });
    expect(routes[0]).toMatchObject({ auth: 'coordinator', layout: 'app', feature: 'x' });
  });

  it('redirects / to login when signed out (no dashboard yet)', async () => {
    mockApi({});
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/']}>
          <App />
        </MemoryRouter>
      </AuthProvider>,
    );
    expect(await screen.findByRole('heading', { name: 'Coordinator sign in' })).toBeInTheDocument();
  });

  it('shows a not-found page', async () => {
    mockApi({});
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/nope']}>
          <App />
        </MemoryRouter>
      </AuthProvider>,
    );
    expect(await screen.findByText('Page not found')).toBeInTheDocument();
  });
});
