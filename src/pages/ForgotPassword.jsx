import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

const input = 'w-full rounded-lg border border-gray-700 bg-gray-900 px-4 py-3';

export default function ForgotPassword() {
  const { forgotPassword, resetPassword } = useAuth();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function sendCode(e) {
    if (e) e.preventDefault();
    setError('');
    setInfo('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email.');
    setBusy(true);
    try {
      await forgotPassword(email.trim());
      setStep(2);
      setInfo('If that email has an account, a code is on its way. It can take a minute.');
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function reset(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code.');
    if (password.length < 8) return setError('The new password needs at least 8 characters.');
    setBusy(true);
    try {
      await resetPassword(email.trim(), code, password);
      setStep(3);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-sm px-8 py-16">
      <h2 className="text-3xl font-bold">Reset your password</h2>

      {step === 1 && (
        <form onSubmit={sendCode} className="mt-6 space-y-4">
          <p className="text-gray-400">Enter your email and we will send you a 6-digit code.</p>
          <input className={input} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <p className="text-red-400">{error}</p>}
          <button disabled={busy} className="w-full rounded-lg bg-purple-600 py-3 font-semibold hover:bg-purple-700 disabled:bg-gray-700">
            {busy ? 'Please wait...' : 'Send code'}
          </button>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={reset} className="mt-6 space-y-4">
          {info && <p className="text-green-400">{info}</p>}
          <input
            className={`${input} text-center text-2xl tracking-[0.5em]`}
            inputMode="numeric"
            maxLength={6}
            placeholder="------"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          <input className={input} type="password" placeholder="New password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <p className="text-red-400">{error}</p>}
          <button disabled={busy} className="w-full rounded-lg bg-purple-600 py-3 font-semibold hover:bg-purple-700 disabled:bg-gray-700">
            {busy ? 'Please wait...' : 'Set new password'}
          </button>
          <p className="text-sm text-gray-400">
            No code?{' '}
            <button type="button" onClick={sendCode} className="text-purple-400 hover:underline">Send it again</button>
            {' '}(wait a minute between requests).
          </p>
        </form>
      )}

      {step === 3 && (
        <div className="mt-6">
          <p className="text-green-400">Your password has been changed.</p>
          <Link to="/login" className="mt-4 inline-block rounded-lg bg-purple-600 px-6 py-3 font-semibold hover:bg-purple-700">
            Log in
          </Link>
        </div>
      )}
    </div>
  );
}