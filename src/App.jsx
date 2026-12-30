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
      <nav className="flex flex-wrap items-center justify-between gap-3 px-8 py-5">
        <Link to="/" className="text-2xl font-bold text-purple-400">
          Raymond Ticketing
        </Link>

        <div className="flex gap-6">
          <Link to="/" className="hover:text-purple-400">Explore</Link>
          <Link to="/my-tickets" className="hover:text-purple-400">My Tickets</Link>
          {isOrganizer && <Link to="/organizer" className="hover:text-purple-400">Organizer</Link>}
          {canScan && <Link to="/scan" className="hover:text-purple-400">Scan</Link>}
        </div>

        {user ? (
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-400">{user.name}</span>
            <button onClick={logout} className="rounded-lg bg-gray-800 px-4 py-2 hover:bg-gray-700">
              Log out
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Link to="/login" className="hover:text-purple-400">Log in</Link>
            <Link to="/signup" className="rounded-lg bg-purple-600 px-5 py-2 hover:bg-purple-700">
              Sign up
            </Link>
          </div>
        )}
      </nav>

      {user && user.emailVerified === false && (
        <div className="bg-yellow-950 px-8 py-2 text-center text-sm text-yellow-200">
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