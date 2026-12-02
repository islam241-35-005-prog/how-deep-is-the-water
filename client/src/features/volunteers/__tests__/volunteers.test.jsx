import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LoginPage from '../pages/LoginPage.jsx';
import VolunteersPage from '../pages/VolunteersPage.jsx';
import { AuthProvider } from '../../../auth/AuthContext.jsx';
import { ToastProvider } from '../../../shared/Toast.jsx';
import { mockApi } from '../../../test/mockApi.js';

const volunteer = (o = {}) => ({ id: 1, name: 'Rahim', phone: '01700000000', homeAreaId: 1, active: true, reportToken: 'tok1', reportLink: '/r/tok1', ...o });

function renderPage(element, path = '/') {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/volunteers" element={element} />
            <Route path="/" element={<p>home page</p>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
}

describe('LoginPage', () => {
  it('signs in and stores the session', async () => {
    const calls = mockApi({ 'POST /api/auth/login': [200, { token: 'jwt-1', coordinator: { id: 1, name: 'Shahana' } }] });
    renderPage(null, '/login');
    await userEvent.type(screen.getByLabelText('Email'), 'shahana@example.org');
    await userEvent.type(screen.getByLabelText('Password'), 'monsoon123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('home page')).toBeInTheDocument();
    expect(window.localStorage.getItem('hdw.coordinatorToken')).toBe('jwt-1');
    expect(calls[0].body).toEqual({ email: 'shahana@example.org', password: 'monsoon123' });
  });

  it('shows wrong-password errors', async () => {
    mockApi({ 'POST /api/auth/login': [401, { error: { message: 'Wrong email or password' } }] });
    renderPage(null, '/login');
    await userEvent.type(screen.getByLabelText('Email'), 'shahana@example.org');
    await userEvent.type(screen.getByLabelText('Password'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password');
    expect(window.localStorage.getItem('hdw.coordinatorToken')).toBeNull();
  });
});

describe('VolunteersPage', () => {
  it('lists volunteers with area names and adds a new one', async () => {
    const list = [volunteer(), volunteer({ id: 2, name: 'Karim', active: false, homeAreaId: 2 })];
    const calls = mockApi({
      'GET /api/volunteers': () => [200, { volunteers: [...list] }],
      'GET /api/areas': [200, { areas: [{ id: 1, name: 'Mirpur 10' }, { id: 2, name: 'Kazipara' }] }],
      'POST /api/volunteers': (body) => {
        list.push(volunteer({ id: 3, ...body }));
        return [201, { volunteer: list.at(-1) }];
      },
    });
    renderPage(<VolunteersPage />, '/volunteers');
    const row = await screen.findByTestId('volunteer-row-1');
    expect(row).toHaveTextContent('Mirpur 10');
    expect(screen.getByTestId('volunteer-row-2')).toHaveTextContent('disabled');

    const form = screen.getByRole('form', { name: 'Add volunteer' });
    await userEvent.type(within(form).getByLabelText('Name'), 'Nasrin');
    await userEvent.selectOptions(within(form).getByLabelText('Home area'), '2');
    await userEvent.click(within(form).getByRole('button', { name: 'Add volunteer' }));
    expect(await screen.findByTestId('volunteer-row-3')).toHaveTextContent('Kazipara');
    expect(calls.find((c) => c.method === 'POST').body).toEqual({ name: 'Nasrin', phone: null, homeAreaId: 2 });
  });

  it('falls back to an area id input when the areas API does not exist yet, and shows field errors', async () => {
    mockApi({
      'GET /api/volunteers': [200, { volunteers: [] }],
      'POST /api/volunteers': [400, { error: { message: 'Validation failed', details: [{ field: 'phone', message: 'Phone number looks invalid' }] } }],
    });
    renderPage(<VolunteersPage />, '/volunteers');
    expect(await screen.findByText('No volunteers yet.')).toBeInTheDocument();
    const form = screen.getByRole('form', { name: 'Add volunteer' });
    expect(within(form).getByLabelText('Home area')).toHaveAttribute('type', 'number');
    await userEvent.type(within(form).getByLabelText('Name'), 'Nasrin');
    await userEvent.type(within(form).getByLabelText('Phone'), 'abc');
    await userEvent.click(within(form).getByRole('button', { name: 'Add volunteer' }));
    expect(await screen.findByText('Phone number looks invalid')).toBeInTheDocument();
  });

  it('disables a volunteer and regenerates a link', async () => {
    const calls = mockApi({
      'GET /api/volunteers': [200, { volunteers: [volunteer()] }],
      'PATCH /api/volunteers/1': (body) => [200, { volunteer: volunteer(body) }],
      'POST /api/volunteers/1/link': [200, { volunteer: volunteer({ reportToken: 'tok2' }) }],
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage(<VolunteersPage />, '/volunteers');
    const row = await screen.findByTestId('volunteer-row-1');
    await userEvent.click(within(row).getByRole('button', { name: 'Disable' }));
    await userEvent.click(within(row).getByRole('button', { name: 'New link' }));
    expect(calls.find((c) => c.method === 'PATCH').body).toEqual({ active: false });
    expect(calls.some((c) => c.method === 'POST' && c.path === '/api/volunteers/1/link')).toBe(true);
    expect(within(row).getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).toContain('wa.me/01700000000');
  });
});
