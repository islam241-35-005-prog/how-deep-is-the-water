import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SubmitReportPage from '../pages/SubmitReportPage.jsx';
import MyReportsPage from '../pages/MyReportsPage.jsx';
import ParseReviewPage from '../pages/ParseReviewPage.jsx';
import ReportsPage from '../pages/ReportsPage.jsx';
import { ToastProvider } from '../../../shared/Toast.jsx';
import { mockApi, parsedKnee, report } from '../../../test/mockApi.js';

function renderAt(path, routePath, element) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={routePath} element={element} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('SubmitReportPage (/r/:token)', () => {
  it('greets the volunteer, submits and shows what was understood', async () => {
    const calls = mockApi({
      'GET /api/volunteers/me': [200, { volunteer: { id: 1, name: 'Rahim', homeAreaId: 2 } }],
      'POST /api/parse/preview': [200, { parsed: parsedKnee }],
      'POST /api/reports': (body) => [201, { report: report({ rawText: body.text }), parsed: parsedKnee }],
    });
    renderAt('/r/abc123', '/r/:token', <SubmitReportPage />);
    expect(await screen.findByText('Hi Rahim')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/describe the water/i), 'Knee deep near the school');
    await userEvent.click(screen.getByRole('button', { name: /send report/i }));

    const done = await screen.findByTestId('report-sent');
    expect(done).toHaveTextContent('Thank you! Report sent.');
    expect(done).toHaveTextContent('Knee deep near the school');
    const post = calls.find((c) => c.method === 'POST' && c.path === '/api/reports');
    expect(post.headers['X-Report-Token']).toBe('abc123');
    expect(post.body.text).toBe('Knee deep near the school');

    await userEvent.click(screen.getByRole('button', { name: /send another/i }));
    expect(screen.getByLabelText(/describe the water/i)).toHaveValue('');
  });

  it('explains an invalid link', async () => {
    mockApi({ 'GET /api/volunteers/me': [401, { error: { message: 'This report link is not valid' } }] });
    renderAt('/r/bad', '/r/:token', <SubmitReportPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/not valid/i);
    expect(screen.queryByRole('button', { name: /send report/i })).not.toBeInTheDocument();
  });

  it('switches to Bangla and remembers it', async () => {
    mockApi({ 'GET /api/volunteers/me': [200, { volunteer: { id: 1, name: 'Rahim', homeAreaId: null } }] });
    renderAt('/r/abc', '/r/:token', <SubmitReportPage />);
    await screen.findByText('Hi Rahim');
    await userEvent.click(screen.getByRole('button', { name: 'বাংলা' }));
    expect(screen.getByRole('heading', { name: 'পানি কতটা গভীর?' })).toBeInTheDocument();
    expect(window.localStorage.getItem('hdw.lang')).toBe('bn');
  });
});

describe('MyReportsPage', () => {
  it("lists the volunteer's reports", async () => {
    mockApi({ 'GET /api/reports/mine': [200, { reports: [report(), report({ id: 2, rawText: 'asdf', severity: null, parseStatus: 'needs_review' })] }] });
    renderAt('/r/abc/mine', '/r/:token/mine', <MyReportsPage />);
    expect(await screen.findByText('“Knee deep near the school”')).toBeInTheDocument();
    expect(screen.getByText('checking')).toBeInTheDocument();
    expect(screen.getAllByText(/📍 School/)).toHaveLength(2);
  });
});

describe('ParseReviewPage (/review/parsing)', () => {
  it('lets the coordinator set a depth and removes the item', async () => {
    const calls = mockApi({
      'GET /api/review/parsing': [200, { items: [report({ id: 7, rawText: 'help!!', severity: null, parseStatus: 'needs_review' })], total: 1 }],
      'PATCH /api/reports/7/depth': (body) => [200, { report: report({ id: 7, ...body, parseStatus: 'manual' }) }],
    });
    renderAt('/review/parsing', '/review/parsing', <ParseReviewPage />);
    const item = await screen.findByTestId('review-item-7');
    const save = within(item).getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    await userEvent.type(within(item).getByLabelText('Depth in cm'), '50');
    expect(within(item).getByLabelText('Severity')).toBeDisabled();
    await userEvent.click(save);
    expect(await screen.findByText(/nothing to review/i)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PATCH').body).toEqual({ depthCm: 50 });
  });

  it('supports severity-only and closed corrections and shows server errors', async () => {
    const calls = mockApi({
      'GET /api/review/parsing': [200, { items: [report({ id: 8, parseStatus: 'needs_review' }), report({ id: 9, parseStatus: 'needs_review' })], total: 2 }],
      'PATCH /api/reports/8/depth': [200, { report: report({ id: 8 }) }],
      'PATCH /api/reports/9/depth': [400, { error: { message: 'Validation failed' } }],
    });
    renderAt('/review/parsing', '/review/parsing', <ParseReviewPage />);
    const first = await screen.findByTestId('review-item-8');
    await userEvent.selectOptions(within(first).getByLabelText('Severity'), '4');
    await userEvent.click(within(first).getByRole('button', { name: 'Save' }));
    const second = screen.getByTestId('review-item-9');
    await userEvent.click(within(second).getByLabelText(/road closed/i));
    await userEvent.click(within(second).getByRole('button', { name: 'Save' }));
    expect(await within(second).findByRole('alert')).toHaveTextContent('Validation failed');
    const patches = calls.filter((c) => c.method === 'PATCH').map((c) => c.body);
    expect(patches).toEqual([{ severity: 4 }, { isClosed: true }]);
  });
});

describe('ReportsPage (/reports)', () => {
  it('lists, filters and deletes reports', async () => {
    const calls = mockApi({
      'GET /api/volunteers': [200, { volunteers: [{ id: 1, name: 'Rahim' }] }],
      'GET /api/reports': [200, { items: [report(), report({ id: 2, locationStatus: 'unresolved', locationId: null, locationName: null })], total: 2, page: 1, pageSize: 25 }],
      'DELETE /api/reports/1': [204, null],
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderAt('/reports', '/reports', <ReportsPage />);
    expect(await screen.findByTestId('report-row-1')).toHaveTextContent('Rahim');
    expect(screen.getByText('no location')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Reading'), 'needs_review');
    const last = calls.filter((c) => c.path === '/api/reports').at(-1);
    expect(last.query.get('parseStatus')).toBe('needs_review');
    expect(last.query.get('page')).toBe('1');

    await userEvent.click(within(screen.getByTestId('report-row-1')).getByRole('button', { name: 'Delete' }));
    expect(calls.some((c) => c.method === 'DELETE' && c.path === '/api/reports/1')).toBe(true);
    expect(await screen.findByText('Report deleted')).toBeInTheDocument();
  });
});
