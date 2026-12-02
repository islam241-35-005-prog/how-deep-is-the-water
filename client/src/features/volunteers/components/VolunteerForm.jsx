import { useState } from 'react';
import { fieldError } from '../../../api/client.js';

/**
 * Create / edit a volunteer. `areas` comes from Member 2's GET /api/areas; when that is not
 * available yet (areas === null) the home area is a plain number field.
 */
export default function VolunteerForm({ initial = {}, areas, onSave, onCancel, submitLabel = 'Add volunteer' }) {
  const [name, setName] = useState(initial.name || '');
  const [phone, setPhone] = useState(initial.phone || '');
  const [homeAreaId, setHomeAreaId] = useState(initial.homeAreaId ? String(initial.homeAreaId) : '');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSave({ name: name.trim(), phone: phone.trim() || null, homeAreaId: homeAreaId ? Number(homeAreaId) : null });
      if (!initial.id) {
        setName('');
        setPhone('');
        setHomeAreaId('');
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const prefix = initial.id ? `vol-${initial.id}` : 'vol-new';
  const generic = error && !error.details?.length ? error.message : null;

  return (
    <form className="filters" onSubmit={submit} aria-label={submitLabel}>
      <div>
        <label htmlFor={`${prefix}-name`}>Name</label>
        <input id={`${prefix}-name`} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} />
        {fieldError(error, 'name') && <div className="field-error">{fieldError(error, 'name')}</div>}
      </div>
      <div>
        <label htmlFor={`${prefix}-phone`}>Phone</label>
        <input id={`${prefix}-phone`} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="017…" />
        {fieldError(error, 'phone') && <div className="field-error">{fieldError(error, 'phone')}</div>}
      </div>
      <div>
        <label htmlFor={`${prefix}-area`}>Home area</label>
        {areas ? (
          <select id={`${prefix}-area`} value={homeAreaId} onChange={(e) => setHomeAreaId(e.target.value)}>
            <option value="">—</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        ) : (
          <input id={`${prefix}-area`} type="number" min="1" placeholder="Area id" value={homeAreaId} onChange={(e) => setHomeAreaId(e.target.value)} />
        )}
        {fieldError(error, 'homeAreaId') && <div className="field-error">{fieldError(error, 'homeAreaId')}</div>}
      </div>
      <div className="row" style={{ alignSelf: 'end' }}>
        <button type="submit" className="btn-primary" disabled={busy || name.trim().length < 2}>
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {generic && (
        <div className="field-error" role="alert">
          {generic}
        </div>
      )}
    </form>
  );
}
