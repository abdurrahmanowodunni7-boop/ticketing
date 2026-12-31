import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { API_URL, formatDate } from '../api';
import { useAuth } from '../auth.jsx';
import { bannerUrl } from '../image';

export default function Home() {
  const { user } = useAuth();
  // Visitors sign up as organizers first. Organizers go straight to the form.
  const createLink = !user
    ? '/organizer/signup'
    : user.role === 'ORGANIZER' || user.role === 'ADMIN' ? '/organizer/new' : '/organizer';
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetch(`${API_URL}/events`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load events');
        return res.json();
      })
      .then((data) => setEvents(data.events))
      .catch(() => setError('Could not load events. Is the server running?'))
      .finally(() => setLoading(false));
  }, []);

  // Matches the event name or the place.
  const words = search.trim().toLowerCase();
  const shown = words
    ? events.filter((e) => `${e.title} ${e.venue}`.toLowerCase().includes(words))
    : events;

  return (
    <>
      <section className="px-4 py-12 text-center sm:px-8 sm:py-20">
        <p className="mb-4 text-purple-400">YOUR NEXT EXPERIENCE STARTS HERE</p>
        <h2 className="mx-auto max-w-3xl text-3xl font-bold sm:text-5xl">
          Discover Events. Buy Tickets. Make Memories.
        </h2>
        <p className="mx-auto mt-6 max-w-xl text-gray-400">
          Find the hottest parties and events around you. Secure your ticket and
          get ready for an unforgettable experience.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a href="#events" className="rounded-lg bg-purple-600 px-8 py-3 font-semibold hover:bg-purple-700">
            Explore Events
          </a>
          {(!user || user.role !== 'SCANNER') && (
            <Link to={createLink} className="rounded-lg border border-purple-500 px-8 py-3 font-semibold text-purple-300 hover:bg-gray-900">
              Create Event
            </Link>
          )}
        </div>
        <Link to="/how-it-works" className="mt-4 inline-block font-semibold text-purple-300 underline hover:text-purple-200">
          See how it works
        </Link>
      </section>

      <section id="events" className="mx-auto max-w-5xl px-4 pb-24 sm:px-8">
        <h3 className="mb-4 text-2xl font-bold">Upcoming events</h3>
        {events.length > 0 && (
          <input
            type="search"
            aria-label="Search events"
            placeholder="Search by event name or place"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="mb-6 w-full rounded-lg border border-gray-700 bg-gray-900 px-4 py-3 [color-scheme:dark] sm:max-w-md"
          />
        )}

        {loading && <p className="text-gray-400">Loading events...</p>}
        {error && <p className="text-red-400">{error}</p>}
        {!loading && !error && events.length === 0 && (
          <p className="text-gray-400">No upcoming events yet.</p>
        )}

        {events.length > 0 && shown.length === 0 && (
          <p className="text-gray-400">No event matches "{search.trim()}".</p>
        )}

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((event) => (
            <Link
              key={event.id}
              to={`/events/${event.id}`}
              className="rounded-xl border border-gray-800 bg-gray-900 p-6 transition hover:border-purple-500"
            >
              {event.imageVersion && (
                <img src={bannerUrl(event.id, event.imageVersion)} alt="" className="mb-4 aspect-video w-full rounded-lg object-cover" />
              )}
              <p className="text-sm text-purple-400">{formatDate(event.startsAt)}</p>
              <h4 className="mt-2 text-xl font-semibold">{event.title}</h4>
              <p className="mt-1 text-gray-400">{event.venue}</p>
              {event.reentryEnabled && (
                <span className="mt-3 inline-block rounded-full bg-purple-900 px-3 py-1 text-xs text-purple-300">
                  Re-entry allowed
                </span>
              )}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}