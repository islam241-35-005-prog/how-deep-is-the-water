import { Navigate, Route, Routes } from 'react-router-dom';
import { registry as defaultRegistry } from './featureRegistry.js';
import { RequireAuth } from './auth/AuthContext.jsx';
import Layout from './shared/Layout.jsx';

function NotFound() {
  return (
    <div className="card center">
      <h1>Page not found</h1>
      <p className="muted">Check the link and try again.</p>
    </div>
  );
}

/**
 * Routes come from the features (src/featureRegistry.js). If no feature owns "/" yet
 * (Member 3's dashboard), "/" falls back to the first coordinator nav item.
 */
export default function App({ registry = defaultRegistry }) {
  const { routes, nav } = registry;
  const hasHome = routes.some((r) => r.path === '/');
  const fallbackHome = nav[0]?.path || '/login';

  const wrap = (r) => {
    let el = r.element;
    if (r.auth === 'coordinator') el = <RequireAuth>{el}</RequireAuth>;
    if (r.layout !== 'bare') el = <Layout navItems={nav}>{el}</Layout>;
    return el;
  };

  return (
    <Routes>
      {routes.map((r) => (
        <Route key={`${r.feature}:${r.path}`} path={r.path} element={wrap(r)} />
      ))}
      {!hasHome && <Route path="/" element={<Navigate to={fallbackHome} replace />} />}
      <Route path="*" element={<Layout navItems={nav}><NotFound /></Layout>} />
    </Routes>
  );
}
