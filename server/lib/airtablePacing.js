// One schedule for this server process. Space starts, not responses, so slow
// requests can overlap. Leave a little margin under five starts per second.
const SPACING_MS = 220;
let nextStart = 0;
let blockedUntil = 0;

function busy(ms) {
  return Object.assign(new Error('Airtable busy'), {
    retryAfterSeconds: Math.max(1, Math.ceil(ms / 1000)),
  });
}

async function pacedRequest(send, maxWaitMs = 1500) {
  const now = Date.now();
  if (blockedUntil > now) throw busy(blockedUntil - now);
  const start = Math.max(now, nextStart);
  if (start - now > maxWaitMs) throw busy(start - now);
  nextStart = start + SPACING_MS;
  if (start > now) await new Promise(resolve => setTimeout(resolve, start - now));
  if (blockedUntil > Date.now()) throw busy(blockedUntil - Date.now());
  try {
    return await send();
  } catch (error) {
    if (error.response?.status !== 429) throw error;
    blockedUntil = Date.now() + 30000;
    throw busy(30000);
  }
}

module.exports = { pacedRequest };
