/** Shared display helpers. */

export function formatTime(iso, { withDate = false } = {}) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const opts = withDate
    ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
    : { hour: '2-digit', minute: '2-digit' };
  return d.toLocaleString(undefined, opts);
}

/** "5 min ago", "2 h ago" relative to now (now injectable for tests). */
export function timeAgo(iso, now = Date.now()) {
  if (!iso) return '—';
  const mins = Math.round((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

export function formatDepth(cm) {
  if (cm === null || cm === undefined) return '—';
  const inches = cm / 2.54;
  return `${Math.round(cm)} cm (${inches >= 12 ? `${(inches / 12).toFixed(1)} ft` : `${Math.round(inches)} in`})`;
}
