import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../api/client.js';
import { useToast } from '../../../shared/Toast.jsx';
import ReportsTable from '../components/ReportsTable.jsx';

const PAGE_SIZE = 25;

/** /reports - every report with filters (FR-10). */
export default function ReportsPage() {
  const toast = useToast();
  const [filters, setFilters] = useState({ parseStatus: '', locationStatus: '', volunteerId: '', from: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [volunteers, setVolunteers] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    api('/api/volunteers')
      .then((d) => setVolunteers(d.volunteers))
      .catch(() => setVolunteers([]));
  }, []);

  const load = useCallback(() => {
    const query = {
      ...filters,
      from: filters.from ? new Date(filters.from).toISOString() : '',
      page,
      pageSize: PAGE_SIZE,
    };
    api('/api/reports', { query })
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((err) => setError(err.message));
  }, [filters, page]);

  useEffect(load, [load]);

  function setFilter(name, value) {
    setFilters((f) => ({ ...f, [name]: value }));
    setPage(1);
  }

  async function remove(report) {
    if (!window.confirm(`Delete this report?\n\n“${report.rawText}”`)) return;
    try {
      await api(`/api/reports/${report.id}`, { method: 'DELETE' });
      toast.show('Report deleted', 'success');
      load();
    } catch (err) {
      toast.show(err.message, 'error');
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <section>
      <div className="row">
        <h1>Reports</h1>
        <span className="spacer" />
        <button type="button" onClick={load}>
          Refresh
        </button>
      </div>

      <div className="filters card">
        <div>
          <label htmlFor="f-parse">Reading</label>
          <select id="f-parse" value={filters.parseStatus} onChange={(e) => setFilter('parseStatus', e.target.value)}>
            <option value="">All</option>
            <option value="parsed">Understood</option>
            <option value="needs_review">Needs review</option>
            <option value="manual">Set by coordinator</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-loc">Location</label>
          <select id="f-loc" value={filters.locationStatus} onChange={(e) => setFilter('locationStatus', e.target.value)}>
            <option value="">All</option>
            <option value="resolved">Found</option>
            <option value="ambiguous">Ambiguous</option>
            <option value="unresolved">Not found</option>
            <option value="manual">Linked by coordinator</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-vol">Volunteer</label>
          <select id="f-vol" value={filters.volunteerId} onChange={(e) => setFilter('volunteerId', e.target.value)}>
            <option value="">All</option>
            {volunteers.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-from">Since</label>
          <input id="f-from" type="datetime-local" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} />
        </div>
      </div>

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p className="muted">Loading…</p>}
      {data && (
        <>
          <p className="muted small">{data.total} report(s)</p>
          <ReportsTable
            reports={data.items}
            actions={(r) => (
              <button type="button" className="btn-danger" onClick={() => remove(r)}>
                Delete
              </button>
            )}
          />
          <div className="pager">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </button>
            <span className="small muted">
              Page {page} of {pages}
            </span>
            <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
