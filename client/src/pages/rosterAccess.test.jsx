import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import '@testing-library/jest-dom';
import Navbar from '../components/navbar';
import TentRoster from './tentRoster';
import Profile from './profile';
import UserContext from '../userContext';

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });

test.each([true, false])('loads only on click and gates editing for isCaptain=%s', async isCaptain => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({
    isCaptain, canEdit: isCaptain, tent: { name: 'Test tent', captain: 'cap', roster: [
      { name: 'Taylor Kim', netID: 'cap' }, { name: 'Jamie Lee', netID: 'user' },
    ] },
  }) });
  render(
    <MemoryRouter initialEntries={['/profile']}>
      <UserContext.Provider value={{ rosterEnabled: true, user: { isAuthenticated: true, netID: 'user' } }}>
        <Navbar />
        <Routes>
          <Route path="/tent-roster" element={<TentRoster />} />
          <Route path="/profile" element={<Profile />} />
        </Routes>
      </UserContext.Provider>
    </MemoryRouter>
  );
  expect(screen.queryByText(/View tent details/i)).toBeNull();
  expect(global.fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('link', { name: 'Tent Roster' }));
  await screen.findByText('Test tent');
  expect(screen.getByText('Captain').closest('tr')).toHaveTextContent('Taylor Kim');
  expect(screen.getByText('Jamie Lee').closest('tr')).toHaveTextContent('user');
  if (!isCaptain) expect(screen.getByRole('main').querySelector('button')).toBeNull();
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(Boolean(screen.queryByText('Add a tent member'))).toBe(isCaptain);
});

test('hidden tab and bookmarked page do not load a roster', async () => {
  global.fetch = jest.fn();
  render(
    <MemoryRouter initialEntries={['/tent-roster']}>
      <UserContext.Provider value={{ rosterEnabled: false, user: { isAuthenticated: true } }}>
        <Navbar />
        <Routes>
          <Route path="/tent-roster" element={<TentRoster />} />
          <Route path="/profile" element={<Profile />} />
        </Routes>
      </UserContext.Provider>
    </MemoryRouter>
  );
  expect(await screen.findByText('Update Profile')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Tent Roster' })).toBeNull();
  expect(global.fetch).not.toHaveBeenCalled();
});
