import SeverityBadge from '../../../shared/SeverityBadge.jsx';
import { PASSABILITY_LABEL } from '../../../shared/severity.js';
import { formatDepth } from '../../../shared/format.js';
import { t } from '../i18n.js';

/** Shows how a message was understood (FR-06). `parsed` is a ParsedDepth from the server. */
export default function ParsePreview({ parsed, loading = false, lang = 'en' }) {
  const s = t(lang);
  if (!parsed) {
    return loading ? <div className="preview muted">…</div> : null;
  }
  if (parsed.status === 'needs_review') {
    return (
      <div className="preview preview-review" data-testid="parse-preview">
        {s.understoodNothing}
      </div>
    );
  }
  const pct = Math.round(parsed.confidence * 100);
  return (
    <div className="preview preview-ok" data-testid="parse-preview" aria-live="polite">
      <div className="row">
        <strong>{s.understood}:</strong>
        <SeverityBadge severity={parsed.severity} lang={lang} />
        {parsed.depthCm !== null && <span>≈ {formatDepth(parsed.depthCm)}</span>}
        {parsed.isClosed && <span className="tag tag-warn">{lang === 'bn' ? 'রাস্তা বন্ধ' : 'Road closed'}</span>}
        {parsed.passability && <span className="muted">{PASSABILITY_LABEL[parsed.passability][lang]}</span>}
      </div>
      <div className="small muted" style={{ marginTop: '0.35rem' }}>
        {s.confidence}: {pct}%
      </div>
      <div className="confidence" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
