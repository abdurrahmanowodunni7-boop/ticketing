import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { API_URL, formatDate, formatNaira } from '../api';
import { useAuth } from '../auth.jsx';

const badge = {
  DRAFT: 'bg-gray-700 text-gray-200',
  PUBLISHED: 'bg-green-900 text-green-300',
  CANCELLED: 'bg-red-900 text-red-300',
};

export default function OrganizerDashboard() {
  const { user, token, logout, becomeOrganizer } = useAuth();
  const [events, setEvents] = useState(null);
  const [payoutReady, setPayoutReady] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [version, setVersion] = useState(0);

  const allowed = user && (user.role === 'ORGANIZER' || user.role === 'ADMIN');

  useEffect(() => {
    if (!token || !allowed) return;
    const headers = { Authorization: `Bearer ${token}` };
    fetch(`${API_URL}/organizer/events`, { headers })
      .then((res) => {
        if (res.status === 401) {
          logout();
          throw new Error('Please log in again.');
        }
        if (!res.ok) throw new Error('Could not load your events.');
        return res.json();
      })
      .then((d) => setEvents(d.events))
      .catch((err) => setError(err.message));
    fetch(`${API_URL}/banking/me`, { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (d) setPayoutReady(d.ready);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, allowed, version]);

  async function act(id, action) {
    setActionError('');
    setBusyId(id);
    try {
      const res = await fetch(`${API_URL}/events/${id}/${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        logout();
        return;
      }
      const data = await res.json();
      if (!res.ok) setActionError(data.error || 'Something went wrong');
    } catch {
      setActionError('Could not reach the server.');
    }
    setBusyId(null);
    setVersion((v) => v + 1);
  }

  if (!token) return <Navigate to="/login" state={{ from: '/organizer' }} replace />;

  if (!allowed) {
    return (
      <div className="mx-auto max-w-lg px-8 py-16">
        <p className="text-gray-300">
          Want to organize events? Use this same account. You can still buy tickets with it.
        </p>
        <button
          onClick={() => becomeOrganizer().catch((err) => setActionError(err.message))}
          className="mt-4 rounded-lg bg-purple-600 px-5 py-2 font-semibold hover:bg-purple-700"
        >
          Start organizing
        </button>
        {actionError && <p className="mt-3 text-red-400">{actionError}</p>}
      </div>
    );
  }

  if (error) return <p className="px-8 py-16 text-red-400">{error}</p>;
  if (!events) return <p className="px-8 py-16 text-gray-400">Loading your events...</p>;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-8 sm:py-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-bold">Your events</h2>
        <Link to="/organizer/new" className="rounded-lg bg-purple-600 px-5 py-2 font-semibold hover:bg-purple-700">
          Create event
        </Link>
      </div>

      {!payoutReady && (
        <div className="mt-6 rounded-xl border border-yellow-700 bg-yellow-950 p-4 text-yellow-200">
          You haven't set up your payout account yet, so you can't publish events.{' '}
          <Link to="/organizer/payout" className="font-semibold underline">Set it up now</Link>
        </div>
      )}
      {payoutReady && (
        <p className="mt-4 text-sm">
          <Link to="/organizer/payout" className="text-purple-400 hover:underline">Payout account</Link>
        </p>
      )}

      {actionError && <p className="mt-4 text-red-400">{actionError}</p>}

      {events.length === 0 && (
        <p className="mt-8 text-gray-400">You haven't created an event yet. Click Create event to start.</p>
      )}

      <div className="mt-8 space-y-4">
        {events.map((e) => (
          <div key={e.id} className="rounded-xl border border-gray-800 bg-gray-900 p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="break-words text-lg font-semibold">{e.title}</p>
                <p className="text-gray-400">{e.venue} · {formatDate(e.startsAt)}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs ${badge[e.status] || badge.DRAFT}`}>{e.status}</span>
            </div>

            <div className="mt-3 space-y-1 text-sm text-gray-300">
              {e.ticketTypes.map((t) => (
                <div key={t.id} className="flex justify-between gap-3">
                  <span>{t.name} · {formatNaira(t.priceKobo)}</span>
                  <span>{t.sold}/{t.quantity} sold</span>
                </div>
              ))}
              {e.ticketTypes.length === 0 && <p className="text-gray-500">No ticket types yet.</p>}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link to={`/organizer/events/${e.id}`} className="rounded-lg bg-gray-800 px-4 py-2 text-sm font-semibold hover:bg-gray-700">
                Manage
              </Link>
              {e.status === 'DRAFT' && (
                <button
                  onClick={() => act(e.id, 'publish')}
                  disabled={busyId === e.id}
                  className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold hover:bg-green-600 disabled:opacity-50"
                >
                  Publish
                </button>
              )}
              {e.status === 'PUBLISHED' && (
                <>
                  <Link to={`/events/${e.id}`} className="text-sm text-purple-400 hover:underline">View page</Link>
                  <button
                    onClick={() => act(e.id, 'unpublish')}
                    disabled={busyId === e.id}
                    className="rounded-lg bg-gray-700 px-4 py-2 text-sm font-semibold hover:bg-gray-600 disabled:opacity-50"
                  >
                    Unpublish
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}