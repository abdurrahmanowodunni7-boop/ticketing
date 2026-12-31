import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { API_URL } from '../api';
import { useAuth } from '../auth.jsx';
import { uploadBanner } from '../image';

const input = 'w-full rounded-lg border border-gray-700 bg-gray-900 px-4 py-3';

export default function OrganizerNewEvent() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [description, setDescription] = useState('');
  const [reentry, setReentry] = useState(false);
  const [banner, setBanner] = useState(null);
  const [staff, setStaff] = useState([]);
  const [payoutReady, setPayoutReady] = useState(true);

  // Say it before they fill the form: an event can't go live without a payout account.
  useEffect(() => {
    if (!token) return;
    fetch(`${API_URL}/banking/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (d) setPayoutReady(d.ready);
      })
      .catch(() => {});
  }, [token]);
  const [tickets, setTickets] = useState([{ name: '', price: '', quantity: '' }]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Remember progress so a retry never creates a second copy of the event.
  const createdId = useRef(null);
  const createdTypes = useRef(0);

  function updateTicket(i, field, value) {
    setTickets((prev) => prev.map((t, idx) => (idx === i ? { ...t, [field]: value } : t)));
  }

  async function call(path, body) {
    const res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    if (res.status === 401) {
      logout();
      throw new Error('Your session expired. Please log in again.');
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Something went wrong');
    return data;
  }

  async function submit(e) {
    e.preventDefault();
    setError('');

    if (title.trim().length < 3) return setError('Give the event a title (at least 3 characters).');
    if (venue.trim().length < 2) return setError('Enter the venue.');
    if (!date) return setError('Choose the event date.');
    if (!time) return setError('Choose the start time, including AM or PM if shown.');
    const when = new Date(`${date}T${time}`);
    if (Number.isNaN(when.getTime())) return setError('Check the date and time.');
    if (when <= new Date()) return setError('The event must start in the future.');

    const parsed = [];
    for (const [i, t] of tickets.entries()) {
      const price = Number(t.price);
      const quantity = Number(t.quantity);
      if (t.name.trim().length < 2) return setError(`Ticket ${i + 1}: enter a name, for example Regular or VIP.`);
      if (!(price >= 100)) return setError(`Ticket ${i + 1}: the price must be at least ₦100.`);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) {
        return setError(`Ticket ${i + 1}: enter how many tickets you are selling.`);
      }
      parsed.push({ name: t.name.trim(), priceKobo: Math.round(price * 100), quantity });
    }

    const staffNames = staff.map((n) => n.trim()).filter(Boolean);
    if (staffNames.some((n) => n.length < 2)) return setError('Each staff name needs at least 2 letters.');

    setBusy(true);
    try {
      if (!createdId.current) {
        const data = await call('/events', {
          title: title.trim(),
          venue: venue.trim(),
          description: description.trim() || undefined,
          startsAt: when.toISOString(),
          reentryEnabled: reentry,
        });
        createdId.current = data.event.id;
      }
      for (let i = createdTypes.current; i < parsed.length; i++) {
        await call(`/events/${createdId.current}/ticket-types`, parsed[i]);
        createdTypes.current = i + 1;
      }
      // From here the event is saved, so a problem is reported instead of stopping.
      const id = createdId.current;
      const problems = [];
      if (banner) {
        try {
          await uploadBanner(id, banner, token);
        } catch (err) {
          problems.push(`Picture not added: ${err.message}`);
        }
      }
      for (const name of staffNames) {
        try {
          await call('/staff', { eventId: id, name });
        } catch (err) {
          problems.push(`${name} not added: ${err.message}`);
        }
      }
      let live = true;
      try {
        await call(`/events/${id}/publish`, {});
      } catch (err) {
        live = false;
        problems.push(`Your event is saved but not live yet: ${err.message}`);
      }
      navigate(`/organizer/events/${id}`, { replace: true, state: { created: live, problems } });
    } catch (err) {
      setError(
        createdId.current
          ? `${err.message} Press the button again to finish creating your event.`
          : err.message
      );
      setBusy(false);
    }
  }

  if (!token) return <Navigate to="/login" state={{ from: '/organizer/new' }} replace />;
  if (!user || (user.role !== 'ORGANIZER' && user.role !== 'ADMIN')) {
    return <Navigate to="/organizer" replace />;
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-8 sm:py-12">
      <Link to="/organizer" className="text-sm text-purple-400 hover:underline">← Your events</Link>
      <h2 className="mt-4 text-3xl font-bold">Create an event</h2>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <input className={input} placeholder="Event title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className={input} placeholder="Venue (for example: Eko Hotel, Victoria Island)" value={venue} onChange={(e) => setVenue(e.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="event-date" className="mb-1 block font-semibold">Event date</label>
            <input id="event-date" className={`${input} [color-scheme:dark]`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <p className="mt-1 text-sm text-gray-400">Tap the calendar icon to pick the day.</p>
          </div>
          <div>
            <label htmlFor="event-time" className="mb-1 block font-semibold">Start time</label>
            <input id="event-time" className={`${input} [color-scheme:dark]`} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            <p className="mt-1 text-sm text-gray-400">For example, 07:00 PM for 7 in the evening.</p>
          </div>
        </div>
        <textarea
          className={input}
          rows={4}
          placeholder="Description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div>
          <label htmlFor="event-banner" className="mb-1 block font-semibold">Party flyer or banner (optional)</label>
          <input
            id="event-banner"
            className={input}
            type="file"
            accept="image/*"
            onChange={(e) => setBanner(e.target.files[0] || null)}
          />
        </div>

        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={reentry}
            disabled={!!createdId.current}
            onChange={(e) => setReentry(e.target.checked)}
          />
          <span>Allow re-entry (guests can leave and come back up to 2 times)</span>
        </label>

        <h3 className="pt-4 text-xl font-bold">Tickets</h3>
        <p className="text-sm text-gray-400">
          Set the price you want to receive. The platform's service fee and payment fee are added on top for the buyer.
        </p>

        {tickets.map((t, i) => (
          <div key={i} className="grid grid-cols-12 items-center gap-2">
            <input
              className={`${input} col-span-12 sm:col-span-5`}
              placeholder="Name (Regular, VIP)"
              value={t.name}
              onChange={(e) => updateTicket(i, 'name', e.target.value)}
            />
            <input
              className={`${input} col-span-5 sm:col-span-3`}
              type="number"
              min="100"
              placeholder="Price ₦"
              value={t.price}
              onChange={(e) => updateTicket(i, 'price', e.target.value)}
            />
            <input
              className={`${input} col-span-6 sm:col-span-3`}
              type="number"
              min="1"
              placeholder="How many"
              value={t.quantity}
              onChange={(e) => updateTicket(i, 'quantity', e.target.value)}
            />
            <button
              type="button"
              onClick={() => setTickets((prev) => prev.filter((_, idx) => idx !== i))}
              disabled={tickets.length === 1 || createdId.current}
              className="col-span-1 text-xl text-gray-400 hover:text-red-400 disabled:opacity-30"
              aria-label="Remove ticket"
            >
              ×
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={() => setTickets((prev) => [...prev, { name: '', price: '', quantity: '' }])}
          disabled={createdId.current}
          className="text-sm text-purple-400 hover:underline disabled:opacity-40"
        >
          + Add another ticket type
        </button>

        <h3 className="pt-4 text-xl font-bold">Door staff (optional)</h3>
        <p className="text-sm text-gray-400">
          People who will scan tickets. After you create the event, copy each person's link and send it to them.
        </p>
        {staff.map((name, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              className={input}
              placeholder="Staff name"
              value={name}
              onChange={(e) => setStaff((prev) => prev.map((n, idx) => (idx === i ? e.target.value : n)))}
            />
            <button
              type="button"
              onClick={() => setStaff((prev) => prev.filter((_, idx) => idx !== i))}
              className="px-2 text-xl text-gray-400 hover:text-red-400"
              aria-label="Remove staff"
            >
              ×
            </button>
          </div>
        ))}
        <button type="button" onClick={() => setStaff((prev) => [...prev, ''])} className="text-sm text-purple-400 hover:underline">
          + Add staff
        </button>

        {!payoutReady && (
          <p className="rounded-lg border border-yellow-700 bg-yellow-950 p-4 text-yellow-200">
            Your event can't go live until you add a payout account.{' '}
            <Link to="/organizer/payout" className="font-semibold underline">Add it first</Link>
          </p>
        )}

        {error && <p className="text-red-400">{error}</p>}

        <button
          disabled={busy}
          className="w-full rounded-lg bg-purple-600 py-3 text-lg font-semibold hover:bg-purple-700 disabled:bg-gray-700"
        >
          {busy ? 'Creating...' : 'Create event'}
        </button>
        <p className="text-center text-xs text-gray-500">
          Your event goes live for everyone as soon as you create it.
        </p>
      </form>
    </div>
  );
}