import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { API_URL, formatDate, formatNaira } from '../api';
import { useAuth } from '../auth.jsx';

const input = 'w-full rounded-lg border border-gray-700 bg-gray-900 px-4 py-3';

export default function OrganizerEvent() {
  const { id } = useParams();
  const { user, token, logout } = useAuth();

  const [event, setEvent] = useState(null);
  const [staff, setStaff] = useState([]);
  const [loadError, setLoadError] = useState('');

  const [tName, setTName] = useState('');
  const [tPrice, setTPrice] = useState('');
  const [tQty, setTQty] = useState('');
  const [ticketError, setTicketError] = useState('');

  const [sName, setSName] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sPassword, setSPassword] = useState('');
  const [staffError, setStaffError] = useState('');
  const [busy, setBusy] = useState(false);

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

  async function load() {
    try {
      const d = await api('/organizer/events');
      const found = d.events.find((e) => e.id === id);
      if (!found) {
        setLoadError('Event not found.');
        return;
      }
      setEvent(found);
      const s = await api(`/staff?eventId=${id}`);
      setStaff(s.scanners);
    } catch (err) {
      setLoadError(err.message);
    }
  }

  const allowed = user && (user.role === 'ORGANIZER' || user.role === 'ADMIN');

  useEffect(() => {
    if (token && allowed) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, token, allowed]);

  async function addTicket(e) {
    e.preventDefault();
    setTicketError('');
    const price = Number(tPrice);
    const quantity = Number(tQty);
    if (tName.trim().length < 2) return setTicketError('Enter a name, for example Regular or VIP.');
    if (!(price >= 100)) return setTicketError('The price must be at least ₦100.');
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) {
      return setTicketError('Enter how many tickets you are selling.');
    }
    setBusy(true);
    try {
      await api(`/events/${id}/ticket-types`, {
        method: 'POST',
        body: JSON.stringify({ name: tName.trim(), priceKobo: Math.round(price * 100), quantity }),
      });
      setTName('');
      setTPrice('');
      setTQty('');
      await load();
    } catch (err) {
      setTicketError(err.message);
    }
    setBusy(false);
  }

  async function addStaff(e) {
    e.preventDefault();
    setStaffError('');
    if (sName.trim().length < 2) return setStaffError('Enter the staff member\'s name.');
    if (!/^\S+@\S+\.\S+$/.test(sEmail.trim())) return setStaffError('Enter a valid email.');
    if (sPassword && sPassword.length < 8) return setStaffError('The password needs at least 8 characters.');
    setBusy(true);
    try {
      await api('/staff', {
        method: 'POST',
        body: JSON.stringify({
          eventId: id,
          name: sName.trim(),
          email: sEmail.trim(),
          password: sPassword || undefined,
        }),
      });
      setSName('');
      setSEmail('');
      setSPassword('');
      await load();
    } catch (err) {
      setStaffError(err.message);
    }
    setBusy(false);
  }

  async function removeStaff(scannerId) {
    setStaffError('');
    try {
      await api(`/staff/${id}/${scannerId}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setStaffError(err.message);
    }
  }

  if (!token) return <Navigate to="/login" state={{ from: `/organizer/events/${id}` }} replace />;
  if (!allowed) return <Navigate to="/organizer" replace />;
  if (loadError) return <p className="px-8 py-16 text-red-400">{loadError}</p>;
  if (!event) return <p className="px-8 py-16 text-gray-400">Loading...</p>;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-8 sm:py-12">
      <Link to="/organizer" className="text-sm text-purple-400 hover:underline">← Your events</Link>
      <h2 className="mt-4 text-3xl font-bold">{event.title}</h2>
      <p className="mt-1 text-gray-400">{event.venue} · {formatDate(event.startsAt)}</p>
      <p className="mt-1 text-sm text-gray-500">Status: {event.status}</p>
            <Link to={`/organizer/events/${id}/attendees`} className="mt-4 inline-block rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold hover:bg-purple-700">
        Sales and attendees
      </Link>

      <h3 className="mt-10 text-2xl font-bold">Tickets</h3>
      <div className="mt-4 space-y-2">
        {event.ticketTypes.length === 0 && <p className="text-gray-500">No ticket types yet.</p>}
        {event.ticketTypes.map((t) => (
          <div key={t.id} className="flex justify-between gap-3 rounded-lg border border-gray-800 bg-gray-900 px-4 py-3">
            <span>{t.name} · {formatNaira(t.priceKobo)}</span>
            <span className="text-gray-400">{t.sold}/{t.quantity} sold</span>
          </div>
        ))}
      </div>

      <form onSubmit={addTicket} className="mt-4 space-y-3">
        <p className="text-sm text-gray-400">Add a ticket type. Service and payment fees are added on top for the buyer.</p>
        <div className="grid grid-cols-12 gap-2">
          <input className={`${input} col-span-12 sm:col-span-5`} placeholder="Name (Regular, VIP)" value={tName} onChange={(e) => setTName(e.target.value)} />
          <input className={`${input} col-span-6 sm:col-span-3`} type="number" min="100" placeholder="Price ₦" value={tPrice} onChange={(e) => setTPrice(e.target.value)} />
          <input className={`${input} col-span-6 sm:col-span-4`} type="number" min="1" placeholder="How many" value={tQty} onChange={(e) => setTQty(e.target.value)} />
        </div>
        {ticketError && <p className="text-red-400">{ticketError}</p>}
        <button disabled={busy} className="rounded-lg bg-purple-600 px-5 py-2 font-semibold hover:bg-purple-700 disabled:bg-gray-700">
          Add ticket type
        </button>
      </form>

      <h3 className="mt-12 text-2xl font-bold">Door staff</h3>
      <p className="mt-1 text-sm text-gray-400">
        Staff can scan tickets for this event only. Send them the link below, and the email and password you set here.
      </p>
      <p className="mt-2 break-all rounded-lg bg-gray-900 px-4 py-3 text-sm text-purple-300">{window.location.origin}/scan/login</p>
      <div className="mt-4 space-y-2">
        {staff.length === 0 && <p className="text-gray-500">No staff added yet.</p>}
        {staff.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-3 rounded-lg border border-gray-800 bg-gray-900 px-4 py-3">
            <span className="min-w-0 break-all">{s.name} · <span className="text-gray-400">{s.email}</span></span>
            <button onClick={() => removeStaff(s.id)} className="text-sm text-gray-400 hover:text-red-400">Remove</button>
          </div>
        ))}
      </div>

      <form onSubmit={addStaff} className="mt-4 space-y-3">
        <input className={input} placeholder="Name" value={sName} onChange={(e) => setSName(e.target.value)} />
        <input className={input} type="email" placeholder="Email" value={sEmail} onChange={(e) => setSEmail(e.target.value)} />
        <input
          className={input}
          type="text"
          placeholder="Password (8+ characters)"
          value={sPassword}
          onChange={(e) => setSPassword(e.target.value)}
        />
        <p className="text-xs text-gray-500">Leave the password empty if they already have a scanner account.</p>
        {staffError && <p className="text-red-400">{staffError}</p>}
        <button disabled={busy} className="rounded-lg bg-purple-600 px-5 py-2 font-semibold hover:bg-purple-700 disabled:bg-gray-700">
          Add staff
        </button>
      </form>
    </div>
  );
}