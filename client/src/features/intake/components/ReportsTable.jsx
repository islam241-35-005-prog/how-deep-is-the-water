import SeverityBadge from '../../../shared/SeverityBadge.jsx';
import { formatDepth, formatTime } from '../../../shared/format.js';

const LOCATION_TAG = {
  resolved: null,
  manual: null,
  ambiguous: { text: 'ambiguous', cls: 'tag-warn' },
  unresolved: { text: 'no location', cls: 'tag-warn' },
};

/** Coordinator table of reports. `actions(report)` renders the last column. */
export default function ReportsTable({ reports, actions }) {
  if (!reports.length) return <p className="muted">No reports match.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Observed</th>
            <th>Volunteer</th>
            <th>Message</th>
            <th>Severity</th>
            <th>Depth</th>
            <th>Location</th>
            {actions && <th aria-label="Actions" />}
          </tr>
        </thead>
        <tbody>
          {reports.map((r) => {
            const tag = LOCATION_TAG[r.locationStatus];
            return (
              <tr key={r.id} data-testid={`report-row-${r.id}`}>
                <td className="small">{formatTime(r.observedAt, { withDate: true })}</td>
                <td>{r.volunteerName || `#${r.volunteerId}`}</td>
                <td>
                  “{r.rawText}”
                  {r.parseStatus === 'needs_review' && <div><span className="tag tag-warn">needs review</span></div>}
                  {r.parseStatus === 'manual' && <div><span className="tag">set by coordinator</span></div>}
                </td>
                <td>
                  <SeverityBadge severity={r.severity} />
                  {r.isClosed && <div className="small muted">closed</div>}
                </td>
                <td className="small">
                  {formatDepth(r.depthCm)}
                  {r.parseConfidence !== null && r.parseStatus !== 'manual' && (
                    <div className="muted">conf. {Math.round(r.parseConfidence * 100)}%</div>
                  )}
                </td>
                <td className="small">
                  {r.locationName || (r.locationId ? `#${r.locationId}` : r.locationText || '—')}
                  {tag && (
                    <div>
                      <span className={`tag ${tag.cls}`}>{tag.text}</span>
                    </div>
                  )}
                </td>
                {actions && <td>{actions(r)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
