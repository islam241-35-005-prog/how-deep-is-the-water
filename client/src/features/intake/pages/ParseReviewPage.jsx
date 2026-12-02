import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../api/client.js';
import { useToast } from '../../../shared/Toast.jsx';
import { formatTime } from '../../../shared/format.js';
import ManualDepthForm from '../components/ManualDepthForm.jsx';

/** /review/parsing - reports the parser could not read, oldest first (FR-07). */
export default function ParseReviewPage() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    api('/api/review/parsing', { query: { pageSize: 100 } })
      .then((d) => {
        setItems(d.items);
        setError(null);
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(load, [load]);

  async function save(report, body) {
    await api(`/api/reports/${report.id}/depth`, { method: 'PATCH', body });
    toast.show('Report updated', 'success');
    setItems((list) => list.filter((r) => r.id !== report.id));
  }

  async function discard(report) {
    if (!window.confirm(`Delete this report?\n\n“${report.rawText}”`)) return;
    try {
      await api(`/api/reports/${report.id}`, { method: 'DELETE' });
      setItems((list) => list.filter((r) => r.id !== report.id));
    } catch (err) {
      toast.show(err.message, 'error');
    }
  }

  return (
    <section>
      <div className="row">
        <h1>Reports to read</h1>
        <span className="spacer" />
        <button type="button" onClick={load}>
          Refresh
        </button>
      </div>
      <p className="muted">The system could not work out a water level from these messages. Set it by hand or delete spam.</p>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {!items && !error && <p className="muted">Loading…</p>}
      {items && items.length === 0 && <div className="card center">Nothing to review 🎉</div>}
      {items && items.length > 0 && (
        <ul className="stack" style={{ listStyle: 'none', padding: 0 }}>
          {items.map((r) => (
            <li key={r.id} className="card stack" data-testid={`review-item-${r.id}`}>
              <div className="row small muted">
                <span>{formatTime(r.observedAt, { withDate: true })}</span>
                <span>· {r.volunteerName || `Volunteer #${r.volunteerId}`}</span>
                {(r.locationName || r.locationText) && <span>· 📍 {r.locationName || r.locationText}</span>}
              </div>
              <div style={{ fontSize: '1.1rem' }}>“{r.rawText}”</div>
              <div className="row">
                <ManualDepthForm reportId={r.id} onSave={(body) => save(r, body)} />
                <span className="spacer" />
                <button type="button" className="btn-danger" onClick={() => discard(r)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
