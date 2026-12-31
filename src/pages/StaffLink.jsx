import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function StaffLink() {
  const { user, staffLogin } = useAuth();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [error, setError] = useState('');
  const started = useRef(false);
  // Don't silently log an organizer or customer out of their own account.
  const [ask] = useState(() => !!user && user.role !== 'SCANNER');

  async function go() {
    if (started.current) return;
    started.current = true;
    try {
      await staffLogin(hash.slice(1));
      navigate('/scan', { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    if (!ask) go();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-sm px-4 py-16 text-center">
      <h2 className="text-2xl font-bold">Door staff</h2>
      {error ? (
        <p className="mt-4 text-red-400">{error}</p>
      ) : ask ? (
        <>
          <p className="mt-4 text-gray-300">This phone is logged in as {user?.name}. Continue as door staff instead?</p>
          <button onClick={go} className="mt-6 w-full rounded-lg bg-purple-600 py-3 font-semibold hover:bg-purple-700">
            Continue as door staff
          </button>
        </>
      ) : (
        <p className="mt-4 text-gray-400">Opening the scanner...</p>
      )}
    </div>
  );
}
