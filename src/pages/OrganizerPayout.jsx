import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { API_URL } from '../api';
import { useAuth } from '../auth.jsx';

const input = 'w-full rounded-lg border border-gray-700 bg-gray-900 px-4 py-3';

export default function OrganizerPayout() {
  const { user, token, logout } = useAuth();
  const [status, setStatus] = useState(null);
  const [banks, setBanks] = useState([]);
  const [banksState, setBanksState] = useState('loading'); // loading | ready | failed
  const [banksError, setBanksError] = useState('');
  const [search, setSearch] = useState('');
  const [bank, setBank] = useState(null);
  const [accountNumber, setAccountNumber] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [codeNote, setCodeNote] = useState('');

  async function api(path, options = {}) {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      logout();
      throw new Error('Your session expired. Please log in again.');
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Something went wrong');
    return data;
  }

  const allowed = user && (user.role === 'ORGANIZER' || user.role === 'ADMIN');

  function loadBanks() {
    setBanksState('loading');
    setBanksError('');
    api('/banking/banks')
      .then((d) => {
        setBanks(d.banks);
        setBanksState('ready');
      })
      .catch((err) => {
        setBanksError(err.message);
        setBanksState('failed');
      });
  }

  useEffect(() => {
    if (!token || !allowed) return;
    api('/banking/me').then(setStatus).catch((err) => setError(err.message));
    loadBanks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, allowed]);

  async function sendCode() {
    setError('');
    setCodeNote('');
    try {
      await api('/banking/code', { method: 'POST' });
      setCodeNote('Code sent. Check your email (and spam). It lasts 10 minutes.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function save(e) {
    e.preventDefault();
    setError('');
    if (!bank) return setError('Choose your bank from the list.');
    if (!/^\d{10}$/.test(accountNumber)) return setError('The account number must be exactly 10 digits.');
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code from your email.');
    setBusy(true);
    try {
      const data = await api('/banking/subaccount', {
        method: 'POST',
        body: JSON.stringify({ bankCode: bank.code, accountNumber, code }),
      });
      setStatus(data);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  if (!token) return <Navigate to="/login" state={{ from: '/organizer/payout' }} replace />;
  if (!allowed) return <Navigate to="/organizer" replace />;
  if (!status) return <p className="px-8 py-16 text-gray-400">{error || 'Loading...'}</p>;

  const shown = banks.filter((b) => b.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="mx-auto max-w-lg px-4 py-8 sm:px-8 sm:py-12">
      <Link to="/organizer" className="text-sm text-purple-400 hover:underline">← Your events</Link>
      <h2 className="mt-4 text-3xl font-bold">Payout account</h2>

      {status.ready ? (
        <div className="mt-6 rounded-xl border border-green-800 bg-gray-900 p-6">
          <p className="font-semibold text-green-400">Payouts are set up</p>
          <p className="mt-3 text-gray-300">{status.accountName}</p>
          <p className="text-gray-400">{status.bankName} · account ending {status.accountLast4}</p>
          <p className="mt-4 text-sm text-gray-500">
            Ticket money goes straight to this account when customers pay. To change it, contact support.
          </p>
        </div>
      ) : (
        <form onSubmit={save} className="mt-6 space-y-4">
          <p className="text-gray-400">
            This is where your ticket money is paid. It goes to this account automatically when customers buy, so check it carefully.
          </p>

          <div>
            <p className="mb-2 text-sm text-gray-400">
              Bank: <span className="font-semibold text-white">{bank ? bank.name : 'none chosen yet'}</span>
            </p>
            <input
              className={input}
              placeholder="Search your bank, for example opay"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            {banksState === 'loading' && <p className="mt-2 text-sm text-gray-400">Loading banks...</p>}

            {banksState === 'failed' && (
              <div className="mt-2 rounded-lg border border-red-800 bg-gray-900 p-3">
                <p className="text-sm text-red-400">{banksError}</p>
                <button type="button" onClick={loadBanks} className="mt-2 text-sm font-semibold text-purple-400 hover:underline">
                  Try again
                </button>
              </div>
            )}

            {banksState === 'ready' && (
              <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-gray-700 bg-gray-900">
                {shown.length === 0 && <p className="p-3 text-sm text-gray-500">No bank matches that search.</p>}
                {shown.map((b) => (
                  <button
                    type="button"
                    key={b.code}
                    onClick={() => setBank(b)}
                    className={`block w-full px-4 py-2 text-left text-sm hover:bg-gray-800 ${
                      bank && bank.code === b.code ? 'bg-purple-900 text-white' : 'text-gray-300'
                    }`}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <input
            className={input}
            inputMode="numeric"
            maxLength={10}
            placeholder="10-digit account number"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
          />
          <div className="rounded-lg border border-gray-800 p-3">
            <p className="text-sm text-gray-400">To protect your money, we email you a code first.</p>
            <button type="button" onClick={sendCode} className="mt-2 rounded-lg bg-gray-800 px-4 py-2 text-sm font-semibold hover:bg-gray-700">
              Email me a code
            </button>
            {codeNote && <p className="mt-2 text-sm text-green-400">{codeNote}</p>}
            <input
              className={`${input} mt-3`}
              inputMode="numeric"
              maxLength={6}
              placeholder="6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          {error && <p className="text-red-400">{error}</p>}
          <button
            disabled={busy}
            className="w-full rounded-lg bg-purple-600 py-3 font-semibold hover:bg-purple-700 disabled:bg-gray-700"
          >
            {busy ? 'Checking your account...' : 'Verify and save'}
          </button>
          <p className="text-xs text-gray-500">
            We check the account with the bank and save the name it returns. The account must belong to you or your business.
          </p>
        </form>
      )}
    </div>
  );
}