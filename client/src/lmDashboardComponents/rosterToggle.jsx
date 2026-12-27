import React, { useState } from 'react';
import { useUser } from '../userContext';

export default function RosterToggle() {
  const { rosterEnabled, changeRosterVisibility } = useUser();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function toggle() {
    setSaving(true);
    setError('');
    try {
      await changeRosterVisibility(!rosterEnabled);
    } catch {
      setError('Could not confirm the change. Refresh to check the current setting.');
    } finally {
      setSaving(false);
    }
  }

  if (rosterEnabled === 'unavailable') return <p role="alert">Tent Roster status unavailable. Refresh to retry.</p>;

  return (
    <div className="season-settings-card">
      <div className="season-settings-header">
        <h2>Tent Roster</h2>
        <p>Control member access separately from Season Settings. Each tent keeps its own editing deadline.</p>
      </div>
      <div className="season-status-row">
        <strong role="status">{rosterEnabled == null ? 'Checking availability…' :
          rosterEnabled ? 'Visible to signed-in users' : 'Hidden from signed-in users'}</strong>
        <button className="season-toggle-button" onClick={toggle} disabled={saving || rosterEnabled == null}>
          {saving ? 'Saving…' : rosterEnabled ? 'Hide Tent Roster' : 'Show Tent Roster'}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
