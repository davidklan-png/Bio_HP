import {
  meshKey, parseCellKey,
} from './map.js';
import {
  esc, monthName, st,
} from './display.js';

function readSpeciesIndex(d) {
  if (!isObj(d) || d.schema_version !== 1 || !isObj(d.files)) return { ok: false };
  // aliases (PR #65 review): COL renames keep the old genus token in the display
  // name while the file lives under the accepted genus — token -> real slug
  var al = isObj(d.aliases) ? d.aliases : {};
  // snapshot, summary_sha256, names_sha256 and squares_sha256 (TASK-014/015/017): what
  // species/summary.json, species/names.json and species/squares.json must match
  return { ok: true, files: d.files, aliases: al, snapshot: isSnap(d.snapshot) ? d.snapshot : null,
    summary_sha256: isSnap(d.summary_sha256) ? d.summary_sha256 : null,
    names_sha256: isSnap(d.names_sha256) ? d.names_sha256 : null,
    squares_sha256: isSnap(d.squares_sha256) ? d.squares_sha256 : null };
}
function readSpeciesGenus(d) {
  if (!isObj(d) || d.schema_version !== 1 || !Array.isArray(d.species) ||
    !d.species.every(function (s) { return isObj(s); })) return { ok: false };
  return { ok: true, entries: d.species };
}

function filterSpecies(list, kind, month) {
  return list.filter(function (s) {
    return (kind === 'all' || s.k === kind) && (!month || (s.m && s.m[month - 1] > 0));
  });
}
// One survey holding 30%+ of an area's records means the list reflects that survey, not the
// area. dominant_source = [title, share 0–1]; ShroomHunt ships it with a later data publish,
// so absence must leave the note hidden exactly as before.
function samplingNote(src) {
  if (!Array.isArray(src) || typeof src[0] !== 'string' || typeof src[1] !== 'number') return null;
  return src[1] >= 0.3 ? { title: src[0], share: Math.round(src[1] * 100) } : null;
}
// Habitat column: habitat / host notes if any, else localities, plus the elevation range.
function whereText(s, lang) {
  var parts = [];
  var notes = (s.h && s.h.length ? s.h : s.l || []).join(' / ');
  if (notes) parts.push(notes);
  if (s.el) {
    var e = s.el[0] === s.el[1] ? String(s.el[0]) : s.el[0] + '–' + s.el[1];
    parts.push(lang === 'ja' ? '標高' + e + ' m' : e + ' m');
  }
  return parts.join(' · ');
}
// Long tables: show the first `limit` rows unless expanded, and say how many are hidden.
function visibleRows(list, limit, showAll) {
  var rows = showAll ? list : list.slice(0, limit);
  return { rows: rows, hidden: list.length - rows.length };
}
// Monthly bar height in %: nothing for an empty month, at least 2% for any record.
function monthBarHeight(v, max) {
  if (!v || !max) return 0;
  return Math.max(2, Math.round((100 * v) / max));
}
// Area files load asynchronously: only the newest request may update the page.
function latestOnly() {
  var n = 0;
  return { start: function () { n += 1; return n; }, isCurrent: function (token) { return token === n; } };
}
function isValid(d) {
  return !!(d && d.totals && typeof d.totals.records === 'number' &&
    Array.isArray(d.mesh) && Array.isArray(d.leads) && Array.isArray(d.sources));
}

// ---- v1 contract readers. v0 files (no schema_version) are tolerated until the 1C
// cutover; unknown versions or invalid shapes read as unavailable.
function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
function isSnap(s) { return typeof s === 'string' && /^[0-9a-f]{64}$/.test(s); }
function readVersion(d) {
  if (!isObj(d)) return -1;
  if (d.schema_version === undefined) return 0;
  return d.schema_version === 1 ? 1 : -1;
}
function isAreaKind(k) { return k === 'island' || k === 'tile' || k === 'group'; }
function readDashboard(d) {
  var v = readVersion(d);
  if (v >= 0 && isValid(d) && (v === 0 || isSnap(d.snapshot)))
    return { ok: true, version: v, snapshot: v ? d.snapshot : null, data: d };
  return { ok: false };
}
function readIndex(d) {
  var v = readVersion(d);
  if (v < 0 || (v === 1 && !isSnap(d.snapshot))) return { ok: false };
  if (!isObj(d) || !Array.isArray(d.areas) || !isObj(d.cells)) return { ok: false };
  var rows = d.areas.every(function (a) {
    return isObj(a) && typeof a.id === 'string' && isAreaKind(a.kind) &&
      Array.isArray(a.bbox) && a.bbox.length === 4;
  });
  if (!rows) return { ok: false };
  return { ok: true, version: v, snapshot: v ? d.snapshot : null, data: d };
}
function readArea(d) {
  var v = readVersion(d);
  if (v < 0 || (v === 1 && !isSnap(d.snapshot))) return { ok: false };
  if (!isObj(d) || typeof d.id !== 'string' || !isAreaKind(d.kind) || !Array.isArray(d.bbox) ||
    d.bbox.length !== 4 || !isObj(d.totals) || typeof d.totals.records !== 'number' ||
    !Array.isArray(d.months) || !Array.isArray(d.species)) return { ok: false };
  return { ok: true, version: v, snapshot: v ? d.snapshot : null, data: d };
}
// What to do when loaded files carry different snapshots: exactly one refetch of the
// mismatched files with cache bypass, then joins across snapshots are disabled.
function resolveSnapshots(layers, bypassed) {
  var keys = Object.keys(layers).filter(function (k) { return layers[k]; });
  if (keys.length < 2) return { refetch: null, joins: true };
  var first = layers[keys[0]];
  if (keys.every(function (k) { return layers[k] === first; })) return { refetch: null, joins: true };
  return bypassed ? { refetch: null, joins: false } : { refetch: keys, joins: true };
}
/* ---- research filters + place/genus search (map plan §5 3B). mesh-research.json is
   produced later (ShroomHunt 3A); these readers follow the frozen §6 shapes, so both
   files are v1-only: neither ever existed without schema_version. */
var KINDS = ['m', 'l', 'o'];
var COUNT_BANDS = ['10–24', '25–49', '50–99', '100–249', '250+'];
var SHARE_BANDS = ['0–20%', '20–40%', '40–60%', '60–80%', '80–100%'];
function bandLabel(list, i) { return i >= 0 && i < list.length ? list[i] : null; }
function countBandLabel(i) { return bandLabel(COUNT_BANDS, i); }
function shareBandLabel(i) { return bandLabel(SHARE_BANDS, i); }
var MESH_KEY_RE = /^\d+:\d+$/;
function readResearch(d) {
  if (!isObj(d) || d.schema_version !== 1 || !isSnap(d.snapshot)) return { ok: false };
  if (!Array.isArray(d.slices) || !Array.isArray(d.genera)) return { ok: false };
  var sliceOk = d.slices.every(function (s) {
    if (!Array.isArray(s) || s.length !== 3) return false;
    if (typeof s[0] !== 'number' || !(s[0] >= 0 && s[0] <= 12)) return false;
    if (s[1] !== 'all' && KINDS.indexOf(s[1]) < 0) return false;
    if (!Array.isArray(s[2])) return false;
    return s[2].every(function (c) {
      return Array.isArray(c) && c.length === 3 && MESH_KEY_RE.test(c[0]) &&
        c[1] >= 0 && c[1] <= 4 && c[1] === Math.floor(c[1]) &&
        (c[2] === null || (c[2] >= 0 && c[2] <= 4 && c[2] === Math.floor(c[2])));
    });
  });
  if (!sliceOk) return { ok: false };
  var genusOk = d.genera.every(function (g) {
    // rows are [genus, areas] or [genus, areas, [label_en, label_ja, alias, ...]] (additive, v1)
    if (!Array.isArray(g) || (g.length !== 2 && g.length !== 3) || typeof g[0] !== 'string') return false;
    if (!Array.isArray(g[1]) || !g[1].every(function (id) { return typeof id === 'string'; })) return false;
    return g.length === 2 || (Array.isArray(g[2]) && g[2].every(function (n) { return typeof n === 'string'; }));
  });
  if (!genusOk) return { ok: false };
  return { ok: true, snapshot: d.snapshot, data: d };
}
// A research payload joins the loaded base files only when their snapshots agree.
// v0 base files (no snapshot) cannot be compared, so they never block the join.
function researchJoins(dashSnap, idxSnap, rSnap) {
  var known = [dashSnap, idxSnap].filter(Boolean);
  return known.every(function (s) { return s === rSnap; });
}
function findSlice(data, month, kind) {
  return (data.slices || []).filter(function (s) { return s[0] === month && s[1] === kind; })[0] || null;
}
// The research view of the map: null = show all-time records, withheld = the month ×
// kind combination was not published, cells = meshKey → [count_band, genus_share_band|null].
// A mesh square missing from cells has no public estimate (distinct from a measured band).
function researchView(data, month, kind) {
  if (!data) return null;
  var slice = findSlice(data, month, kind);
  if (!slice) return { withheld: true, cells: null };
  var cells = {};
  slice[2].forEach(function (c) { cells[c[0]] = [c[1], c[2]]; });
  return { withheld: false, cells: cells };
}
/* ---- one map rule (TASK-013, filters-and-search-plan F1). The month and kind always
   drive the map: only the default pair shows all-time records. */
function mapMode(month, kind) {
  return month === 0 && kind === 'all' ? 'all-time' : 'estimate';
}
// Squares with all-time records but no cell in the active slice: drawn hatched, never
// empty. A withheld slice (cells: null) hatches every base square; no view, nothing.
function unpublishedCells(baseMesh, view) {
  if (!view) return [];
  var cells = view.cells || null;
  return (baseMesh || []).map(function (m) { return meshKey(m[0], m[1]); })
    .filter(function (k) { return k && !(cells && cells[k]); });
}
/* ---- the "表示中" line (TASK-013). Strings live here, like LABELS, so the helper stays
   pure; extra carries chips from other filters (TASK-014: 種／属). */
var FILTER_T = {
  showing: ['Showing', '表示中'],
  allMonths: ['All months', '全期間'],
  allFungi: ['All fungi', 'すべての菌類'],
  records: ['Records', '記録数'],
  estimate: ['Estimated records', '推定記録数']
};
var KIND_T = {
  all: ['All', 'すべて'], m: ['Mushrooms & visible fungi', 'きのこ類'],
  l: ['Lichens', '地衣類'], o: ['Microfungi & DNA', '微小菌・DNA']
};
function ft(k, lang) { return lang === 'ja' ? FILTER_T[k][1] : FILTER_T[k][0]; }
function kindLabel(kind, lang) { var p = KIND_T[kind] || KIND_T.all; return lang === 'ja' ? p[1] : p[0]; }
// Chips for the line: month · kind · (extra chips) · the measure the map shows. A default
// chip carries no ✕; mapMode decides which measure applies.
function activeFilters(st, lang, extra) {
  var month = (st && st.month) || 0;
  var kind = st && KIND_T[st.kind] ? st.kind : 'all';
  return [
    { id: 'month', label: month ? monthName(month, lang) : ft('allMonths', lang), removable: !!month },
    { id: 'kind', label: kind === 'all' ? ft('allFungi', lang) : kindLabel(kind, lang), removable: kind !== 'all' }
  ].concat(extra || []).concat([
    { id: 'measure', label: ft(mapMode(month, kind) === 'all-time' ? 'records' : 'estimate', lang), removable: false }
  ]);
}

/* ---- name search, Phase 1 (TASK-014, filters-and-search-plan S1). Every published
   species and genus, from species/summary.json: rows are [name, col_key|null,
   legacy_key|null, area_count, record_count, mhlw, endemic], one per display name.
   Masked species have no row anywhere, so a miss never says whether a name exists. */
function readSpeciesSummary(d) {
  if (!isObj(d) || d.schema_version !== 1 || !isSnap(d.snapshot) || !Array.isArray(d.species)) return { ok: false };
  var rowsOk = d.species.every(function (r) {
    return Array.isArray(r) && r.length >= 7 && typeof r[0] === 'string'; // 7 fields; later ones may be additive
  });
  return rowsOk ? { ok: true, snapshot: d.snapshot, rows: d.species } : { ok: false };
}
// A summary may be searched only when it parses, its snapshot is the species index's, and
// — where the browser could compute one — its sha256 is the index's summary_sha256.
function summaryTrusted(sum, fileSha, index) {
  if (!(sum && sum.ok && index) || sum.snapshot !== index.snapshot) return false;
  return !fileSha || !index.summary_sha256 || fileSha === index.summary_sha256;
}
// species/names.json (TASK-015, v1; TASK-019, v2): row i rides summary row i. v1:
// [和名|null, genus_slug, family|null, [synonyms]]. v2 adds name_ja_source (katsumoto |
// col | wikipedia | null) and [ja_aliases], and at the top the genus 和名 (genera_ja
// {COL slug: 和名}, the slug of r[1]), the family 和名 (families_ja {family: 和名}) and
// sources, which v2 requires: each 和名 source's citation, licence and DOI or URL, what
// the page's attribution renders from. Any other version or shape reads as unavailable, so
// search stays at its Phase 1 behaviour. It carries no scientific names; the display name
// comes from the summary row a hit belongs to.
var NAME_SOURCES = ['katsumoto', 'col', 'wikipedia'];
// A source's citation in the page's language, else its generic one, else the other
// language's: a source is credited in both however the data spells it.
function sourceCitation(s, lang) {
  var v = isObj(s) && (s['citation_' + lang] || s.citation || s.citation_ja || s.citation_en);
  return typeof v === 'string' && v ? v : '';
}
function readSpeciesNames(d) {
  if (!isObj(d) || !isSnap(d.snapshot) || !Array.isArray(d.species)) return { ok: false };
  var v = d.schema_version, arity = v === 1 ? 4 : v === 2 ? 6 : 0;
  if (!arity) return { ok: false };
  var isStr = function (s) { return typeof s === 'string'; };
  var rowsOk = d.species.every(function (r) {
    return Array.isArray(r) && r.length >= arity && (r[0] == null || isStr(r[0])) &&
      isStr(r[1]) && (r[2] == null || isStr(r[2])) && Array.isArray(r[3]) && r[3].every(isStr) &&
      (v === 1 || ((r[4] == null || NAME_SOURCES.indexOf(r[4]) >= 0) && Array.isArray(r[5]) && r[5].every(isStr)));
  });
  if (!rowsOk) return { ok: false };
  var out = { ok: true, version: v, snapshot: d.snapshot, rows: d.species };
  if (v === 1) return out;
  var strMap = function (m) { return isObj(m) && Object.keys(m).every(function (k) { return isStr(m[k]); }); };
  // sources is required, and must credit something; the maps may be absent (empty)
  if (!isObj(d.sources) || !Object.keys(d.sources).some(function (k) { return sourceCitation(d.sources[k], 'en'); }) ||
    (d.genera_ja != null && !strMap(d.genera_ja)) || (d.families_ja != null && !strMap(d.families_ja))) return { ok: false };
  // every source a row names is credited: a panel's 出典 tag never outpaces the attribution
  var cited = Object.keys(d.sources).filter(function (k) { return sourceCitation(d.sources[k], 'en'); });
  if (d.species.some(function (r) { return r[4] != null && cited.indexOf(r[4]) < 0; })) return { ok: false };
  out.genera_ja = d.genera_ja || {};
  out.families_ja = d.families_ja || {};
  out.sources = d.sources;
  return out;
}
// ---- 和名 attribution (TASK-019), rendered from the v2 sources object so the page never
// names a source the data does not carry. Per source: citation (citation_ja / citation_en
// / citation), an optional institution, licence and DOI or URL. Every data string is
// escaped; a citation marks an italic title as *…* (the EN convention), so the pipeline
// never emits markup. A DOI or URL must look like one or it is dropped.
function sourceKeys(sources) {
  // the known precedence first, then any other source in data order: nothing goes uncredited
  return NAME_SOURCES.concat(Object.keys(sources || {}).filter(function (k) { return NAME_SOURCES.indexOf(k) < 0; }));
}
function sourceDoi(s) { return isObj(s) && typeof s.doi === 'string' && /^10\.\d{4,9}\/\S+$/.test(s.doi) ? s.doi : ''; }
function sourceUrl(s) { return isObj(s) && typeof s.url === 'string' && /^https?:\/\/\S+$/.test(s.url) ? s.url : ''; }
function citeHtml(c) { return esc(c).replace(/\*([^*]+)\*/g, '<i>$1</i>'); }
function sourceHtml(s, lang) {
  var c = citeHtml(sourceCitation(s, lang));
  if (!c) return '';
  var str = function (x) { return typeof x === 'string' ? x : ''; };
  var inst = str(s['institution_' + lang]) || str(s.institution);
  var doi = sourceDoi(s), link = sourceUrl(s) || (doi ? 'https://doi.org/' + doi : '');
  var tail = [esc(str(s.licence)), doi ? '<a href="https://doi.org/' + esc(doi) + '" target="_blank" rel="noopener">doi:' + esc(doi) + '</a>' : ''].filter(Boolean);
  var cite = link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener">' + c + '</a>' : c;
  return lang === 'ja'
    ? cite + (inst || tail.length ? '（' + (inst ? [esc(inst)] : []).concat(tail).join('、') + '）' : '')
    : cite + (inst ? ', ' + esc(inst) : '') + (tail.length ? ' (' + tail.join(', ') + ')' : '');
}
function attributionHtml(sources, lang) {
  var parts = sourceKeys(sources).map(function (k) { return sourceHtml((sources || {})[k], lang); }).filter(Boolean);
  if (!parts.length) return '';
  if (parts.length === 1) return st('attrOne', lang).replace('{s}', parts[0]);
  return st('attrMany', lang).replace('{first}', parts[0]).replace('{rest}', parts.slice(1).join(st('attrThen', lang)));
}
// The 和名 sources' DOIs for the Data section (TASK-019): one item per source that has
// one, in the style of the download list.
function sourceDoiHtml(sources, lang) {
  return sourceKeys(sources).map(function (k) {
    var s = (sources || {})[k], doi = sourceDoi(s), c = sourceCitation(s, lang);
    return doi && c ? '<li>' + citeHtml(c) + ' — <a href="https://doi.org/' + esc(doi) + '" target="_blank" rel="noopener">doi.org/' + esc(doi) + '</a></li>' : '';
  }).join('');
}
// A 和名 beside a Latin name: muted and smaller where a class is given (search options,
// family pills), the heading's own size in a panel title.
function jaHtml(ja, cls) {
  return ja ? ' <span lang="ja"' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(ja) + '</span>' : '';
}
// The names bundle may be searched only when it parses, it is one publication with the
// loaded summary (its snapshot is the one the summary was checked against, its rows line
// up one-for-one with the summary's), and — where the browser could compute one — its
// sha256 is the species index's names_sha256. `summary` is the summary state
// {status, rows, indexSnap}.
function nameIndexTrusted(nm, fileSha, summary, index) {
  if (!(nm && nm.ok && summary && summary.status === 'ready' && Array.isArray(summary.rows))) return false;
  if (nm.rows.length !== summary.rows.length) return false;
  if (nm.snapshot !== summary.indexSnap) return false;
  return !fileSha || !index || !index.names_sha256 || fileSha === index.names_sha256;
}
// species/squares.json (TASK-017): one row per square, [key, [summary-row idx, …]],
// keys "row:col" in numeric order and unique, each index once — a duplicate would list
// its species twice and inflate the count. No names: index i is row i of summary.json
// (and of names.json). All-time — no month or kind — and a species sits in a square only
// through a record that passed the gate and the map's source-precision rule.
function readSpeciesSquares(d) {
  if (!isObj(d) || d.schema_version !== 1 || !isSnap(d.snapshot) || !Array.isArray(d.species)) return { ok: false };
  var prev = [-1, -1];
  var rowsOk = d.species.every(function (r) {
    if (!Array.isArray(r) || r.length < 2) return false;
    var c = parseCellKey(r[0]);
    if (!c) return false;
    if (c.row < prev[0] || (c.row === prev[0] && c.col <= prev[1])) return false; // numeric order, each square once
    prev = [c.row, c.col];
    var seen = {};
    return Array.isArray(r[1]) && r[1].every(function (i) {
      if (typeof i !== 'number' || (i | 0) !== i || i < 0 || seen[i]) return false;
      seen[i] = true;
      return true;
    });
  });
  return rowsOk ? { ok: true, snapshot: d.snapshot, rows: d.species } : { ok: false };
}
// The squares bundle may be drawn only when it is the file the species index names
// (sha256) of the index's own publication. The summary is not needed at load: its rows
// line up by that shared publication, and a panel resolves indices only once it is in.
function squaresTrusted(sq, fileSha, index) {
  if (!(sq && sq.ok && index)) return false;
  if (sq.snapshot !== index.snapshot) return false;
  return !fileSha || !index.squares_sha256 || fileSha === index.squares_sha256;
}
// The two inversions, built once at load from the raw rows: byRow maps a summary row
// index to the keys of the squares it was recorded in, bySquare a key to the row
// indices it holds. No summary is needed — a panel resolves i through names.rows[i].
function invertSpeciesSquares(rows) {
  var byRow = new Map(), bySquare = {};
  for (var r = 0; r < (rows || []).length; r++) {
    var key = rows[r][0], idxs = rows[r][1];
    for (var j = 0; j < idxs.length; j++) {
      var i = idxs[j];
      var keys = byRow.get(i);
      if (!keys) byRow.set(i, (keys = []));
      keys.push(key);
      (bySquare[key] || (bySquare[key] = [])).push(i);
    }
  }
  return { byRow: byRow, bySquare: bySquare };
}
// A panel's own squares (TASK-017), pure: the union of its items' keys — a species
// passes its one summary row index, a genus its species' indices — deduped, file order.
// Rows the bundle does not know (nothing recorded at square precision) simply have no keys.
function panelSquares(byRow, items) {
  var seen = {}, out = [];
  (items || []).forEach(function (row) {
    var keys = byRow ? byRow.get(row) : null;
    (keys || []).forEach(function (k) { if (!seen[k]) { seen[k] = true; out.push(k); } });
  });
  return out;
}
// A square's species (TASK-017), pure: its summary rows, most records first, then name —
// the order the panel's table lists them in.
function squareSpeciesRows(rows) {
  return (rows || []).slice().sort(function (a, b) { return b[4] - a[4] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); });
}

function readMapReference(d) {
  if (!isObj(d) || d.schema_version !== 1 || !isObj(d.source) || !Array.isArray(d.bbox) ||
    d.bbox.length !== 4 || !Array.isArray(d.land) || !Array.isArray(d.places)) return { ok: false };
  var placesOk = d.places.every(function (p) {
    return isObj(p) && typeof p.en === 'string' && typeof p.ja === 'string' &&
      Array.isArray(p.aliases) && Array.isArray(p.at) && p.at.length === 2 &&
      typeof p.at[0] === 'number' && typeof p.at[1] === 'number' &&
      (p.area_id === undefined || typeof p.area_id === 'string');
  });
  if (!placesOk) return { ok: false };
  return { ok: true, data: d };
}

export {
  COUNT_BANDS, FILTER_T, KIND_T, SHARE_BANDS, activeFilters, attributionHtml, countBandLabel,
  filterSpecies, findSlice, ft, invertSpeciesSquares, isValid, jaHtml, kindLabel, latestOnly,
  mapMode, monthBarHeight, nameIndexTrusted, panelSquares, readArea, readDashboard, readIndex,
  readMapReference, readResearch, readSpeciesGenus, readSpeciesIndex, readSpeciesNames,
  readSpeciesSquares, readSpeciesSummary, researchJoins, researchView, resolveSnapshots,
  samplingNote, shareBandLabel, sourceDoiHtml, squareSpeciesRows, squaresTrusted, summaryTrusted,
  unpublishedCells, visibleRows, whereText,
};

// May index/detail joins render together? Only while snapshots agree (or are unknown).
export function detailJoinOf(res, indexSnap) {
  return !(res.snapshot && indexSnap && res.snapshot !== indexSnap);
}


// lead_totals.candidates (renamed from neighbour_only, TASK-017); the fallback covers
// dashboard.json copies published before the rename — drop it after the next publish.
export function leadsTotal(lt) {
  return lt ? (lt.candidates != null ? lt.candidates : lt.neighbour_only) : undefined;
}
