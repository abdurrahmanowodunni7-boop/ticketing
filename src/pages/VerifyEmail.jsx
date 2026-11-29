import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function VerifyEmail() {
  const { user, token, verifyEmail, resendCode } = useAuth();
  const location = useLocation();
  const next = (location.state && location.state.from) || '/';

  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code.');
    setBusy(true);
    try {
      await verifyEmail(code);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function resend() {
    setError('');
    setInfo('');
    try {
      await resendCode();
      setInfo('A new code is on its way. Check your inbox and spam folder.');
    } catch (err) {
      setError(err.message);
    }
  }

  if (!token) return <Navigate to="/login" replace />;
  // Once verified, this page sends you on automatically.
  if (user.emailVerified !== false) return <Navigate to={next} replace />;

  return (
    <div className="mx-auto max-w-sm px-8 py-16">
      <h2 className="text-3xl font-bold">Verify your email</h2>
      <p className="mt-2 text-gray-400">
        We sent a 6-digit code to <span className="text-white">{user.email}</span>. Enter it to start buying tickets.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <input
          className="w-full rounded-lg border border-gray-700 bg-gray-900 px-4 py-3 text-center text-2xl tracking-[0.5em]"
          inputMode="numeric"
          maxLength={6}
          placeholder="------"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
        />
        {error && <p className="text-red-400">{error}</p>}
        {info && <p className="text-green-400">{info}</p>}
        <button
          disabled={busy}
          className="w-full rounded-lg bg-purple-600 py-3 font-semibold hover:bg-purple-700 disabled:bg-gray-700"
        >
          {busy ? 'Checking...' : 'Verify'}
        </button>
      </form>
      <p className="mt-6 text-sm text-gray-400">
        No code?{' '}
        <button onClick={resend} className="text-purple-400 hover:underline">Send a new one</button>
        . It can take a minute, and the code expires after 10 minutes.
      </p>
    </div>
  );
}