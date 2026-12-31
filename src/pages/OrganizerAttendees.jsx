import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { API_URL, formatDate, formatNaira } from '../api';
import { useAuth } from '../auth.jsx';

const input = 'w-full rounded-lg border border-gray-700 bg-gray-900 px-4 py-3';

const statusStyle = {
  VALID: 'text-green-400',
  CANCELLED: 'text-red-400',
  REFUNDED: 'text-yellow-400',
};

export default function OrganizerAttendees() {
  const { id } = useParams();
  const { user, token, logout } = useAuth();

  const [summary, setSummary] = useState(null);
  const [attendees, setAttendees] = useState(null);
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState('');
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [version, setVersion] = useState(0);

  const allowed = user && (user.role === 'ORGANIZER' || user.role === 'ADMIN');

  async function call(path, options = {}) {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) },
    });
    if (res.status === 401) {
      logout();
      throw new Error('Your session expired. Please log in again.');
    }
    return res;
  }

  useEffect(() => {
    if (!token || !allowed) return;
    setError('');
    (async () => {
      try {
        const s = await call(`/organizer/events/${id}/summary`);
        const sData = await s.json();
        if (!s.ok) throw new Error(sData.error || 'Could not load this event.');
        setSummary(sData);

        const a = await call(`/organizer/events/${id}/attendees?search=${encodeURIComponent(applied)}`);
        const aData = await a.json();
        if (!a.ok) throw new Error(aData.error || 'Could not load attendees.');
        setAttendees(aData.attendees);
      } catch (err) {
        setError(err.message);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, token, allowed, applied, version]);

  async function cancelTicket(ticket) {
    if (!window.confirm(`Cancel ${ticket.name}'s ${ticket.type} ticket? It will stop working at the door. This does not refund the buyer.`)) {
      return;
    }
    setActionError('');
    setBusyId(ticket.id);
    try {
      const res = await call(`/organizer/tickets/${ticket.id}/cancel`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) setActionError(data.error || 'Could not cancel the ticket.');
    } catch (err) {
      setActionError(err.message);
    }
    setBusyId(null);
    setVersion((v) => v + 1);
  }

  async function downloadCsv() {
    setActionError('');
    try {
      const res = await call(`/organizer/events/${id}/attendees.csv`);
      if (!res.ok) throw new Error('Could not download the file.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'attendees.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err.message);
    }
  }

  if (!token) return <Navigate to="/login" state={{ from: `/organizer/events/${id}/attendees` }} replace />;
  if (!allowed) return <Navigate to="/organizer" replace />;
  if (error && !summary) return <p className="px-8 py-16 text-red-400">{error}</p>;
  if (!summary) return <p className="px-8 py-16 text-gray-400">Loading...</p>;

  const stat = 'rounded-xl border border-gray-800 bg-gray-900 p-4';

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-12">
      <Link to={`/organizer/events/${id}`} className="text-sm text-purple-400 hover:underline">← Manage event</Link>
      <h2 className="mt-4 text-3xl font-bold">{summary.event.title}</h2>
      <p className="mt-1 text-gray-400">{summary.event.venue} · {formatDate(summary.event.startsAt)}</p>

      <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className={stat}>
          <p className="text-sm text-gray-400">You will receive</p>
          <p className="mt-1 text-xl font-bold">{formatNaira(summary.revenueKobo)}</p>
        </div>
        <div className={stat}>
          <p className="text-sm text-gray-400">Tickets sold</p>
          <p className="mt-1 text-xl font-bold">{summary.tickets.valid}</p>
        </div>
        <div className={stat}>
          <p className="text-sm text-gray-400">Scanned in</p>
          <p className="mt-1 text-xl font-bold">{summary.tickets.scanned}</p>
        </div>
        <div className={stat}>
          <p className="text-sm text-gray-400">Cancelled</p>
          <p className="mt-1 text-xl font-bold">{summary.tickets.cancelled}</p>
        </div>
      </div>
      <p className="mt-2 text-xs text-gray-500">
        "You will receive" is the ticket price total from {summary.orders} paid order{summary.orders === 1 ? '' : 's'}. Fees paid by buyers are not included. Cancelling a ticket does not remove it from this total.
      </p>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-2xl font-bold">Attendees</h3>
        <button onClick={downloadCsv} className="rounded-lg bg-gray-800 px-4 py-2 text-sm font-semibold hover:bg-gray-700">
          Download CSV
        </button>
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); setApplied(search.trim()); }}
        className="mt-4 flex flex-wrap gap-2"
      >
        <input className={input} placeholder="Search by name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="rounded-lg bg-purple-600 px-5 font-semibold hover:bg-purple-700">Search</button>
        {applied && (
          <button
            type="button"
            onClick={() => { setSearch(''); setApplied(''); }}
            className="rounded-lg bg-gray-800 px-4 hover:bg-gray-700"
          >
            Clear
          </button>
        )}
      </form>

      {actionError && <p className="mt-4 text-red-400">{actionError}</p>}
      {error && summary && <p className="mt-4 text-red-400">{error}</p>}

      {attendees && attendees.length === 0 && (
        <p className="mt-6 text-gray-400">{applied ? 'No one matches that search.' : 'No tickets sold yet.'}</p>
      )}

      <div className="mt-4 space-y-2">
        {(attendees || []).map((t) => (
          <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-800 bg-gray-900 px-4 py-3">
            <div>
              <p className="font-semibold">{t.name} <span className="font-normal text-gray-400">· {t.type}</span></p>
              <p className="break-all text-sm text-gray-400">{t.email}</p>
              <p className="text-xs text-gray-500">
                Bought {t.boughtAt ? formatDate(t.boughtAt) : '—'}
                {t.enteredAt ? ` · Entered ${formatDate(t.enteredAt)}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <span className={`text-sm font-semibold ${statusStyle[t.status] || ''}`}>
                {t.status === 'VALID' ? (t.enteredAt ? 'Used' : 'Valid') : t.status}
              </span>
              {t.status === 'VALID' && !t.enteredAt && (
                <button
                  onClick={() => cancelTicket(t)}
                  disabled={busyId === t.id}
                  className="text-sm text-gray-400 hover:text-red-400 disabled:opacity-50"
                >
                  Cancel ticket
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      {attendees && attendees.length >= 500 && (
        <p className="mt-3 text-xs text-gray-500">Showing the latest 500. Use search, or download the CSV for everyone.</p>
      )}
    </div>
  );
}