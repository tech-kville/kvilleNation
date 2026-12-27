const { pacedRequest } = require('../airtablePacing');

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('spaces three simultaneous confirmations and bounds extra wait', async () => {
  const starts = [];
  const start = Date.now();
  const send = () => starts.push(Date.now() - start);
  const saves = Array.from({ length: 3 }, async () => {
    await pacedRequest(send);
    await pacedRequest(send);
  });
  await jest.advanceTimersByTimeAsync(1200);
  await Promise.all(saves);
  expect(starts).toEqual([0, 220, 440, 660, 880, 1100]);
  await expect(pacedRequest(send, 0)).rejects.toMatchObject({ retryAfterSeconds: 1 });
});

test('pauses after a 429 without replaying the write', async () => {
  jest.advanceTimersByTime(2000);
  const send = jest.fn().mockRejectedValueOnce({ response: { status: 429 } });
  await expect(pacedRequest(send)).rejects.toMatchObject({ retryAfterSeconds: 30 });
  jest.advanceTimersByTime(5000);
  await expect(pacedRequest(send)).rejects.toMatchObject({ retryAfterSeconds: 25 });
  expect(send).toHaveBeenCalledTimes(1);
});
