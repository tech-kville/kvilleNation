import React, { createContext, useContext, useState, useEffect, useRef } from 'react';

const UserContext = createContext();

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

async function rosterAvailability(options = {}) {
  const res = await fetch(`${API_BASE_URL}/api/roster/availability`, {
    ...options,
    headers: {
      Authorization: `Bearer ${localStorage.getItem('token')}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!res.ok) throw new Error('Roster settings unavailable');
  const { enabled } = await res.json();
  if (typeof enabled !== 'boolean') throw new Error('Invalid roster setting');
  return enabled;
}

export const UserProvider = ({ children }) => {
  const [user, setUser] = useState({
    isAuthenticated: false,
    isLineMonitor: false,
    isSuperUser: false,
    firstName: null,
    lastName: null,
    email: null,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const rehydrateUser = async () => {
      const token = localStorage.getItem('token');

      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(`${API_BASE_URL}/api/profile/verify-token`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.ok) {
          const data = await response.json();
          setUser({
            isAuthenticated: true,
            isLineMonitor: data.isLineMonitor,
            isSuperUser: data.isSuperUser,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
          });
        } else {
          localStorage.removeItem('token'); // Clear invalid token
        }
      } catch (error) {
        localStorage.removeItem('token'); // Clear invalid token
      } finally {
        setLoading(false);
      }
    };

    rehydrateUser();
  }, []);

  const [rosterEnabled, setRosterEnabled] = useState(null);
  const requestId = useRef(0);
  const saving = useRef(false);

  useEffect(() => {
    if (!user.isAuthenticated) {
      requestId.current++;
      setRosterEnabled(null);
      return;
    }
    let active = true;
    async function refresh() {
      if (document.hidden || saving.current) return;
      const id = ++requestId.current;
      try {
        const enabled = await rosterAvailability();
        if (active && id === requestId.current) setRosterEnabled(enabled);
      } catch {
        // Keep an open draft intact on transient failures. The server gates every save.
        if (active && id === requestId.current) setRosterEnabled(prev => prev ?? 'unavailable');
      }
    }
    refresh();
    const timer = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [user.isAuthenticated]);

  async function changeRosterVisibility(enabled) {
    saving.current = true;
    const id = ++requestId.current;
    try {
      const result = await rosterAvailability({ method: 'PUT', body: JSON.stringify({ enabled }) });
      if (id === requestId.current) setRosterEnabled(result);
    } finally {
      saving.current = false;
    }
  }

  if (loading) {
    return <div>Loading...</div>;
  }

  return (
    <UserContext.Provider value={{ user, setUser, rosterEnabled, changeRosterVisibility }}>
      {children}
    </UserContext.Provider>
  );
};

// Create a custom hook for accessing UserContext
export const useUser = () => {
  return useContext(UserContext);
};

export default UserContext;