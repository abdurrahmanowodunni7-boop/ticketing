import { createContext, useContext, useEffect, useState } from 'react';
import { API_URL } from './api';

const AuthContext = createContext(null);

function readStored() {
  try {
    return JSON.parse(localStorage.getItem('auth') || 'null');
  } catch {
    return null;
  }
}

async function post(path, body, token) {
  const res = await fetch(`${API_URL}/auth/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body || {}),
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    // no body
  }
  return { res, data };
}

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(readStored);

  function save(next) {
    if (next) localStorage.setItem('auth', JSON.stringify(next));
    else localStorage.removeItem('auth');
    setAuth(next);
  }

  function logout() {
    save(null);
  }

  // Old saved logins don't know if the email is verified, so ask the server once.
  useEffect(() => {
    // Door staff don't verify an email, so there is nothing to ask for them.
    if (!auth || !auth.token || (auth.user && (auth.user.emailVerified === true || auth.user.role === 'SCANNER'))) return;
    fetch(`${API_URL}/auth/me`, { headers: { Authorization: `Bearer ${auth.token}` } })
      .then((res) => {
        if (res.status === 401) {
          save(null);
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((d) => {
        if (d) save({ token: auth.token, user: d.user });
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(path, body) {
    const { res, data } = await post(path, body);
    if (!res.ok) {
      throw new Error(
        data.error === 'Invalid input'
          ? 'Please check your details. The password needs at least 8 characters.'
          : data.error || 'Something went wrong'
      );
    }
    save({ token: data.token, user: data.user });
  }

  async function authed(path, body) {
    const { res, data } = await post(path, body, auth && auth.token);
    if (res.status === 401) {
      logout();
      throw new Error('Your session expired. Please log in again.');
    }
    if (!res.ok) throw new Error(data.error || 'Something went wrong');
    return data;
  }

  const value = {
    user: auth ? auth.user : null,
    token: auth ? auth.token : null,
    login: (email, password) => submit('login', { email, password }),
    signup: (name, email, password, role) => submit('register', { name, email, password, role }),
    logout,
    logoutEverywhere: async () => {
      if (!window.confirm('Log this account out on every phone and computer?')) return;
      try {
        await authed('logout-all', {});
        logout();
      } catch (err) {
        window.alert(err.message);
      }
    },
    googleLogin: (credential, role) => submit('google', { credential, role }),
    staffLogin: (linkToken) => submit('staff-link', { token: linkToken }),
    verifyEmail: async (code) => {
      const data = await authed('verify-email', { code });
      save({ token: auth.token, user: data.user });
    },
    resendCode: () => authed('resend-code', {}),
    becomeOrganizer: async () => {
      const data = await authed('become-organizer', {});
      save({ token: auth.token, user: data.user });
    },
    forgotPassword: async (email) => {
      const { res, data } = await post('forgot-password', { email });
      if (!res.ok) throw new Error(data.error || 'Something went wrong');
    },
    resetPassword: async (email, code, password) => {
      const { res, data } = await post('reset-password', { email, code, password });
      if (!res.ok) throw new Error(data.error || 'Something went wrong');
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}