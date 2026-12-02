import { useState } from 'react';
import { SEVERITY } from '../../../shared/severity.js';

/**
 * Coordinator correction for one report (FR-07). Enter a depth in cm OR pick a severity, or mark
 * the road closed. onSave({ depthCm?, severity?, isClosed? }) returns a promise.
 */
export default function ManualDepthForm({ reportId, onSave }) {
  const [depth, setDepth] = useState('');
  const [severity, setSeverity] = useState('');
  const [closed, setClosed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const depthNum = depth === '' ? null : Number(depth);
  const depthInvalid = depthNum !== null && (!Number.isFinite(depthNum) || depthNum < 0 || depthNum > 300);
  const canSave = !saving && !depthInvalid && (closed || depthNum !== null || severity !== '');

  async function submit(e) {
    e.preventDefault();
    if (!canSave) return;
    const body = closed ? { isClosed: true } : depthNum !== null ? { depthCm: depthNum } : { severity: Number(severity) };
    if (closed && depthNum !== null) body.depthCm = depthNum;
    setSaving(true);
    setError(null);
    try {
      await onSave(body);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <form className="row" onSubmit={submit} aria-label={`Correct report ${reportId}`}>
      <input
        type="number"
        min="0"
        max="300"
        step="1"
        inputMode="numeric"
        placeholder="Depth cm"
        aria-label="Depth in cm"
        value={depth}
        style={{ width: '7rem' }}
        onChange={(e) => {
          setDepth(e.target.value);
          if (e.target.value) setSeverity('');
        }}
      />
      <span className="muted small">or</span>
      <select
        aria-label="Severity"
        value={severity}
        style={{ width: 'auto' }}
        disabled={depth !== ''}
        onChange={(e) => setSeverity(e.target.value)}
      >
        <option value="">Severity…</option>
        {SEVERITY.map((s) => (
          <option key={s.level} value={s.level}>
            {s.level} · {s.label} ({s.range})
          </option>
        ))}
      </select>
      <label className="inline">
        <input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /> Road closed
      </label>
      <button type="submit" className="btn-primary" disabled={!canSave}>
        Save
      </button>
      {depthInvalid && <span className="field-error">0–300 cm</span>}
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </form>
  );
}
