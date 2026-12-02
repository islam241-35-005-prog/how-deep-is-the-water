import { useState } from 'react';
import { fieldError } from '../../../api/client.js';
import { useParsePreview } from '../hooks/useParsePreview.js';
import ParsePreview from './ParsePreview.jsx';
import LocationField from './LocationField.jsx';
import { EXAMPLES, t } from '../i18n.js';

/**
 * Volunteer report form (FR-01). Free text is the only required field.
 * onSubmit({ text, locationText, lat, lng }) must return a promise; it may throw an ApiError.
 */
export default function ReportForm({ reportToken, areaId = null, lang = 'en', onSubmit, geolocation = globalThis.navigator?.geolocation }) {
  const s = t(lang);
  const [text, setText] = useState('');
  const [locationText, setLocationText] = useState('');
  const [coords, setCoords] = useState(null);
  const [gpsState, setGpsState] = useState('idle'); // idle | busy | error
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const { parsed, loading } = useParsePreview(text, { reportToken });

  function requestGps() {
    if (!geolocation) {
      setGpsState('error');
      return;
    }
    setGpsState('busy');
    geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) });
        setGpsState('idle');
      },
      () => setGpsState('error'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (text.trim().length < 2 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        text: text.trim(),
        locationText: locationText.trim() || null,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
      });
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  const textError = fieldError(error, 'text');
  const generalError = error && !textError ? error.message : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="stack">
      <div className="field">
        <label htmlFor="report-text">
          {s.textLabel}
          <div className="hint">{s.textHint}</div>
        </label>
        <textarea
          id="report-text"
          value={text}
          maxLength={1000}
          autoFocus
          onChange={(e) => setText(e.target.value)}
          aria-invalid={Boolean(textError)}
          aria-describedby={textError ? 'report-text-error' : undefined}
        />
        {textError && (
          <div id="report-text-error" className="field-error">
            {textError}
          </div>
        )}
        <div className="row small" style={{ marginTop: '0.4rem' }}>
          <span className="muted">{s.examples}:</span>
          {EXAMPLES.map((ex) => (
            <button type="button" key={ex} className="chip" onClick={() => setText(ex)}>
              {ex}
            </button>
          ))}
        </div>
      </div>

      <ParsePreview parsed={parsed} loading={loading} lang={lang} />

      <div className="field">
        <label htmlFor="report-location">
          {s.locationLabel}
          <div className="hint">{s.locationHint}</div>
        </label>
        <LocationField id="report-location" value={locationText} onChange={setLocationText} areaId={areaId} />
      </div>

      <div className="field row">
        {coords ? (
          <>
            <span className="tag">
              📍 {s.gpsOn} ({coords.lat}, {coords.lng})
            </span>
            <button type="button" className="btn-link" onClick={() => setCoords(null)}>
              {s.gpsRemove}
            </button>
          </>
        ) : (
          <button type="button" onClick={requestGps} disabled={gpsState === 'busy'}>
            📍 {s.gps}
          </button>
        )}
        {gpsState === 'error' && <span className="field-error">{s.gpsError}</span>}
      </div>

      {generalError && (
        <div className="field-error" role="alert">
          {generalError}
        </div>
      )}

      <button type="submit" className="btn-primary btn-big" disabled={submitting || text.trim().length < 2}>
        {submitting ? s.sending : s.send}
      </button>
    </form>
  );
}
