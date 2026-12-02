import { NavLink } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';

/** Top navigation built from the feature registry (see src/featureRegistry.js). */
export default function NavBar({ items }) {
  const { coordinator, logout } = useAuth();
  return (
    <header className="topbar">
      <NavLink to="/" className="brand">
        <span aria-hidden="true">🌧️</span> How Deep Is the Water?
      </NavLink>
      {coordinator && (
        <nav aria-label="Main">
          <ul>
            {items.map((item) => (
              <li key={item.path}>
                <NavLink to={item.path} className={({ isActive }) => (isActive ? 'active' : undefined)}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {coordinator && (
        <div className="topbar-user">
          <span className="muted">{coordinator.name}</span>
          <button type="button" className="btn-link" onClick={logout}>
            Log out
          </button>
        </div>
      )}
    </header>
  );
}
