import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import GoogleButton from '../GoogleButton.jsx';

export default function Auth({ mode, role, staff }) {
  const isSignup = mode === 'signup';
  const isOrganizer = role === 'ORGANIZER';
  const { login, signup, googleLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const next = (location.state && location.state.from) || (isOrganizer ? '/organizer' : staff ? '/scan' : '/');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isSignup) {
        await signup(name, email, password, role);
        navigate('/verify-email', { replace: true, state: { from: next } });
      } else {
        await login(email, password);
        navigate(next, { replace: true });
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function withGoogle(credential) {
    setError('');
    try {
      await googleLogin(credential, isSignup ? role || 'CUSTOMER' : role);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }

  const input = 'w-full rounded-lg border border-gray-700 bg-gray-900 px-4 py-3';

  return (
    <div className="mx-auto max-w-sm px-4 py-10 sm:px-8 sm:py-16">
      <h2 className="text-3xl font-bold">
        {isSignup ? (isOrganizer ? 'Create an organizer account' : 'Create your account') : staff ? 'Door staff login' : 'Welcome back'}
      </h2>
      {staff && (
        <p className="mt-2 text-sm text-gray-400">
          For people scanning tickets at the door. Open the personal link your organizer sent you, or log in below if they gave you an email and password.
        </p>
      )}
      {isOrganizer && (
        <p className="mt-2 text-sm text-gray-400">
          For people who sell tickets to their events. Already have an account? Log in, then tap Create Event.
        </p>
      )}
      <form onSubmit={submit} className="mt-6 space-y-4">
        {isSignup && (
          <input className={input} placeholder={isOrganizer ? 'Your name or business name' : 'Full name'} value={name} onChange={(e) => setName(e.target.value)} />
        )}
        <input className={input} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input
          className={input}
          type="password"
          placeholder={isSignup ? 'Password (8+ characters)' : 'Password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {!isSignup && (
          <p className="text-right text-sm">
            <Link to="/forgot-password" className="text-purple-400 hover:underline">Forgot password?</Link>
          </p>
        )}
        {error && <p className="text-red-400">{error}</p>}
        <button
          disabled={busy}
          className="w-full rounded-lg bg-purple-600 py-3 font-semibold hover:bg-purple-700 disabled:bg-gray-700"
        >
          {busy ? 'Please wait...' : isSignup ? 'Sign up' : 'Log in'}
        </button>
      </form>
      {!staff && <GoogleButton onCredential={withGoogle} />}
      {!staff && <p className="mt-6 text-gray-400">
        {isSignup ? 'Already have an account? ' : 'New here? '}
        <Link
          to={isSignup ? '/login' : '/signup'}
          state={{ from: location.state && location.state.from }}
          className="text-purple-400 hover:underline"
        >
          {isSignup ? 'Log in' : 'Create an account'}
        </Link>
      </p>}
      {!isOrganizer && !staff && (
        <p className="mt-3 text-sm text-gray-500">
          Selling tickets?{' '}
          <Link to="/organizer/signup" className="text-purple-400 hover:underline">
            Create an organizer account
          </Link>
        </p>
      )}
    </div>
  );
}