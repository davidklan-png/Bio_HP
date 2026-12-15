import {
  speciesSlugFor,
} from './display.js';

// Case/diacritic-insensitive fold for place search (Latin and kana/kanji pass through).
function foldQuery(s) {
  return String(s == null ? '' : s).normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
function searchPlaces(places, q, limit) {
  var needle = foldQuery(q);
  if (!needle) return [];
  var cap = limit == null ? 8 : limit;
  return (places || []).map(function (p) {
    var fields = [p.en, p.ja].concat(p.aliases || []).map(foldQuery);
    var rank = 3;
    fields.forEach(function (f) {
      if (f === needle) rank = 0;
      else if (f.indexOf(needle) === 0) rank = Math.min(rank, 1);
      else if (f.indexOf(needle) >= 0) rank = Math.min(rank, 2);
    });
    return rank < 3 ? { place: p, rank: rank, name: foldQuery(p.en) } : null;
  }).filter(Boolean).sort(function (a, b) {
    return a.rank - b.rank || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  }).slice(0, cap).map(function (h) { return { place: h.place, rank: h.rank }; });
}

// A name, or a query, as matched: foldQuery, then the hyphen and the rank dot that published
// names carry (neo-ovoidea, var.) dropped on both sides — they are parts of a word.
function nameFold(s) { return foldQuery(s).replace(/[-.]/g, ''); }
// A 和名, or a Japanese query, as matched (TASK-015): NFKC (full-width Latin and
// half-width katakana fold, compatibility forms compose), hiragana to katakana,
// lowercase, then the marks that carry no distinction dropped — spaces, the
// long-vowel mark ー and middle dots. Latin names keep nameFold; disambiguation
// suffixes ("… (菌類)") stay as they are.
function foldName(s) {
  return String(s == null ? '' : s).normalize('NFKC')
    .replace(/[ぁ-ゖ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0x60); }) // ぁ–ゖ → ァ–ヶ
    .replace(/[・·ー]/g, '') // ・ · ー
    .replace(/\s+/g, '')
    .toLowerCase();
}
// Latin letters, spaces, hyphens and dots, at least 2 letters: a binomial is a Latin query too.
function isLatinQuery(q) {
  var f = nameFold(q);
  return /^[a-z ]+$/.test(f) && f.replace(/ /g, '').length >= 2;
}
// How a query word meets a name word: 0 exact, 1 prefix, 2 substring, 3 no match.
function wordRank(word, q) { return word === q ? 0 : word.indexOf(q) === 0 ? 1 : word.indexOf(q) >= 0 ? 2 : 3; }
// One edit — insert, delete, substitute or an adjacent swap — between two folded words:
// the typo tolerance for Latin queries of 5+ letters (TASK-015). Checked only after
// exact, prefix and substring failed; the length gate rejects most pairs before any
// character is compared, so 12k rows stay a ~2 ms scan.
function editWithin1(a, b) {
  var n = a.length, m = b.length;
  if (Math.abs(n - m) > 1) return false;
  var i = 0;
  while (i < Math.min(n, m) && a.charAt(i) === b.charAt(i)) i++;
  if (i === Math.min(n, m)) return n !== m;      // one is the other plus a trailing char
  if (n === m) {
    if (a.charAt(i + 1) === b.charAt(i + 1)) return a.slice(i + 1) === b.slice(i + 1);            // one substitute
    if (a.charAt(i) === b.charAt(i + 1) && a.charAt(i + 1) === b.charAt(i)) return a.slice(i + 2) === b.slice(i + 2); // one swap
    return false;
  }
  var long = n > m ? a : b, short = n > m ? b : a;
  return long.slice(i + 1) === short.slice(i);   // one insertion at i
}
// How a Latin query word meets a name word: 0 exact, 1 prefix, 2 substring, 3 one edit
// away, 4 no match.
function queryRank(word, q) {
  var r = wordRank(word, q);
  if (r < 3) return r;
  return q.length >= 5 && editWithin1(word, q) ? 3 : 4;
}
// Folded words per summary row, folded once per rows array (12k names × every keystroke otherwise).
var FOLDED = new WeakMap();
function nameWords(rows) {
  var hit = FOLDED.get(rows);
  if (!hit) { hit = rows.map(function (r) { return nameFold(r[0]).split(' '); }); FOLDED.set(rows, hit); }
  return hit;
}
// Folded extra fields per names.json row (the 和名, the family, each synonym's words; from
// v2 each alias and the row's COL genus slug), folded once per rows array — the same
// WeakMap pattern as nameWords.
var EXFOLDED = new WeakMap();
function extraWords(extra) {
  var hit = EXFOLDED.get(extra);
  if (!hit) {
    hit = extra.map(function (r) {
      return { ja: r[0] ? foldName(r[0]) : '', jaRaw: r[0] || null,
        fam: r[2] ? nameFold(r[2]) : '', famRaw: r[2] || null,
        syn: (r[3] || []).map(function (s) { return nameFold(s).split(' '); }), synRaw: r[3] || [],
        alias: (r[5] || []).map(foldName), aliasRaw: r[5] || [], slugRaw: r[1] };
    });
    EXFOLDED.set(extra, hit);
  }
  return hit;
}
// Folded genus and family 和名 maps (TASK-019), once per v2 bundle: {key: {f, raw}}, f
// with a trailing 属 / 科 dropped so a query may be typed either way. Keyed by the object
// the load hands out, which is new every load: a fold never outlives its data.
var JAFOLDED = new WeakMap();
function jaWords(ja) {
  var hit = JAFOLDED.get(ja);
  if (!hit) {
    var fold = function (m) { var o = {}; Object.keys(m || {}).forEach(function (k) { o[k] = { f: foldName(m[k]).replace(/[属科]$/, ''), raw: m[k] }; }); return o; };
    hit = { genera: fold(ja.genera_ja), families: fold(ja.families_ja) };
    JAFOLDED.set(ja, hit);
  }
  return hit;
}
// How a 和名 (or an alias, a genus or family 和名) meets a Japanese query: 0 exact, 1
// prefix, 2 substring, 4 no match — never fuzzy, so 4 never undercuts a Latin one-edit 3.
function jaRank(f, q) { return f === q ? 0 : f.indexOf(q) === 0 ? 1 : f.indexOf(q) >= 0 ? 2 : 4; }
// Display name → summary row index, built once per rows array (the names are unique:
// one summary row per display name) — the genus panel's union looks its listed rows'
// names up here, COL aliases included (TASK-017b review: the rows it lists, not a
// second token filter).
var ROWIDX = new WeakMap();
function nameRowIdx(rows) {
  var hit = ROWIDX.get(rows);
  if (!hit) {
    hit = {};
    rows.forEach(function (r, i) { hit[r[0]] = i; });
    ROWIDX.set(rows, hit);
  }
  return hit;
}
// Pure search over summary rows → { species: [{row, rank, syn?, alias?, ja?}], genera:
// [{genus, rank, ja?}], families: [{family, rank, n, ja?}] }, each capped at `limit` (8).
// A one-word query meets any word of a name (genus or epithet); two or more words
// meet word for word, so "lactarius hats" means genus prefix AND epithet prefix,
// and three words take an infraspecific name by prefix. With the names.json rows
// riding the summary (extra, TASK-015) the same match runs over the 和名 (foldName,
// exact/prefix/substring — never fuzzy), each synonym and the family; the best rank
// wins, and a hit only a synonym reached carries that synonym for its 旧名 label. A v2
// bundle (TASK-019) adds its ja_aliases, ranked like the 和名 and labelled 別名 (never
// both labels: the better path names the hit), and `ja` its genus and family 和名 maps,
// which rank the genus and family groups and the family's species the same way — a
// trailing 属 / 科 dropped on both sides, so テングタケ and テングタケ属 both find Amanita.
// Rank exact > prefix > substring > one edit, then area_count desc, then name. Genus
// groups come from the first word, most species first; family groups from the names
// rows, largest first.
function searchNames(rows, query, limit, extra, ja) {
  var out = { species: [], genera: [], families: [] };
  var qw = nameFold(query).split(' ');
  var jq = foldName(query);
  var jqc = jq.replace(/[属科]$/, ''); // the query as a genus or family 和名 meets it
  var cap = limit == null ? 8 : limit;
  if (!qw[0] || !rows) return out;
  var ex = extra && extra.length === rows.length ? extraWords(extra) : null; // row i belongs to row i: nothing else aligns
  var jf = ja && jqc ? jaWords(ja) : null;
  var all = nameWords(rows), byName = {}, byFamily = {};
  var one = qw.length === 1;
  // The rank of a word list (a name, or a synonym) against the query words.
  function wordsRank(w) {
    var j, x;
    if (one) { var best = 4; for (j = 0; j < w.length; j++) { x = queryRank(w[j], qw[0]); if (x < best) best = x; } return best; }
    if (w.length < qw.length) return 4; // fewer words than the query: no word-for-word match
    var worst = 0;
    for (j = 0; j < qw.length; j++) { x = queryRank(w[j], qw[j]); if (x > worst) worst = x; }
    return worst === 0 && w.length > qw.length ? 1 : worst; // fewer query words than the name: a prefix, never exact
  }
  rows.forEach(function (row, i) {
    var w = all[i];
    var rank = wordsRank(w);
    var syn = null, alias = null;
    var e = ex ? ex[i] : null;
    if (e) {
      if (e.ja && jq) { // the 和名: one folded token, ranked like a place name
        var jr = jaRank(e.ja, jq);
        if (jr < rank) rank = jr;
      }
      for (var a = 0; a < e.alias.length; a++) { // a 和名 alias reaches its species too (TASK-019)
        var ar = jaRank(e.alias[a], jq);
        if (ar < rank) { rank = ar; alias = e.aliasRaw[a]; }
      }
      for (var s = 0; s < e.syn.length; s++) { // an old combination reaches its species too
        var sr = wordsRank(e.syn[s]);
        if (sr < rank) { rank = sr; syn = e.synRaw[s]; alias = null; }
      }
      if (e.fam && one) { // a family answers a one-word query only (PR #76 review): a binomial keeps its word-for-word meaning
        var fr = queryRank(e.fam, qw[0]);
        var fj = jf ? jf.families[e.famRaw] : null;
        if (fj) fr = Math.min(fr, jaRank(fj.f, jqc)); // the family 和名 ranks it like its Latin name
        if (fr < rank) rank = fr;
        var fb = byFamily[e.fam];
        if (fb === undefined) byFamily[e.fam] = { family: e.famRaw, key: e.fam, rank: fr, n: 0, ja: fj ? fj.raw : null };
        byFamily[e.fam].n += 1;
      }
    }
    if (rank < 4) {
      var hit = { row: row, rank: rank, key: w.join(' ') };
      if (syn) hit.syn = syn;
      if (alias) hit.alias = alias;
      if (e && e.jaRaw) hit.ja = e.jaRaw;
      out.species.push(hit);
    }
    var g = byName[w[0]];
    if (g === undefined) { // a genus's 和名 (TASK-019): by the first row's COL slug, then its display token
      var gj = jf ? (jf.genera[e && e.slugRaw] || jf.genera[w[0]]) : null;
      byName[w[0]] = { genus: row[0].split(/\s+/)[0], key: w[0], rank: queryRank(w[0], qw[0]), n: 0, ja: gj ? gj.raw : null };
      if (gj) byName[w[0]].rank = Math.min(byName[w[0]].rank, jaRank(gj.f, jqc));
    }
    byName[w[0]].n += 1;
  });
  var byRank = function (a, b) { return a.rank - b.rank; };
  var byFold = function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : 0; };
  out.species.sort(function (a, b) { return byRank(a, b) || b.row[3] - a.row[3] || byFold(a, b); });
  out.species = out.species.slice(0, cap).map(function (h) {
    var o = { row: h.row, rank: h.rank };
    if (h.syn) o.syn = h.syn;
    if (h.alias) o.alias = h.alias;
    if (h.ja) o.ja = h.ja;
    return o;
  });
  out.genera = Object.keys(byName).map(function (k) { return byName[k]; })
    .filter(function (g) { return g.rank < 4; })
    .sort(function (a, b) { return byRank(a, b) || b.n - a.n || byFold(a, b); })
    .map(function (g) { var o = { genus: g.genus, rank: g.rank }; if (g.ja) o.ja = g.ja; return o; })
    .slice(0, cap);
  out.families = Object.keys(byFamily).map(function (k) { return byFamily[k]; })
    .filter(function (f) { return f.rank < 4; })
    .sort(function (a, b) { return byRank(a, b) || b.n - a.n || byFold(a, b); })
    .map(function (f) { var o = { family: f.family, rank: f.rank, n: f.n }; if (f.ja) o.ja = f.ja; return o; })
    .slice(0, cap);
  return out;
}
// The genus file for a genus or a name: its first token, lowercased, through the alias
// map (COL renames keep the old token in the display name; the file lives under the
// accepted genus).
function genusFileSlug(name, aliases) {
  var token = speciesSlugFor(name);
  return token ? ((aliases || {})[token] || token) : null;
}
// A #species-<key> deep link against the summary: COL key first, then legacy key.
function speciesByKey(rows, key) {
  var k = String(key == null ? '' : key);
  if (!k || !rows) return null;
  var hit = rows.filter(function (r) { return r[1] != null && String(r[1]) === k; })[0];
  return hit || rows.filter(function (r) { return r[2] != null && String(r[2]) === k; })[0] || null;
}
// The genera of a family, for the family panel (TASK-015): the summary rows whose
// names row carries it, grouped by their display genus token, most species first.
// Each opens the TASK-014 genus panel, which resolves the token to its file.
function familyGenera(rows, extra, family) {
  var want = nameFold(family), by = {};
  if (!rows || !extra || extra.length !== rows.length) return [];
  rows.forEach(function (row, i) {
    var e = extra[i];
    if (!e || !e[2] || nameFold(e[2]) !== want) return;
    var token = String(row[0]).split(/\s+/)[0];
    var g = by[token] || (by[token] = { genus: token, n: 0 });
    g.n += 1;
  });
  return Object.keys(by).map(function (k) { return by[k]; })
    .sort(function (a, b) { return b.n - a.n || (a.genus < b.genus ? -1 : a.genus > b.genus ? 1 : 0); });
}
// A miss says what to search by: a Latin query gets the scientific-name line, a place
// or Japanese query only 該当なし (the 波照間 bug: no masking note on a place miss).
function noMatchKind(q) { return isLatinQuery(q) ? 'names' : 'plain'; }

// ---- unified search (TASK-008): one combobox over index areas, reference-geography
// places and, from TASK-014, species and genus names. Areas match on name_en/name_ja
// through foldQuery (case- and diacritic-insensitive, JA included); rank exact >
// prefix > substring, picker order (groups, islands, tiles — each south-to-north) within a rank.
// An island with zero records (Hateruma, Iki in the 2026-11 snapshot) is a dead end in
// search; rows without the field (older indexes, fixtures) keep surfacing. Deep links
// still resolve through findArea, which this does not touch.
function hasRecords(a) { return !(a && a.records === 0); }
function areaMatches(areas, q) {
  var needle = foldQuery(q);
  if (!needle || !areas) return [];
  var kindOrder = { group: 0, island: 1, tile: 2 };
  return areas
    .filter(function (a) { return (a.name_en || a.name_ja) && hasRecords(a); }) // nameless or empty areas never surface
    .map(function (a) {
      var rank = 3;
      [a.name_en, a.name_ja].forEach(function (nm) {
        var f = foldQuery(nm);
        if (!f) return;
        if (f === needle) rank = 0;
        else if (f.indexOf(needle) === 0) rank = Math.min(rank, 1);
        else if (f.indexOf(needle) >= 0) rank = Math.min(rank, 2);
      });
      return rank < 3 ? { area: a, rank: rank } : null;
    })
    .filter(Boolean)
    .sort(function (x, y) {
      return x.rank - y.rank || (kindOrder[x.area.kind] - kindOrder[y.area.kind]) || (x.area.bbox[0] - y.area.bbox[0]);
    })
    .map(function (x) { return { area: x.area }; });
}
// The empty state (focus, no query): the dropdown's former contents, same order as
// the old setupPicker() — island groups then islands, each south-to-north. No cap.
function suggestGroups(areas) {
  var byLat = function (a, b) { return a.bbox[0] - b.bbox[0]; };
  var wrap = function (rows) { return rows.map(function (a) { return { area: a }; }); };
  var out = [];
  var groups = (areas || []).filter(function (a) { return a.kind === 'group' && hasRecords(a); }).sort(byLat);
  var islands = (areas || []).filter(function (a) { return a.kind === 'island' && hasRecords(a); }).sort(byLat);
  if (groups.length) out.push({ group: 'groups', items: wrap(groups), more: 0 });
  if (islands.length) out.push({ group: 'islands', items: wrap(islands), more: 0 });
  return out;
}
// One query, four sources: {areas: index rows|null, places: geography|null,
// names: {rows, extra?, ja?}|null} → [{group: 'areas'|'places'|'species'|'genera'|'families',
// items, more}], in that order (the 科 group after 属 and 種, TASK-015), each capped at
// `limit` (8) with the overflow counted in `more`.
// Items: {area} | {place, rank} | {row, rank, syn?, alias?, ja?} | {genus, rank, ja?} |
// {family, rank, n, ja?}.
function searchAll(query, src, limit) {
  var cap = limit == null ? 8 : limit;
  src = src || {};
  function cut(group, items) {
    return { group: group, items: items.slice(0, cap), more: Math.max(0, items.length - cap) };
  }
  var groups = [];
  var areas = areaMatches(src.areas, query);
  if (areas.length) groups.push(cut('areas', areas));
  var places = searchPlaces(src.places, query, Infinity);
  if (places.length) {
    // An exact city match takes precedence over a tile prefixed with a prefecture.
    if (places[0].rank === 0 && !places[0].place.area_id) groups.unshift(cut('places', places));
    else groups.push(cut('places', places));
  }
  var names = src.names ? searchNames(src.names.rows, query, Infinity, src.names.extra, src.names.ja) : null;
  if (names) {
    // A one-word query that is a genus name wants the genus: its panel goes first, above
    // the eight species that would otherwise fill the popup. Every other query keeps the
    // species first.
    var genusFirst = names.genera.length && names.genera[0].rank === 0 && nameFold(query).indexOf(' ') < 0;
    (genusFirst ? ['genera', 'species'] : ['species', 'genera']).forEach(function (g) {
      if (names[g].length) groups.push(cut(g, names[g]));
    });
    if (names.families.length) groups.push(cut('families', names.families));
  }
  return groups;
}
// A group already includes the counts of its islands. Published groups are
// nested or disjoint. Prefer the widest scope in either visit order.
function disjointAreaIds(ids, areas) {
  var members = new Map((areas || []).map(a => [a.id, a.members || [a.id]]));
  var scope = id => members.get(id) || [id];
  var covered = new Set();
  return ids.slice().sort((a, b) => scope(b).length - scope(a).length || a.localeCompare(b))
    .filter(id => {
      var keys = scope(id);
      if (keys.some(key => covered.has(key))) return false;
      keys.forEach(key => covered.add(key));
      return true;
    });
}

// A month qualifies a species in an area. Counts remain all-time, as in
// the Recorded tab. Match the group builder's (name, COL, legacy) identity.
function mapSpeciesRank(areas, month, query, kind) {
  var needle = foldQuery(query);
  var byTaxon = new Map();
  (areas || []).forEach(function (species) {
    var seen = new Set();
    (species || []).forEach(function (s) {
      if (!s || !s.n) return;
      if (kind && kind !== 'all' && s.k !== kind) return;
      if (month && !(s.m && s.m[month - 1] > 0)) return;
      var key = JSON.stringify([s.n, s.c, s.lk]);
      if (seen.has(key)) return;
      seen.add(key);
      if (!byTaxon.has(key)) byTaxon.set(key, { n: s.n, c: s.c || undefined, lk: s.lk || undefined, areas: 0, r: 0 });
      var row = byTaxon.get(key);
      row.areas += 1;
      row.r += s.r || 0;
    });
  });
  return Array.from(byTaxon.values())
    .filter(function (row) { return !needle || foldQuery(row.n).indexOf(needle) >= 0; })
    .sort(function (a, b) { return b.areas - a.areas || b.r - a.r || (a.n < b.n ? -1 : a.n > b.n ? 1 : 0); });
}
// The national ranking (TASK-018): summary.json rows are all-months and all-kinds, so
// they may rank the list only while no filter is active. Rows are [name, col_key|null,
// legacy_key|null, area_count, record_count, …]; the output carries mapSpeciesRank's
// shape, so the disclosure renders both sources identically.
function summarySpeciesRank(rows, query) {
  var needle = foldQuery(query);
  return (rows || []).map(function (r) {
    return { n: r[0], c: r[1] || undefined, lk: r[2] || undefined, areas: r[3], r: r[4] };
  })
    .filter(function (row) { return !needle || foldQuery(row.n).indexOf(needle) >= 0; })
    .sort(function (a, b) { return b.areas - a.areas || b.r - a.r || (a.n < b.n ? -1 : a.n > b.n ? 1 : 0); });
}

export {
  disjointAreaIds, editWithin1, extraWords, familyGenera, foldName, foldQuery, genusFileSlug, hasRecords,
  isLatinQuery, mapSpeciesRank, nameFold, nameRowIdx, noMatchKind, searchAll, searchNames,
  searchPlaces, speciesByKey, suggestGroups, summarySpeciesRank,
};
