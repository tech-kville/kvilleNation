// Compare complete, normalized NetIDs. A captain still belongs to their tent
// even when a malformed Airtable row omits them from the members column.
function membershipIndex(tents) {
  const byMember = new Map();
  for (const tent of tents) {
    const ids = [tent.captain, ...String(tent.netIDs || '').split(',')];
    for (const value of ids) {
      const id = String(value || '').trim().toLowerCase();
      if (!id) continue;
      if (!byMember.has(id)) byMember.set(id, new Map());
      byMember.get(id).set(tent.id, tent);
    }
  }
  return byMember;
}

function conflictsFor(added, current, tents) {
  const index = membershipIndex(tents);
  return added.flatMap(member => {
    const netID = member.netID.trim().toLowerCase();
    const others = [...(index.get(netID)?.values() || [])].filter(t => t.id !== current.id);
    return others.length ? [{ netID, tents: [current, ...others] }] : [];
  });
}

function duplicateMemberships(tents) {
  return [...membershipIndex(tents)].filter(([, matches]) => matches.size > 1)
    .map(([netID, matches]) => ({ netID, tents: [...matches.values()] }));
}

module.exports = { conflictsFor, duplicateMemberships };
