import { severityInfo } from './severity.js';

/** Colored pill for a severity level (0-5 or null). Shared by all features. */
export default function SeverityBadge({ severity, lang = 'en', showLevel = true, className = '' }) {
  const info = severityInfo(severity);
  const label = lang === 'bn' ? info.labelBn : info.label;
  return (
    <span
      className={`severity-badge ${className}`}
      style={{ background: info.color, color: info.text }}
      title={info.range ? `${info.label} (${info.range})` : info.label}
      data-severity={severity ?? 'unknown'}
    >
      {showLevel && severity !== null && severity !== undefined ? `${severity} · ` : ''}
      {label}
    </span>
  );
}
