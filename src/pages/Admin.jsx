import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { API_URL } from '../api';
import { useAuth } from '../auth.jsx';

export default function Admin() {
  const { user, token, logout } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  async function api(path, method = 'GET') {
    const res = await fetch(`${API_URL}/admin/${path}`, { method, headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) {
      logout();
      throw new Error('Please log in again.');
    }
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || 'Something went wrong');
    return body;
  }

  const load = () => api('sellers').then(setData).catch((err) => setError(err.message));

  useEffect(() => {
    if (token) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function change(seller, action) {
    if (action === 'remove' && !window.confirm(`Stop ${seller.name} from selling?`)) return;
    setError('');
    setBusyId(seller.id);
    try {
      await api(`sellers/${seller.id}/${action}`, 'POST');
      await load();
    } catch (err) {
      setError(err.message);
    }
    setBusyId('');
  }

  if (!token) return <Navigate to="/login" state={{ from: '/admin' }} replace />;
  if (!user?.isAdmin) return <Navigate to="/" replace />;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-8 sm:py-12">
      <h2 className="text-3xl font-bold">Admin: sellers</h2>
      {error && <p className="mt-4 text-red-400">{error}</p>}
      {!data && !error && <p className="mt-6 text-gray-400">Loading...</p>}
      {data && !data.live && (
        <p className="mt-4 rounded-xl border border-yellow-700 bg-yellow-950 p-4 text-sm text-yellow-200">
          Test mode: anyone can still publish. Approval starts to matter when you switch to the live Paystack key.
        </p>
      )}
      {data && data.sellers.length === 0 && <p className="mt-6 text-gray-400">No organizer accounts yet.</p>}

      <div className="mt-6 space-y-4">
        {data?.sellers.map((s) => (
          <div key={s.id} className="rounded-xl border border-gray-800 bg-gray-900 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 break-words">
                <p className="text-lg font-semibold">{s.name}</p>
                <p className="text-gray-400">{s.email}</p>
              </div>
              <span className={`whitespace-nowrap rounded-full px-3 py-1 text-xs ${s.approved ? 'bg-green-900 text-green-300' : 'bg-yellow-900 text-yellow-200'}`}>
                {s.approved ? 'APPROVED' : 'WAITING'}
              </span>
            </div>
            <div className="mt-3 space-y-1 break-words text-sm text-gray-300">
              <p>Email verified: {s.emailVerified ? 'Yes' : 'No'}</p>
              <p>Bank: {s.bank || 'Not set up yet'}</p>
              <p>Events: {s.events.length ? s.events.join(', ') : 'None yet'}</p>
              <p className="text-gray-500">Joined {new Date(s.joinedAt).toLocaleDateString('en-GB')}</p>
            </div>
            <button
              onClick={() => change(s, s.approved ? 'remove' : 'approve')}
              disabled={busyId === s.id || (!s.approved && !s.emailVerified)}
              className={`mt-4 rounded-lg px-5 py-2 text-sm font-semibold disabled:bg-gray-700 ${s.approved ? 'bg-gray-800 hover:bg-gray-700' : 'bg-purple-600 hover:bg-purple-700'}`}
            >
              {s.approved ? 'Remove' : 'Approve'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
