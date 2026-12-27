import React, { useEffect, useRef, useState } from 'react';
import { FiRepeat, FiUserPlus, FiUserMinus } from 'react-icons/fi';
import { busyMessage } from '../useTent';
import '../styles/rosterEditor.css';

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;
const CONTACT = 'tenting.kville@gmail.com';
const MAX_MEMBERS = 12;

/**
 * The one place the "email the VPs" fallback is written. Every blocked action
 * and every unexpected response routes through here, so a captain always has
 * somewhere to go.
 */
export function InfoBox({ tone = 'info', children, action }) {
  return (
    <div className={`roster-info roster-info-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <div className="roster-info-body">{children}</div>
      {action}
    </div>
  );
}

export function ContactLink() {
  return <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;
}

function formatWindowDate(iso) {
  if (!iso) return null;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(iso));
}

function ApprovalNote() {
  return (
    <>All changes after five days require approval from the VPs of Tenting and/or Head Line Monitors. Please email <ContactLink />.</>
  );
}

function saveFailure(stale = false) {
  return {
    tone: 'error',
    body: <>Your roster changes were unable to be saved. Please email <ContactLink /> to update your roster.</>,
    action: stale && <button type="button" onClick={() => window.location.reload()}>Reload current roster</button>,
  };
}

/** Why this roster is read-only, phrased for the captain. */
function readOnlyMessage(reason, window) {
  switch (reason) {
    case 'not-captain':
      return 'Only the captain can edit this roster. Contact your captain to request a change.';
    case 'window-closed':
      return (
        <>
          Roster editing closed on {formatWindowDate(window?.closesAt)}. <ApprovalNote />
        </>
      );
    case 'not-started':
      return (
        <>
          Your tent hasn't started tenting yet. You'll be able to edit your roster here
          starting {formatWindowDate(window?.opensAt)}.
        </>
      );
    case 'temporarily-locked':
      return (
        <>
          Roster changes are temporarily locked. Please try again in 30 minutes or email{' '}
          <ContactLink /> with your requested roster change.
        </>
      );
    case 'no-start-date':
      return (
        <>
          We don't have a start date on file for your tent, so roster editing isn't
          available. Please email <ContactLink />.
        </>
      );
    default:
      return (
        <>
          Roster editing isn't available for your tent right now. Please email <ContactLink />.
        </>
      );
  }
}

const actions = [
  ['Swap', FiRepeat],
  ['Add', FiUserPlus],
  ['Remove', FiUserMinus],
];

const id = member => member.netID.trim().toLowerCase();
const describe = member => member.name + ' (' + member.netID + ')';

export default function RosterEditor({ tent, isCaptain, canEdit, reason, editWindow, dataProblem, onSaved }) {
  const savedRoster = tent.roster;
  const captain = tent.captain.trim().toLowerCase();
  const [step, setStep] = useState('home');
  const [action, setAction] = useState('');
  const [changes, setChanges] = useState([]);
  const [selected, setSelected] = useState([]);
  const [entries, setEntries] = useState([]);
  const [count, setCount] = useState(1);
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);
  const heading = useRef(null);

  useEffect(() => {
    heading.current.focus();
  }, [step]);

  // Keep each replacement paired with its original member for undo and ordering.
  const draft = savedRoster.flatMap(member => {
    const change = changes.find(c => c.before === member);
    if (!change) return [member];
    return change.after ? [change.after] : [];
  }).concat(changes.filter(c => !c.before).map(c => c.after));
  const available = savedRoster.filter(member => id(member) !== captain);
  const spaces = MAX_MEMBERS - draft.length;
  const editable = isCaptain && canEdit && !dataProblem;

  function go(next) {
    setNotice(null);
    setStep(next);
  }

  function begin(type) {
    setAction(type);
    setSelected([]);
    setEntries([]);
    setCount(1);
    go('choose');
  }

  function advance() {
    if (action === 'Remove') {
      setChanges(selected.map(before => ({ action, before })));
      go('review');
      return;
    }
    const targets = action === 'Swap' ? selected : Array(count).fill(null);
    setEntries(targets.map((before, i) => ({
      before,
      ...(entries.find((entry, index) => before ? entry.before === before : index === i)
        || { name: '', netID: '' }),
    })));
    go('details');
  }

  function review(event) {
    event.preventDefault();
    const used = new Set(savedRoster.map(id));
    const batch = [];
    for (const entry of entries) {
      const after = { name: entry.name.trim(), netID: entry.netID.trim() };
      if (!after.name || !after.netID || after.name.includes(',') || after.netID.includes(',')) {
        setNotice({ tone: 'warn', body: 'Enter a name and NetID without commas for each member.' });
        return;
      }
      if (used.has(id(after))) {
        setNotice({ tone: 'warn', body: after.netID + ' is already on the roster or in your changes.' });
        return;
      }
      used.add(id(after));
      batch.push({ action, before: entry.before, after });
    }
    setChanges(batch);
    go('review');
  }

  async function handleSave() {
    setSaving(true);
    setNotice(null);

    try {
      const response = await fetch(`${API_BASE_URL}/api/roster/my-tent`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({
          tentId: tent.id,
          roster: draft,
          // Echo back exactly what we loaded so the server can detect a
          // concurrent edit made directly in Airtable.
          expectedMembers: savedRoster.map((m) => m.name).join(', '),
          expectedNetIDs: savedRoster.map((m) => m.netID).join(', '),
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (data?.code === 'cross-tent') {
        setNotice({ tone: 'warn', body: <>
          Already registered in another tent: <strong>{data.netIDs.join(', ')}</strong>. No changes were saved.
          Undo the affected changes or email <ContactLink /> for help.
        </> });
        return;
      }
      if (response.status === 429) {
        setNotice({ tone: 'warn', body: busyMessage(data?.retryAfterSeconds || 30) });
        return;
      }
      if (data?.code === 'temporarily-locked') {
        setNotice({ tone: 'warn', body: readOnlyMessage(data.code) });
        return;
      }
      if (!response.ok || !Array.isArray(data?.tent?.roster)) {
        setNotice(saveFailure(data?.code === 'stale'));
        return;
      }

      setChanges([]);
      setStep('home');
      setNotice({ tone: 'success', body: 'Your roster changes are complete.' });
      onSaved(data);
    } catch {
      setNotice(saveFailure());
    } finally {
      setSaving(false);
    }
  }

  const titles = {
    home: tent.name || 'Your tent',
    review: 'Review changes',
    choose: action === 'Add' ? 'How many members would you like to add?' :
      action === 'Swap' ? 'Who are you swapping out?' : 'Who are you removing?',
    details: action === 'Swap' ? 'Enter replacement details' : 'Enter new member details',
  };

  return (
    <>
      <div className="rc-row">
        <h2 tabIndex="-1" ref={heading}>{titles[step]}</h2>
        <span className="rc-badge">{draft.length} / {MAX_MEMBERS} members</span>
      </div>

      {step === 'home' && (
        <>
          {(tent.order || tent.type || tent.numberOfMisses != null) && (
            <div className="rc-summary">
              {tent.order && <span>Order <strong>{tent.order}</strong></span>}
              {tent.type && <span>Type <strong>{tent.type}</strong></span>}
              {tent.numberOfMisses != null && <span>Misses <strong>{tent.numberOfMisses}</strong></span>}
            </div>
          )}
          {notice && <InfoBox tone={notice.tone}>{notice.body}</InfoBox>}
          {dataProblem ? <InfoBox tone="warn">Editing is paused because this roster needs a correction. Please email <ContactLink /> for help.</InfoBox>
            : !editable ? <InfoBox>{readOnlyMessage(isCaptain ? reason : 'not-captain', editWindow)}</InfoBox>
            : editWindow?.closesAt && <p>
              The captain can edit this roster through <strong>{formatWindowDate(editWindow.closesAt)} at 11:59 p.m. ET</strong>.{' '}
              <ApprovalNote />
            </p>}
        </>
      )}

      {step === 'review' && (
        <>
          <p>Nothing is saved until you confirm. Undo individual changes or confirm this batch to return to your roster.</p>
          {changes.map(change => (
            <div className="rc-row rc-change" key={id(change.before || change.after)}>
              <strong>{change.action}</strong>
              <span>
                {change.before && describe(change.before)}
                {change.action === 'Swap' && ' → '}
                {change.after && describe(change.after)}
              </span>
              <button disabled={saving} aria-label={'Undo ' + change.action + ' of ' + describe(change.before || change.after)}
                onClick={() => {
                  setChanges(changes.filter(c => c !== change));
                  go(changes.length === 1 ? 'home' : 'review');
                }}>Undo</button>
            </div>
          ))}
        </>
      )}

      {step === 'home' && editable && (
        <div className="rc-actions">
          {actions.map(([type, Icon]) => {
            if (type === 'Add' && spaces <= 0) return null;
            return (
              <button key={type} disabled={saving || (type !== 'Add' && !available.length)}
                onClick={() => begin(type)}>
                <Icon aria-hidden="true" />{type} a tent member
              </button>
            );
          })}
        </div>
      )}

      {step === 'home' && (
        <table>
          <thead><tr><th>Name</th><th>NetID</th></tr></thead>
          <tbody>
            {savedRoster.map((member, index) => (
              <tr key={index}>
                <td>{member.name || '—'} {captain && id(member) === captain && <span className="rc-badge">Captain</span>}</td>
                <td>{member.netID || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {step === 'choose' && (action === 'Add' ? (
        <label>Members to add (up to {spaces})
          <select value={count} onChange={e => setCount(Number(e.target.value))}>
            {Array.from({ length: spaces }, (_, i) => <option key={i}>{i + 1}</option>)}
          </select>
        </label>
      ) : (
        <>
          <p>Select all that apply. The captain must stay on the roster.</p>
          {available.map(member => (
            <label className="rc-row rc-option" key={id(member)}>
              <input type="checkbox" checked={selected.includes(member)}
                onChange={e => setSelected(e.target.checked ? [...selected, member] : selected.filter(m => m !== member))} />
              {member.name}<span>{member.netID}</span>
            </label>
          ))}
        </>
      ))}

      {step === 'details' && (
        <form id="member-details" onSubmit={review}>
          {entries.map((entry, index) => (
            <fieldset key={index}>
              <legend>{entry.before ? 'Replacing ' + describe(entry.before) : 'Member ' + (index + 1)}</legend>
              <div className="rc-fields">
                {['name', 'netID'].map(field => (
                  <label key={field}>{field === 'name' ? 'Name' : 'NetID'}
                    <input required value={entry[field]} onChange={e => {
                      setNotice(null);
                      setEntries(entries.map(item => item === entry ? { ...item, [field]: e.target.value } : item));
                    }} />
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </form>
      )}

      {step !== 'home' && notice && <InfoBox tone={notice.tone} action={notice.action}>{notice.body}</InfoBox>}
      {step !== 'home' && (
        <div className="rc-controls">
          <button disabled={saving} onClick={() => {
            if (step === 'review') setChanges([]);
            go('home');
          }}>{step === 'review' ? 'Discard all' : 'Cancel'}</button>
          {step === 'details' && <button onClick={() => go('choose')}>Back</button>}
          {step === 'choose' && (
            <button className="rc-primary" disabled={action !== 'Add' && !selected.length} onClick={advance}>
              {action === 'Remove' ? 'Review changes' : 'Continue'}
            </button>
          )}
          {step === 'details' && <button className="rc-primary" type="submit" form="member-details">Review changes</button>}
          {step === 'review' && (
            <button className="rc-primary" disabled={saving || spaces < 0 || !editable} onClick={handleSave}>
              {saving ? 'Saving…' : 'Confirm'}
            </button>
          )}
        </div>
      )}
    </>
  );
}
