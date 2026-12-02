import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../api/client.js';
import { useToast } from '../../../shared/Toast.jsx';
import VolunteerForm from '../components/VolunteerForm.jsx';
import ReportLink from '../components/ReportLink.jsx';

/** /volunteers - manage the volunteer team and their report links (FR-08). */
export default function VolunteersPage() {
  const toast = useToast();
  const [volunteers, setVolunteers] = useState(null);
  const [areas, setAreas] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    api('/api/volunteers')
      .then((d) => setVolunteers(d.volunteers))
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
    // Member 2's endpoint; until it exists the form falls back to an area id input.
    api('/api/areas')
      .then((d) => setAreas(Array.isArray(d?.areas) ? d.areas : null))
      .catch(() => setAreas(null));
  }, [load]);

  const areaName = (id) => areas?.find((a) => a.id === id)?.name || (id ? `Area #${id}` : '—');

  async function create(body) {
    await api('/api/volunteers', { method: 'POST', body });
    toast.show(`${body.name} added`, 'success');
    load();
  }

  async function update(id, body) {
    await api(`/api/volunteers/${id}`, { method: 'PATCH', body });
    setEditing(null);
    load();
  }

  async function toggleActive(v) {
    try {
      await update(v.id, { active: !v.active });
      toast.show(v.active ? `${v.name}'s link is now disabled` : `${v.name} is active again`, 'success');
    } catch (err) {
      toast.show(err.message, 'error');
    }
  }

  async function regenerate(v) {
    if (!window.confirm(`Create a new link for ${v.name}? The old link will stop working.`)) return;
    try {
      await api(`/api/volunteers/${v.id}/link`, { method: 'POST' });
      toast.show('New link created', 'success');
      load();
    } catch (err) {
      toast.show(err.message, 'error');
    }
  }

  return (
    <section className="stack">
      <h1>Volunteers</h1>
      <div className="card">
        <h2>Add a volunteer</h2>
        <VolunteerForm areas={areas} onSave={create} />
      </div>

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {!volunteers && !error && <p className="muted">Loading…</p>}
      {volunteers && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Home area</th>
                <th>Status</th>
                <th>Report link</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {volunteers.map((v) =>
                editing === v.id ? (
                  <tr key={v.id}>
                    <td colSpan={6}>
                      <VolunteerForm
                        initial={v}
                        areas={areas}
                        submitLabel="Save"
                        onSave={(body) => update(v.id, body)}
                        onCancel={() => setEditing(null)}
                      />
                    </td>
                  </tr>
                ) : (
                  <tr key={v.id} className={v.active ? '' : 'inactive'} data-testid={`volunteer-row-${v.id}`}>
                    <td>{v.name}</td>
                    <td>{v.phone || '—'}</td>
                    <td>{areaName(v.homeAreaId)}</td>
                    <td>{v.active ? <span className="tag">active</span> : <span className="tag tag-warn">disabled</span>}</td>
                    <td>
                      <ReportLink volunteer={v} onRegenerate={() => regenerate(v)} />
                    </td>
                    <td className="row">
                      <button type="button" onClick={() => setEditing(v.id)}>
                        Edit
                      </button>
                      <button type="button" className={v.active ? 'btn-danger' : ''} onClick={() => toggleActive(v)}>
                        {v.active ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          {volunteers.length === 0 && <p className="muted">No volunteers yet.</p>}
        </div>
      )}
    </section>
  );
}
