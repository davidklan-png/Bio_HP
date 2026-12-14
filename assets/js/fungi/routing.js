// Deep links are #species-<key>; COL XR keys are alphanumeric and legacy keys numeric.
function parseSpeciesHash(hash) {
  var m = /^#?species-([A-Za-z0-9]+)$/.exec(String(hash || ''));
  return m ? m[1] : null;
}


// Deep links are #area-<id>. Malformed or unknown ids fall back to the Japan view.
function parseAreaHash(hash) {
  var m = /^#?area-([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(String(hash || ''));
  return m ? m[1] : null;
}

// History (TASK-007): user selections push, the initial deep link replaces, and a
// popstate/hashchange reroute writes nothing (the entry already exists).
function historyAction(source) {
  if (source === 'init') return 'replace';
  if (source === 'popstate') return null;
  return 'push';
}

export {
  historyAction, parseAreaHash, parseSpeciesHash,
};
