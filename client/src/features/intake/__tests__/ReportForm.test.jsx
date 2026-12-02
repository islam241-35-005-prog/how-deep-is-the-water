import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReportForm from '../components/ReportForm.jsx';
import LocationField from '../components/LocationField.jsx';
import ParsePreview from '../components/ParsePreview.jsx';
import { ApiError } from '../../../api/client.js';
import { mockApi, parsedKnee } from '../../../test/mockApi.js';

describe('ReportForm', () => {
  it('shows a live preview of how the text was understood (FR-06)', async () => {
    const calls = mockApi({ 'POST /api/parse/preview': [200, { parsed: parsedKnee }] });
    render(<ReportForm reportToken="tok" onSubmit={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(/describe the water/i), 'knee deep');
    expect(await screen.findByTestId('parse-preview', {}, { timeout: 2000 })).toHaveTextContent(/Knee/);
    expect(screen.getByTestId('parse-preview')).toHaveTextContent('85%');
    const previewCalls = calls.filter((c) => c.path === '/api/parse/preview');
    // debounced: one request for the final text, not one per keystroke
    expect(previewCalls.length).toBeLessThanOrEqual(2);
    expect(previewCalls.at(-1).body).toEqual({ text: 'knee deep' });
    expect(previewCalls.at(-1).headers['X-Report-Token']).toBe('tok');
  });

  it('submits text, optional location and GPS', async () => {
    mockApi({ 'POST /api/parse/preview': [200, { parsed: parsedKnee }] });
    const onSubmit = vi.fn().mockResolvedValue();
    const geolocation = { getCurrentPosition: (ok) => ok({ coords: { latitude: 23.8069123, longitude: 90.3687456 } }) };
    render(<ReportForm reportToken="tok" onSubmit={onSubmit} geolocation={geolocation} />);

    const send = screen.getByRole('button', { name: /send report/i });
    expect(send).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Knee deep' }));
    await userEvent.type(screen.getByLabelText(/where/i), 'in front of the mosque');
    await userEvent.click(screen.getByRole('button', { name: /use my location/i }));
    expect(screen.getByText(/location added/i)).toBeInTheDocument();
    await userEvent.click(send);
    expect(onSubmit).toHaveBeenCalledWith({ text: 'Knee deep', locationText: 'in front of the mosque', lat: 23.806912, lng: 90.368746 });
  });

  it('works without location and shows GPS errors without blocking', async () => {
    mockApi({});
    const onSubmit = vi.fn().mockResolvedValue();
    const geolocation = { getCurrentPosition: (_ok, fail) => fail(new Error('denied')) };
    render(<ReportForm reportToken="tok" onSubmit={onSubmit} geolocation={geolocation} />);
    await userEvent.click(screen.getByRole('button', { name: /use my location/i }));
    expect(screen.getByText(/could not get your location/i)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/describe the water/i), 'ankle deep');
    await userEvent.click(screen.getByRole('button', { name: /send report/i }));
    expect(onSubmit).toHaveBeenCalledWith({ text: 'ankle deep', locationText: null, lat: null, lng: null });
  });

  it('shows server validation errors next to the field and general errors as alerts', async () => {
    mockApi({});
    const onSubmit = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(400, 'BAD_REQUEST', 'Validation failed', [{ field: 'text', message: 'Please describe the water level' }]))
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'No connection. Check your internet and try again.'));
    render(<ReportForm reportToken="tok" onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText(/describe the water/i), 'zz');
    await userEvent.click(screen.getByRole('button', { name: /send report/i }));
    expect(await screen.findByText('Please describe the water level')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /send report/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/no connection/i);
    // text is kept so the volunteer can retry
    expect(screen.getByLabelText(/describe the water/i)).toHaveValue('zz');
  });

  it('uses Bangla labels', () => {
    mockApi({});
    render(<ReportForm reportToken="tok" lang="bn" onSubmit={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'রিপোর্ট পাঠান' })).toBeInTheDocument();
  });
});

describe('ParsePreview', () => {
  it('explains needs_review gently', () => {
    render(<ParsePreview parsed={{ ...parsedKnee, status: 'needs_review', severity: null }} />);
    expect(screen.getByTestId('parse-preview')).toHaveTextContent(/coordinator will check/i);
  });
  it('shows road closed', () => {
    render(<ParsePreview parsed={{ ...parsedKnee, depthCm: null, severity: 5, isClosed: true, passability: 'impassable' }} />);
    expect(screen.getByText('Road closed')).toBeInTheDocument();
    expect(screen.getByText('Impassable')).toBeInTheDocument();
  });
  it('renders nothing without a result', () => {
    const { container } = render(<ParsePreview parsed={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('LocationField', () => {
  it("uses Member 2's LocationPicker when provided and passes the chosen name up", async () => {
    const onChange = vi.fn();
    const FakePicker = ({ onChange: pick, areaId }) => (
      <button type="button" onClick={() => pick({ locationId: 12, name: 'Baitul Aman Mosque' })}>
        pick in area {areaId}
      </button>
    );
    render(<LocationField value="" onChange={onChange} areaId={3} picker={FakePicker} />);
    await userEvent.click(screen.getByRole('button', { name: 'pick in area 3' }));
    expect(onChange).toHaveBeenCalledWith('Baitul Aman Mosque');
  });

  it('falls back to a text input', async () => {
    const onChange = vi.fn();
    render(<LocationField id="x" value="" onChange={onChange} picker={null} />);
    await userEvent.type(screen.getByRole('textbox'), 'a');
    expect(onChange).toHaveBeenCalledWith('a');
  });
});
