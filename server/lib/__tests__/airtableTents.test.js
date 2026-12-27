jest.mock('../blockedTentNotifier', () => ({ notifyDuplicate: jest.fn() }));
jest.mock('axios', () => ({ get: jest.fn(), patch: jest.fn() }));
jest.mock('../airtableConfig', () => ({
  getAirtableConfig: async () => ({ airtableApiKey: 'test', airtableTableId: 'test', airtableBaseId: 'test' }),
}));
jest.mock('../airtablePacing', () => ({ pacedRequest: async send => send() }));
const axios = require('axios');
const { fetchAllTents, patchTent } = require('../airtableTents');

test('overlapping lookups share pagination but the next visit reads fresh data', async () => {
  axios.get.mockResolvedValueOnce({ data: { records: [], offset: 'next' } })
    .mockResolvedValue({ data: { records: [] } });
  await Promise.all(Array.from({ length: 50 }, () => fetchAllTents()));
  expect(axios.get).toHaveBeenCalledTimes(2);
  await fetchAllTents();
  expect(axios.get).toHaveBeenCalledTimes(3);
});

test('a lock applied before dispatch blocks a pending write', async () => {
  await expect(patchTent('rec1', {}, () => { throw new Error('locked'); })).rejects.toThrow('locked');
  expect(axios.patch).not.toHaveBeenCalled();
});

test('detects existing duplicates across pages, including a captain missing from their list', async () => {
  const { notifyDuplicate } = require('../blockedTentNotifier');
  axios.get.mockResolvedValueOnce({ data: { records: [
    { id: 'rec1', fields: { Captain: 'AB12', netIDs: 'other' } },
  ], offset: 'next' } }).mockResolvedValueOnce({ data: { records: [
    { id: 'rec2', fields: { netIDs: ' ab12 , AB123' } },
  ] } });
  await fetchAllTents();
  expect(notifyDuplicate).toHaveBeenCalledTimes(1);
  expect(notifyDuplicate).toHaveBeenCalledWith(expect.objectContaining({ netID: 'ab12' }));
});
