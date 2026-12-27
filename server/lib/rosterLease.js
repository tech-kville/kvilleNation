const mongoose = require('mongoose');
const { randomUUID } = require('crypto');

// Atlas enforces unique _ids across Render processes. Claim the tent and
// incoming members before reading the authoritative list for a save.
const Lease = mongoose.model('RosterLease', new mongoose.Schema({
  _id: String,
  owner: String,
  expiresAt: { type: Date, expires: 0 },
}));

async function acquireRosterLease(tentId, added) {
  const owner = randomUUID();
  const keys = ['tent:' + tentId, ...added.map(m => 'member:' + m.netID.trim().toLowerCase())];
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 60000);
  async function release() {
    try {
      await Lease.deleteMany({ _id: { $in: keys }, owner });
    } catch (err) {
      console.error('Roster lease cleanup deferred to expiry:', err.message);
    }
  }
  try {
    await Lease.bulkWrite(keys.map(key => ({
      updateOne: {
        filter: { _id: key, expiresAt: { $lte: now } },
        update: { $set: { owner, expiresAt } },
        upsert: true,
      },
    })), { ordered: true });
  } catch (err) {
    await release();
    if (err.code === 11000) throw Object.assign(new Error('Roster busy'), { retryAfterSeconds: 2 });
    throw err;
  }
  return { release, expiresAt };
}

module.exports = { acquireRosterLease };
