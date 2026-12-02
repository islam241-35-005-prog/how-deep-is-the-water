import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../auth/AuthContext.jsx';

/** /login - coordinator sign-in (FR-09). */
export default function LoginPage() {
  const { coordinator, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const target = location.state?.from || '/';

  if (coordinator) return <Navigate to={target} replace />;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password);
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.status === 400 ? 'Enter a valid email and password.' : err.message);
      setBusy(false);
    }
  }

  return (
    <div className="page-narrow">
      <form className="card stack" onSubmit={submit}>
        <h1>Coordinator sign in</h1>
        <div className="field">
          <label htmlFor="login-email">Email</label>
          <input id="login-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        {error && (
          <div className="field-error" role="alert">
            {error}
          </div>
        )}
        <button type="submit" className="btn-primary btn-big" disabled={busy || !email || !password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        <p className="muted small">Volunteers don’t need to sign in — they use the personal link the coordinator sends them.</p>
      </form>
    </div>
  );
}
