/**
 * Severity scale - mirror of server/src/shared/severity.js (docs/CONTRACTS.md).
 * Colors are shared by every feature (badges, map markers, dashboard).
 */
export const SEVERITY = [
  { level: 0, label: 'Dry', labelBn: 'শুকনো', range: '0 cm', color: '#2e7d32', text: '#fff', passability: 'passable' },
  { level: 1, label: 'Ankle', labelBn: 'গোড়ালি', range: '1–15 cm', color: '#7cb342', text: '#111', passability: 'passable' },
  { level: 2, label: 'Shin', labelBn: 'হাঁটুর নিচে', range: '16–35 cm', color: '#fbc02d', text: '#111', passability: 'passable' },
  { level: 3, label: 'Knee', labelBn: 'হাঁটু', range: '36–55 cm', color: '#fb8c00', text: '#111', passability: 'difficult' },
  { level: 4, label: 'Waist', labelBn: 'কোমর', range: '56–100 cm', color: '#e53935', text: '#fff', passability: 'impassable' },
  { level: 5, label: 'Dangerous / closed', labelBn: 'বিপজ্জনক / বন্ধ', range: '> 100 cm', color: '#6a1b9a', text: '#fff', passability: 'impassable' },
];

export const UNKNOWN = { level: null, label: 'Unknown', labelBn: 'অজানা', range: '', color: '#9e9e9e', text: '#111' };

export const PASSABILITY_LABEL = {
  passable: { en: 'Passable', bn: 'চলাচল করা যায়' },
  difficult: { en: 'Difficult', bn: 'কষ্টকর' },
  impassable: { en: 'Impassable', bn: 'চলাচল অসম্ভব' },
};

export function severityInfo(level) {
  return level === null || level === undefined ? UNKNOWN : SEVERITY[level] || UNKNOWN;
}
