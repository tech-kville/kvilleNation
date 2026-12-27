const Profile = require('../models/profileModel');

// Check the current role so an old token cannot override a demotion.
module.exports = async function requireSuperUser(req, res, next) {
  try {
    if (!req.user?.netID || !await Profile.exists({ netID: req.user.netID, isSuperUser: true })) {
      return res.status(403).json({ error: 'Administrator access required.' });
    }
    next();
  } catch {
    res.status(503).json({ error: 'Unable to verify administrator access.' });
  }
};
