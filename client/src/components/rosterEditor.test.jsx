import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import RosterEditor from './rosterEditor';

const roster = Array.from({ length: 12 }, (_, i) => ({ name: 'Member ' + i, netID: 'm' + i }));
const click = name => fireEvent.click(screen.getByRole('button', { name }));
const select = i => fireEvent.click(screen.getByRole('checkbox', { name: new RegExp('Member ' + i + ' m') }));
const fill = (label, index, value) => fireEvent.change(screen.getAllByLabelText(label)[index], { target: { value } });
const originalFetch = global.fetch;
beforeEach(() => { global.fetch = jest.fn(); });
afterEach(() => { global.fetch = originalFetch; });

function setup(size, editable = true) {
  const tent = { captain: 'M0', name: 'Tent A', roster: roster.slice(0, size) };
  function Editor() {
    const [current, setCurrent] = React.useState(tent);
    return <RosterEditor tent={current} isCaptain={editable} canEdit={editable} onSaved={data => setCurrent(data.tent)} />;
  }
  render(<Editor />);
}

test('reviews only swaps and saves only confirmed replacements', async () => {
  setup(9);
  click('Swap a tent member');
  expect(screen.getAllByRole('checkbox')).toHaveLength(8);
  select(1);
  select(3);
  click('Continue');
  fill('Name', 0, 'Alice');
  fill('NetID', 0, 'a1');
  fill('Name', 1, 'Ben');
  fill('NetID', 1, 'A1');
  click('Review changes');
  expect(screen.getByRole('status')).toHaveTextContent('already');
  fill('NetID', 1, 'b2');
  click('Review changes');
  click(/Undo Swap of Member 3/);
  expect(screen.queryByText('Add a tent member')).toBeNull();
  expect(screen.queryByText('Remove a tent member')).toBeNull();
  expect(global.fetch).not.toHaveBeenCalled();
  const next = [roster[0], { name: 'Alice', netID: 'a1' }, ...roster.slice(2, 9)];
  global.fetch.mockResolvedValue({ ok: true, json: async () => ({ tent: { captain: 'm0', roster: next } }) });
  click('Confirm');
  expect(await screen.findByText('Your roster changes are complete.')).toBeInTheDocument();
  expect(screen.getByText('Alice')).toBeInTheDocument();
  expect(screen.getByText('Captain')).toBeInTheDocument();
  expect(JSON.parse(global.fetch.mock.calls[0][1].body).roster).toEqual(next);
});

test('discards additions before starting a separate removal batch', () => {
  setup(9);
  click('Add a tent member');
  expect(screen.getAllByRole('option')).toHaveLength(3);
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } });
  click('Continue');
  fill('Name', 0, 'Cam');
  fill('NetID', 0, 'c3');
  fill('Name', 1, 'Dee');
  fill('NetID', 1, 'd4');
  click('Review changes');
  click(/Undo Add of Cam/);
  expect(screen.queryByText('Remove a tent member')).toBeNull();
  click('Discard all');
  expect(global.fetch).not.toHaveBeenCalled();
  click('Remove a tent member');
  select(2);
  select(4);
  click('Review changes');
  click(/Undo Remove of Member 4/);
  expect(screen.getByText('8 / 12 members')).toBeInTheDocument();
  expect(screen.queryByText(/Dee/)).toBeNull();
  expect(screen.queryByText('Swap a tent member')).toBeNull();
});

test('full tents cannot start additions', () => {
  setup(12);
  expect(screen.queryByText('Add a tent member')).toBeNull();
});

test('members see the captain and NetIDs without editing controls', () => {
  setup(9, false);
  expect(screen.getByText('Captain')).toBeInTheDocument();
  expect(screen.getByText('m8')).toBeInTheDocument();
  expect(screen.queryByRole('button')).toBeNull();
});

test.each(['network', 'stale', 'invalid-response', 'server'])('keeps review and displays contact on %s failure', async code => {
  setup(9);
  click('Remove a tent member');
  select(1);
  click('Review changes');
  if (code === 'network') global.fetch.mockRejectedValue(new Error('offline'));
  else global.fetch.mockResolvedValue({ ok: code === 'invalid-response', json: async () => ({ code }) });
  click('Confirm');
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Your roster changes were unable to be saved. Please email tenting.kville@gmail.com to update your roster.');
  expect(alert.querySelector('a')).toHaveAttribute('href', 'mailto:tenting.kville@gmail.com');
  expect(screen.getByText('Review changes')).toBeInTheDocument();
});

test.each([
  [409, { code: 'temporarily-locked' }, /30 minutes/],
  [429, { retryAfterSeconds: 3 }, /3 seconds/],
])('shows a discreet retry message for %s without dropping the draft', async (status, data, message) => {
  setup(9);
  click('Remove a tent member');
  select(1);
  click('Review changes');
  global.fetch.mockResolvedValue({ ok: false, status, json: async () => data });
  click('Confirm');
  expect(await screen.findByRole('status')).toHaveTextContent(message);
  expect(screen.queryByText(/tent check/i)).toBeNull();
  expect(screen.getByText('Review changes')).toBeInTheDocument();
});

test('a duplicate from another tent keeps the review open and permits undo', async () => {
  setup(9);
  click('Add a tent member');
  click('Continue');
  fill('Name', 0, 'Test Member');
  fill('NetID', 0, 'xyz123');
  click('Review changes');
  global.fetch.mockResolvedValue({ ok: false, status: 409, json: async () => ({
    code: 'cross-tent', netIDs: ['xyz123'],
  }) });
  click('Confirm');
  expect(await screen.findByRole('status')).toHaveTextContent(/another tent.*xyz123/);
  click(/Undo Add/);
  expect(screen.getByText('9 / 12 members')).toBeInTheDocument();
});
