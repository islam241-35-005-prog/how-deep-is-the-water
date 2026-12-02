import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../../api/client.js';
import ReportForm from '../components/ReportForm.jsx';
import ParsePreview from '../components/ParsePreview.jsx';
import { loadLang, saveLang, t } from '../i18n.js';

/** /r/:token - the volunteer's personal reporting page. No login, mobile first (FR-01, NFR-01). */
export default function SubmitReportPage() {
  const { token } = useParams();
  const [lang, setLang] = useState(loadLang);
  const [volunteer, setVolunteer] = useState(null);
  const [linkState, setLinkState] = useState('loading'); // loading | ok | invalid | offline
  const [sent, setSent] = useState(null);
  const s = t(lang);

  useEffect(() => {
    let active = true;
    api('/api/volunteers/me', { reportToken: token })
      .then((d) => {
        if (!active) return;
        setVolunteer(d.volunteer);
        setLinkState('ok');
      })
      .catch((err) => active && setLinkState(err.status === 401 ? 'invalid' : 'offline'));
    return () => {
      active = false;
    };
  }, [token]);

  function toggleLang() {
    const next = lang === 'en' ? 'bn' : 'en';
    setLang(next);
    saveLang(next);
  }

  async function submit(body) {
    const d = await api('/api/reports', { method: 'POST', body, reportToken: token });
    setSent(d);
  }

  return (
    <div className="page-narrow" lang={lang === 'bn' ? 'bn' : 'en'}>
      <div className="volunteer-header">
        <h1 style={{ margin: 0 }}>{s.title}</h1>
        <button type="button" className="btn-link" onClick={toggleLang}>
          {s.language}
        </button>
      </div>

      {linkState === 'loading' && <p className="muted">{s.loading}</p>}
      {linkState === 'invalid' && (
        <div className="card" role="alert">
          {s.invalidLink}
        </div>
      )}

      {(linkState === 'ok' || linkState === 'offline') && !sent && (
        <div className="card">
          {volunteer && <p className="muted" style={{ marginTop: 0 }}>{s.hello(volunteer.name)}</p>}
          <ReportForm reportToken={token} areaId={volunteer?.homeAreaId ?? null} lang={lang} onSubmit={submit} />
        </div>
      )}

      {sent && (
        <div className="card center stack" data-testid="report-sent">
          <div className="success-mark" aria-hidden="true">
            ✅
          </div>
          <h2>{s.sentTitle}</h2>
          <p className="muted">“{sent.report.rawText}”</p>
          <ParsePreview parsed={sent.parsed} lang={lang} />
          <button type="button" className="btn-primary btn-big" onClick={() => setSent(null)}>
            {s.sendAnother}
          </button>
        </div>
      )}

      {linkState !== 'invalid' && (
        <p className="center">
          <Link to={`/r/${token}/mine`}>{s.myReports}</Link>
        </p>
      )}
    </div>
  );
}
