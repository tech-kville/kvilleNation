import React from 'react';
import RosterEditor, { ContactLink } from '../components/rosterEditor';
import { useUser } from '../userContext';
import { Navigate } from 'react-router-dom';
import useTent from '../useTent';

export default function TentRoster() {
  const { rosterEnabled } = useUser();
  if (rosterEnabled == null) return <p role="status">Checking availability…</p>;
  if (rosterEnabled !== true) return <Navigate to="/profile" replace />;
  return <RosterContent />;
}

function RosterContent() {
  const { tentInfo, setTentInfo, tentLoading, failed, busy } = useTent();
  return (
    <main className="roster-page">
      <h1>Tent Roster</h1>
      {tentLoading ? <p role="status">Loading roster…</p> : failed ? (
        <p role="alert">{busy || 'Couldn’t load your roster.'} <button onClick={() => window.location.reload()}>Retry</button></p>
      ) : tentInfo?.tent ? (
        <RosterEditor {...tentInfo} editWindow={tentInfo.window} onSaved={setTentInfo} />
      ) : <p>We couldn’t find a tent linked to your NetID.</p>}
      {tentInfo?.isCaptain ? <footer>
        To leave the tent as captain or transfer your role to another tent member, you must email <ContactLink />.
        You can also use this email for any other roster issues.
      </footer> : <footer>For roster issues, email <ContactLink />.</footer>}
    </main>
  );
}
