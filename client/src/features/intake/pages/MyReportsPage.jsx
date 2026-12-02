import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../../api/client.js';
import SeverityBadge from '../../../shared/SeverityBadge.jsx';
import { timeAgo } from '../../../shared/format.js';
import { loadLang, t } from '../i18n.js';

/** /r/:token/mine - a volunteer's last 20 reports and how each was understood. */
export default function MyReportsPage() {
  const { token } = useParams();
  const lang = loadLang();
  const s = t(lang);
  const [reports, setReports] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api('/api/reports/mine', { reportToken: token })
      .then((d) => setReports(d.reports))
      .catch((err) => setError(err.status === 401 ? s.invalidLink : err.message));
  }, [token, s.invalidLink]);

  return (
    <div className="page-narrow">
      <h1>{s.myReports}</h1>
      {error && (
        <div className="card" role="alert">
          {error}
        </div>
      )}
      {!error && !reports && <p className="muted">{s.loading}</p>}
      {reports && reports.length === 0 && <p className="muted">{s.none}</p>}
      {reports && reports.length > 0 && (
        <ul className="stack" style={{ listStyle: 'none', padding: 0 }}>
          {reports.map((r) => (
            <li key={r.id} className="card">
              <div className="row">
                <SeverityBadge severity={r.severity} lang={lang} />
                <span className="muted small">{timeAgo(r.observedAt)}</span>
                {r.parseStatus === 'needs_review' && <span className="tag tag-warn">checking</span>}
              </div>
              <p style={{ margin: '0.4rem 0 0' }}>“{r.rawText}”</p>
              {(r.locationName || r.locationText) && <p className="small muted" style={{ margin: 0 }}>📍 {r.locationName || r.locationText}</p>}
            </li>
          ))}
        </ul>
      )}
      <p className="center">
        <Link to={`/r/${token}`}>{s.back}</Link>
      </p>
    </div>
  );
}
