import { Link, Route, Routes } from 'react-router-dom';
import Home from './pages/Home';
import EventDetails from './pages/EventDetails';
import Tickets from './pages/Tickets';
import Scanner from './pages/Scanner';
import PaymentCallback from './pages/PaymentCallback';
import Auth from './pages/Auth';
import MyTickets from './pages/MyTickets';
import VerifyEmail from './pages/VerifyEmail';
import ForgotPassword from './pages/ForgotPassword';
import OrganizerDashboard from './pages/OrganizerDashboard';
import OrganizerNewEvent from './pages/OrganizerNewEvent';
import OrganizerPayout from './pages/OrganizerPayout';
import OrganizerEvent from './pages/OrganizerEvent';
import OrganizerAttendees from './pages/OrganizerAttendees';
import { useAuth } from './auth.jsx';

function App() {
  const { user, logout } = useAuth();
  const isOrganizer = user && (user.role === 'ORGANIZER' || user.role === 'ADMIN');
  const canScan = user && (user.role === 'SCANNER' || isOrganizer);

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <nav className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8 sm:py-5">
        <Link to="/" className="text-lg font-bold text-purple-400 sm:text-2xl">
          Raymond Ticketing
        </Link>

        <div className="order-last flex w-full justify-center gap-6 md:order-none md:w-auto">
          <Link to="/" className="hover:text-purple-400">Explore</Link>
          <Link to="/my-tickets" className="hover:text-purple-400">My Tickets</Link>
          {isOrganizer && <Link to="/organizer" className="hover:text-purple-400">Organizer</Link>}
          {canScan && <Link to="/scan" className="hover:text-purple-400">Scan</Link>}
          {!user && <Link to="/scan/login" className="hover:text-purple-400">Staff login</Link>}
        </div>

        {user ? (
          <div className="flex items-center gap-2 sm:gap-4">
            <span className="max-w-[8rem] truncate text-sm text-gray-400 sm:max-w-xs">{user.name}</span>
            <button onClick={logout} className="rounded-lg bg-gray-800 px-3 py-2 hover:bg-gray-700 sm:px-4">
              Log out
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
        <Route path="/" element={<Home />} />
        <Route path="/events/:id" element={<EventDetails />} />
        <Route path="/tickets/:orderId" element={<Tickets />} />
        <Route path="/my-tickets" element={<MyTickets />} />
        <Route path="/scan" element={<Scanner />} />
        <Route path="/scan/login" element={<Auth mode="login" staff />} />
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
    </div>
  );
}

export default App;