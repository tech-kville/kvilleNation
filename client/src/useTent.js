import { useState, useEffect } from 'react';

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

export function busyMessage(seconds) {
  return `Roster requests are busy right now. Please try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`;
}

export default function useTent() {
  const [tentInfo, setTentInfo] = useState(null);
  const [tentLoading, setTentLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function loadTent() {
      try {
        const res = await fetch(`${API_BASE_URL}/api/roster/my-tent`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
          signal: controller.signal,
        });
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (res.status === 429) setBusy(busyMessage(data.retryAfterSeconds || 30));
        if (!res.ok) throw new Error('Could not load tent');
        setTentInfo(data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setTentLoading(false);
      }
    }
    loadTent();
    return () => controller.abort();
  }, []);

  return { tentInfo, setTentInfo, tentLoading, failed, busy };
}
