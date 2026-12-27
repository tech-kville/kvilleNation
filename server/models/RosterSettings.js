const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  _id: String,
  enabled: { type: Boolean, default: false },
  updatedBy: String,
}, { timestamps: true });

schema.statics.isEnabled = async function () {
  const settings = await this.findById('tent-roster').lean();
  return settings?.enabled === true;
};

module.exports = mongoose.model('RosterSettings', schema);
