/**
 * Collects every feature's routes and nav items. Adding a feature = adding
 * src/features/<name>/index.jsx; nobody edits App.jsx (docs/CONTRACTS.md, "Feature contract").
 *
 * index.jsx default export:
 *   {
 *     routes: [{ path: '/x', element: <Page/>, auth: 'coordinator' | 'public', layout?: 'app' | 'bare' }],
 *     nav:    [{ label: 'X', path: '/x', order: 10 }],
 *   }
 */
const modules = import.meta.glob('./features/*/index.jsx', { eager: true });

export function collectFeatures(mods = modules) {
  const features = Object.entries(mods)
    .map(([file, mod]) => ({ name: file.split('/')[2], ...(mod.default || {}) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const routes = features.flatMap((f) => (f.routes || []).map((r) => ({ auth: 'coordinator', layout: 'app', ...r, feature: f.name })));
  const nav = features.flatMap((f) => f.nav || []).sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  return { features, routes, nav };
}

export const registry = collectFeatures();
