import { Link, useLocation } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { CONTACT_EMAIL, WHATSAPP_NUMBER, WHATSAPP_URL } from './contact';

const linkClass = 'text-gray-400 hover:text-purple-300';

function Column({ title, children, className }) {
  return (
    <div className={className}>
      <h2 className="mb-3 font-semibold text-gray-100">{title}</h2>
      <ul className="space-y-2">{children}</ul>
    </div>
  );
}

const Item = ({ to, children }) => (
  <li>
    <Link to={to} className={linkClass}>{children}</Link>
  </li>
);

export default function Footer() {
  const { user, logoutEverywhere } = useAuth();
  const { pathname } = useLocation();
  const scanning = pathname.startsWith('/scan'); // keep the door screen uncluttered
  const organizer = user && (user.role === 'ORGANIZER' || user.role === 'ADMIN');

  return (
    <footer className="mt-12 border-t border-gray-800 px-4 py-10 text-sm sm:px-8">
      {!scanning && (
        <div className="mx-auto grid max-w-5xl grid-cols-2 gap-8 lg:grid-cols-4">
          <div className="col-span-2 lg:col-span-1">
            <img src="/logo.svg" alt="" className="h-10 w-10" />
            <p className="mt-3 font-semibold text-gray-100">Raymond Ticketing</p>
            <p className="mt-2 text-gray-400">
              Buy tickets for parties and events, or sell tickets to your own. Every ticket has a QR code that is checked at the door.
            </p>
          </div>
          <Column title="Buy tickets">
            <Item to="/">Upcoming events</Item>
            <Item to="/my-tickets">My tickets</Item>
            <Item to="/how-it-works">How it works</Item>
          </Column>
          <Column title="Organize">
            <Item to={!user ? '/organizer/signup' : organizer ? '/organizer/new' : '/organizer'}>Create an event</Item>
            {organizer && <Item to="/organizer">My events</Item>}
            <Item to="/scan/login">Door staff login</Item>
          </Column>
          <Column title="Help and contact" className="col-span-2 lg:col-span-1">
            <li>
              <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" className={linkClass}>WhatsApp: {WHATSAPP_NUMBER}</a>
            </li>
            <li>
              <a href={`mailto:${CONTACT_EMAIL}`} className={`${linkClass} break-all`}>{CONTACT_EMAIL}</a>
            </li>
            <li className="text-gray-400">Payments are handled by Paystack.</li>
          </Column>
        </div>
      )}
      <div className="mx-auto mt-8 flex max-w-5xl flex-wrap items-center justify-center gap-x-4 gap-y-2 text-gray-500">
        <span>© {new Date().getFullYear()} Raymond Ticketing</span>
        <Link to="/terms" className="underline hover:text-gray-300">Terms and Refunds</Link>
        <Link to="/privacy" className="underline hover:text-gray-300">Privacy Policy</Link>
        {user && (
          <button onClick={logoutEverywhere} className="underline hover:text-gray-300">Log out all devices</button>
        )}
      </div>
    </footer>
  );
}
