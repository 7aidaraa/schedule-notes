

function stripRlm(text) {
  if (typeof text !== 'string') return text;
  return text.replace(/\u200F/g, '');
}

function getShortName(fullName) {
  if (typeof fullName !== 'string' || fullName.trim() === '') {
    return fullName;
  }
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) {
    return fullName.trim();
  }
  return parts[0] + ' ' + parts[parts.length - 1];
}

function buildUniqueShortNames(teachers) {
  const result = {};
  if (!teachers || teachers.length === 0) return result;

  const laddered = [];
  for (let i = 0; i < teachers.length; i++) {
    const nick = _explicitNickname(teachers[i]);
    if (nick !== '') {
      result[String(teachers[i].civilId)] = nick;
    } else {
      laddered.push(teachers[i]);
    }
  }

  const byBase = {};
  for (let i = 0; i < laddered.length; i++) {
    const base = getShortName(laddered[i].fullName);
    const key = (base === null || base === undefined) ? '' : String(base);
    if (!byBase[key]) byBase[key] = [];
    byBase[key].push(laddered[i]);
  }

  const baseKeys = Object.keys(byBase);
  for (let b = 0; b < baseKeys.length; b++) {
    const group = byBase[baseKeys[b]];

    if (group.length === 1) {
      result[String(group[0].civilId)] = baseKeys[b];
      continue;
    }

    const byFull = {};
    for (let g = 0; g < group.length; g++) {
      const fk = String(group[g].fullName);
      if (!byFull[fk]) byFull[fk] = [];
      byFull[fk].push(group[g]);
    }
    const fullKeys = Object.keys(byFull);
    for (let f = 0; f < fullKeys.length; f++) {
      const sub = byFull[fullKeys[f]];
      if (sub.length === 1) {
        result[String(sub[0].civilId)] = fullKeys[f];
        continue;
      }

      const suffixLen = _minDistinguishingSuffixLength(sub);
      for (let s = 0; s < sub.length; s++) {
        const cid = String(sub[s].civilId);
        const suffix = cid.length > suffixLen ? cid.slice(-suffixLen) : cid;
        result[cid] = fullKeys[f] + ' (' + suffix + ')';
      }
    }
  }

  return _resolveDisplayNameCollisions(result);
}

function buildComputedLadderNames(teachers) {
  if (!teachers || teachers.length === 0) return {};
  const stripped = [];
  for (let i = 0; i < teachers.length; i++) {
    stripped.push({
      civilId:  teachers[i].civilId,
      fullName: teachers[i].fullName,
    });
  }
  return buildUniqueShortNames(stripped);
}

function normalizeNickname(value) {
  if (value === null || value === undefined) return '';
  return stripRlm(String(value)).replace(/\s+/g, ' ').trim();
}

function _explicitNickname(teacher) {
  if (!teacher) return '';
  return normalizeNickname(teacher.nickname);
}

function _resolveDisplayNameCollisions(result) {

  const byName = {};
  const cids = Object.keys(result);
  for (let i = 0; i < cids.length; i++) {
    const nm = result[cids[i]];
    if (!byName[nm]) byName[nm] = [];
    byName[nm].push(cids[i]);
  }

  const names = Object.keys(byName);
  for (let n = 0; n < names.length; n++) {
    const group = byName[names[n]];
    if (group.length === 1) continue;

    const asTeachers = group.map(function (cid) { return { civilId: cid }; });
    const suffixLen = _minDistinguishingSuffixLength(asTeachers);
    for (let g = 0; g < group.length; g++) {
      const cid = group[g];
      const suffix = cid.length > suffixLen ? cid.slice(-suffixLen) : cid;
      result[cid] = names[n] + ' (' + suffix + ')';
    }
  }

  return result;
}

function _minDistinguishingSuffixLength(teachers) {
  let maxLen = 0;
  for (let i = 0; i < teachers.length; i++) {
    const len = String(teachers[i].civilId).length;
    if (len > maxLen) maxLen = len;
  }
  const START = 4;
  for (let k = Math.min(START, maxLen); k <= maxLen; k++) {
    const seen = {};
    let unique = true;
    for (let i = 0; i < teachers.length; i++) {
      const cid = String(teachers[i].civilId);
      const tail = cid.length > k ? cid.slice(-k) : cid;
      if (seen[tail]) { unique = false; break; }
      seen[tail] = true;
    }
    if (unique) return k;
  }
  return maxLen;
}
