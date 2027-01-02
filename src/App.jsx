import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import HowItWorks from './pages/HowItWorks';
import Privacy from './pages/Privacy';
import Terms from './pages/Terms';
import Admin from './pages/Admin';
import { WHATSAPP_URL } from './contact';
import Home from './pages/Home';
import EventDetails from './pages/EventDetails';
import Tickets from './pages/Tickets';
import Scanner from './pages/Scanner';
import PaymentCallback from './pages/PaymentCallback';
import Auth from './pages/Auth';
import MyTickets from './pages/MyTickets';
import VerifyEmail from './pages/VerifyEmail';
import ForgotPassword from './pages/ForgotPassword';
import StaffLink from './pages/StaffLink';
import OrganizerDashboard from './pages/OrganizerDashboard';
import OrganizerNewEvent from './pages/OrganizerNewEvent';
import OrganizerPayout from './pages/OrganizerPayout';
import OrganizerEvent from './pages/OrganizerEvent';
import OrganizerAttendees from './pages/OrganizerAttendees';
import { useAuth } from './auth.jsx';

const ICONS = {
  explore: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM16 8l-2 6-6 2 2-6z',
  ticket: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v10',
  calendar: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10',
  staff: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  logout: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
  admin: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.500-1-8-4-8-9V6l8-3zM8.5 12l2.5 2.5 4.500-4.500',
};

function Icon({ name, className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

// A small word stays under each icon so new visitors know what it does.
function NavItem({ to, label, icon }) {
  return (
    <NavLink
      to={to}
      end={to === '/' || to === '/scan'}
      className={({ isActive }) =>
        `flex flex-col items-center gap-1 hover:text-purple-400 ${isActive ? 'text-purple-400' : ''}`
      }
    >
      <Icon name={icon} className="h-6 w-6 md:hidden" />
      <span className="text-[11px] md:text-base">{label}</span>
    </NavLink>
  );
}

function App() {
  const { user, logout, logoutEverywhere } = useAuth();
  const { pathname } = useLocation();
  const isOrganizer = user && (user.role === 'ORGANIZER' || user.role === 'ADMIN');
  const canScan = user && (user.role === 'SCANNER' || isOrganizer);

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <nav className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8 sm:py-5">
        <Link to="/" aria-label="Raymond Ticketing, home">
          <img src="/logo.svg" alt="Raymond Ticketing" className="h-12 w-12 sm:h-14 sm:w-14" />
        </Link>

        {/* Icons on a phone, words on a bigger screen. */}
        <div className="order-last flex w-full justify-around md:order-none md:w-auto md:gap-6">
          {/* Door staff only scan. */}
          {user?.role !== 'SCANNER' && <NavItem to="/" label="Explore" icon="explore" />}
          {user?.role !== 'SCANNER' && <NavItem to="/my-tickets" label="My Tickets" icon="ticket" />}
          {isOrganizer && <NavItem to="/organizer" label="My Events" icon="calendar" />}
          {canScan && <NavItem to="/scan" label="Scan" icon="scan" />}
          {user?.isAdmin && <NavItem to="/admin" label="Admin" icon="admin" />}
          {!user && <NavItem to="/scan/login" label="Staff login" icon="staff" />}
        </div>

        {user ? (
          <div className="flex items-center gap-2 sm:gap-4">
            <span className="max-w-[8rem] truncate text-sm text-gray-400 sm:max-w-xs">{user.name}</span>
            <button onClick={logout} aria-label="Log out" title="Log out" className="rounded-lg bg-gray-800 px-3 py-2 hover:bg-gray-700 sm:px-4">
              <Icon name="logout" className="h-5 w-5 md:hidden" />
              <span className="hidden md:inline">Log out</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 sm:gap-3">
            <Link to="/login" className="hover:text-purple-400">Log in</Link>
            <Link to="/signup" className="rounded-lg bg-purple-600 px-3 py-2 hover:bg-purple-700 sm:px-5">
              Sign up
            </Link>
          </div>
        )}
      </nav>

      {user && user.role !== 'SCANNER' && user.emailVerified === false && (
        <div className="bg-yellow-950 px-4 py-2 sm:px-8 text-center text-sm text-yellow-200">
          Verify your email to buy tickets.{' '}
          <Link to="/verify-email" className="font-semibold underline">Enter your code</Link>
        </div>
      )}

      <Routes>
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/" element={<Home />} />
        <Route path="/events/:id" element={<EventDetails />} />
        <Route path="/tickets/:orderId" element={<Tickets />} />
        <Route path="/my-tickets" element={<MyTickets />} />
        <Route path="/scan" element={<Scanner />} />
        <Route path="/scan/login" element={<Auth mode="login" staff />} />
        <Route path="/scan/link" element={<StaffLink />} />
        <Route path="/payment/callback" element={<PaymentCallback />} />
        <Route path="/login" element={<Auth mode="login" />} />
        <Route path="/signup" element={<Auth mode="signup" />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/organizer/signup" element={<Auth mode="signup" role="ORGANIZER" />} />
        <Route path="/organizer" element={<OrganizerDashboard />} />
        <Route path="/organizer/new" element={<OrganizerNewEvent />} />
        <Route path="/organizer/payout" element={<OrganizerPayout />} />
        <Route path="/organizer/events/:id" element={<OrganizerEvent />} />
        <Route path="/organizer/events/:id/attendees" element={<OrganizerAttendees />} />
      </Routes>

      <footer className="px-4 pt-10 text-center text-sm text-gray-500">
        <Link to="/terms" className="underline hover:text-gray-300">Terms and Refunds</Link>
        <span className="mx-2">·</span>
        <Link to="/privacy" className="underline hover:text-gray-300">Privacy Policy</Link>
        {user && (
          <>
            <span className="mx-2">·</span>
            <button onClick={logoutEverywhere} className="underline hover:text-gray-300">Log out all devices</button>
          </>
        )}
      </footer>

      {/* Help button on every page except the scanner, where it would get in the way. */}
      {!pathname.startsWith('/scan') && (
        <>
          <div className="h-20" />
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="Get help on WhatsApp"
            className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-green-600 px-4 py-3 font-semibold shadow-lg hover:bg-green-700"
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 21l2.1-5.4A8.5 8.5 0 1 1 21 11.5z" />
            </svg>
            Help
          </a>
        </>
      )}
    </div>
  );
}

export default App;