var LABELS = {
  PRESERVED_SPECIMEN: ['Preserved specimen', '標本'],
  MATERIAL_SAMPLE: ['DNA / sample', '試料・DNA'],
  HUMAN_OBSERVATION: ['Field observation', '観察記録'],
  LIVING_SPECIMEN: ['Living culture', '生体・培養株'],
  OCCURRENCE: ['Other occurrence', 'その他の記録'],
  MATERIAL_CITATION: ['Literature citation', '文献記録'],
  OBSERVATION: ['Observation', '観察'],
  MACHINE_OBSERVATION: ['Machine observation', '機械観測'],
  FOSSIL_SPECIMEN: ['Fossil', '化石'],
  species: ['To species', '種まで同定'],
  genus: ['To genus only', '属まで'],
  higher: ['Family or above', '科以上'],
  Unknown: ['Unknown', '不明']
};
var TRIAGE = {
  'Japanese genus-only records exist: check them': ['Check Japanese genus-only records', '国内の属止まり記録を確認'],
  'genus unrecorded in Japan': ['Genus also unrecorded in Japan', '属も国内未記録'],
  'genus known in Japan': ['Genus known in Japan', '属は国内記録あり']
};
var MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtInt(n) { return Number(n || 0).toLocaleString('en-US'); }
function pct(a, b) { if (!b) return '–'; return Math.round((100 * a) / b) + '%'; }
// Method footer (spec item 10): snapshot date and missing-coordinate share both come
// from the loaded dashboard.json, never from copy; an absent field renders as a dash.
function methodSnapshot(d) {
  var g = d && d.generated;
  return typeof g === 'string' && g ? g : '–';
}
function missingCoordsPct(d) {
  var t = d && d.totals;
  if (!t || typeof t.records !== 'number' || !t.records || typeof t.georeferenced !== 'number') return '–';
  return Math.round(100 - (100 * t.georeferenced) / t.records) + '%';
}
function humanize(key) {
  var s = String(key).toLowerCase().replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function label(key, lang) {
  var pair = LABELS[key];
  if (!pair) return humanize(key);
  return lang === 'ja' ? pair[1] : pair[0];
}
function triage(hint, lang) {
  var pair = TRIAGE[hint];
  if (!pair) return hint;
  return lang === 'ja' ? pair[1] : pair[0];
}
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function monthName(i, lang) { return lang === 'ja' ? i + '月' : MONTHS_EN[i - 1]; }

// Species links (spec item 5): a COL backbone key gives a stable taxon page,
// the legacy backbone key still resolves (/species/<key> redirects on GBIF's
// side), and only a keyless row falls back to a name search. Keys arrive with
// the next data publish; until then every row takes the search branch.
var GBIF_SEARCH = 'https://www.gbif.org/taxon/search?q=';
function gbifTaxonUrl(colKey, legacyKey, name) {
  if (colKey) return 'https://www.gbif.org/taxon/' + colKey;
  if (legacyKey) return 'https://www.gbif.org/species/' + legacyKey;
  return GBIF_SEARCH + encodeURIComponent(name);
}

/* ---- species bundles (TASK-010, spec item 8). ShroomHunt publishes one file per
   genus plus species/index.json; both are lazy-loaded behind the name toggles and
   every fetch failure degrades to the plain linked name. Bilingual strings live here
   (LABELS pattern) so the assembly helpers stay pure and testable. */
var SPECIES_T = {
  ev_s: ['specimen', '標本'], ev_d: ['DNA', 'DNA'], ev_o: ['sighting', '観察'],
  areas: ['{n} areas', '{n}地域'],
  eastYes: ['Recorded in neighbouring East Asia: yes', '近隣の東アジアでの記録：あり'],
  eastNo: ['Recorded in neighbouring East Asia: no', '近隣の東アジアでの記録：なし'],
  endemic: ['Endemic as of 2016 (Hosoya et al.)', '2016年時点の固有種（細矢ほか 2016）'],
  wiki: ['Wikipedia', 'ウィキペディア'],
  mhlw: ['MHLW risk profile', '厚労省リスクプロファイル'],
  lit: ['Literature', '文献'],
  me: ['MushroomExpert (North America)', 'MushroomExpert（北米）'],
  filePage: ['file', 'ファイル'],
  notEdible: ['Not for deciding whether a mushroom is edible.', '食用可否の判断に用いないでください。'],
  noPage: ['No public page for this taxon', 'この分類群の公開ページはありません'],
  gbifAria: ['Open in GBIF (new tab)', 'GBIFで開く（新しいタブ）'],
  markToxic: ['Toxic: see the MHLW risk profile', '毒：厚労省のリスクプロファイル参照'],
  markEndemic: ['Listed as endemic in Hosoya et al. 2016', '2016年の保全状況に基づく固有種（細矢ほか 2016）'],
  // 和名 sources (TASK-019): the species panel's tag, and the attribution sentence the
  // v2 sources object fills — the claims come from the data, only the frame is copy
  src_katsumoto: ['Source: Katsumoto 2010', '出典：勝本（2010）'],
  src_col: ['Source: COL', '出典：COL'],
  src_wikipedia: ['Source: Wikipedia', '出典：Wikipedia'],
  attrOne: ['Japanese names come from {s}.', '和名は{s}を使っています。'],
  attrMany: ['Japanese names follow {first}. Where it has none we use {rest}.', '和名は、{first}を優先し、次に{rest}を使っています。'],
  attrThen: [', then ', '、最後に']
};
function st(k, lang) { var p = SPECIES_T[k]; return lang === 'ja' ? p[1] : p[0]; }

function speciesSlugFor(name) {
  var first = String(name == null ? '' : name).trim().split(/\s+/)[0];
  return first ? first.toLowerCase() : null;
}
function findSpeciesEntry(entries, colKey, legacyKey, name) {
  var list = entries || [];
  var by = function (f) { return list.filter(f)[0] || null; };
  var hit;
  if (colKey) { hit = by(function (e) { return e.key != null && String(e.key) === String(colKey); }); if (hit) return hit; }
  if (legacyKey) { hit = by(function (e) { return e.legacy_key != null && String(e.legacy_key) === String(legacyKey); }); if (hit) return hit; }
  if (name) return by(function (e) { return e.name === name; });
  return null;
}
// Markers only when true: ⚠ = an MHLW risk profile exists; 固有 = endemic per Hosoya 2016.
function speciesMarkers(entry) {
  var x = (entry && entry.external) || {};
  return { toxic: !!x.mhlw_url, endemic: x.endemic_hosoya2016 === true };
}
function markersHtml(m, lang) {
  var out = '';
  if (m.toxic) out += '<span class="fd-mark fd-mark--toxic" role="img" aria-label="' + esc(st('markToxic', lang)) + '" title="' + esc(st('markToxic', lang)) + '">⚠</span>';
  if (m.endemic) out += '<span class="fd-mark fd-mark--endemic" lang="ja" role="img" aria-label="' + esc(st('markEndemic', lang)) + '" title="' + esc(st('markEndemic', lang)) + '">固有</span>';
  return out;
}
// Monthly bar heights (shared with the area rows): reuse below for bundle months.
function monthStrip(m, hi, lang) {
  var max = Math.max.apply(null, m) || 1;
  return '<span class="fd-ms" aria-hidden="true">' + m.map(function (v, i) {
    return '<i class="' + (v ? 'on' : '') + (hi === i + 1 ? ' hi' : '') + '" style="--v:' + (v ? (0.35 + 0.65 * v / max).toFixed(2) : 0) + '"></i>';
  }).join('') + '</span><span class="fd-sr">' + m.map(function (v, i) { return v ? monthName(i + 1, lang) : ''; }).filter(Boolean).join(', ') + '</span>';
}
// The inline details row and the deep-link card share this body (~120 px target):
// 96 px Commons thumb with credit, one fact line, one only-if-present link row, the
// fixed not-for-edibility line. No edibility anywhere; links only, never copied text.
function speciesDetailsHtml(entry, lang, monthHi) {
  var e = entry || {}, x = e.external || {};
  var facts = [];
  var tiers = ['s', 'd', 'o'].map(function (k) {
    var v = e.records_by_tier && e.records_by_tier[k];
    return v ? fmtInt(v) + ' ' + st('ev_' + k, lang) : null;
  }).filter(Boolean).join(' · ');
  if (tiers) facts.push(esc(tiers));
  if (Array.isArray(e.fruiting_months) && e.fruiting_months.length === 12) facts.push(monthStrip(e.fruiting_months, monthHi, lang));
  var nAreas = (e.area_ids || []).length;
  if (nAreas) facts.push(esc(st('areas', lang).replace('{n}', fmtInt(nAreas))));
  facts.push(esc(e.east_asia ? st('eastYes', lang) : st('eastNo', lang)));
  if (x.endemic_hosoya2016 === true) facts.push(esc(st('endemic', lang)));
  var links = ['<a href="' + gbifTaxonUrl(e.key || undefined, e.legacy_key || undefined, e.name) + '" target="_blank" rel="noopener">GBIF</a>'];
  var wiki = x.wikipedia_ja || x.wikipedia_en;
  if (wiki) links.unshift('<a href="' + esc(wiki) + '" target="_blank" rel="noopener">' + esc(st('wiki', lang)) + '</a>');
  if (x.mhlw_url) links.push('<a href="' + esc(x.mhlw_url) + '" target="_blank" rel="noopener">' + esc(st('mhlw', lang)) + '</a>');
  var lit = Array.isArray(x.literature) ? x.literature : [];
  lit.forEach(function (r, i) {
    if (!r || !r.doi) return;
    var label = i === 0 ? st('lit', lang) + (lit.length > 1 ? ' (' + lit.length + ')' : '') : (r.year != null ? String(r.year) : 'DOI');
    links.push('<a href="' + esc(r.doi) + '" target="_blank" rel="noopener"' + (r.title ? ' title="' + esc(r.title) + '"' : '') + '>' + esc(label) + '</a>');
  });
  if (x.mushroomexpert_url) links.push('<a href="' + esc(x.mushroomexpert_url) + '" target="_blank" rel="noopener">' + esc(st('me', lang)) + '</a>');
  var photo = '';
  if (x.photo && x.photo.thumb_url) {
    var p = x.photo;
    photo = '<div class="fd-detail__fig"><img src="' + esc(p.thumb_url) + '" width="96" height="96" loading="lazy" decoding="async" alt="' + esc(e.name || '') + '">' +
      '<span class="fd-detail__credit">' + esc(p.author || '') +
      (p.licence ? (p.licence_url ? ' · <a href="' + esc(p.licence_url) + '" target="_blank" rel="noopener">' + esc(p.licence) + '</a>' : ' · ' + esc(p.licence)) : '') +
      (p.file_page ? ' · <a href="' + esc(p.file_page) + '" target="_blank" rel="noopener">' + esc(st('filePage', lang)) + '</a>' : '') +
      '</span></div>';
  }
  return photo + '<div class="fd-detail__body">' +
    '<p class="fd-detail__facts">' + facts.join(' · ') + '</p>' +
    '<p class="fd-detail__links">' + links.join(' <span aria-hidden="true">·</span> ') + '</p>' +
    '<p class="fd-detail__note">' + esc(st('notEdible', lang)) + '</p></div>';
}
// The name cell in the Recorded / Could-be-found tables: a toggle button wrapping
// the italic name with the GBIF ↗ as a sibling link. plain=true is the degradation
// path once the bundles are known to be unavailable: today's linked-name rendering.
// ja is the 和名 (TASK-015), shown next to the name when the names bundle holds one.
function speciesNameCell(colKey, legacyKey, name, plain, lang, ja) {
  var url = gbifTaxonUrl(colKey || undefined, legacyKey || undefined, name);
  var after = ja ? ' <span lang="ja" class="fd-ja">' + esc(ja) + '</span>' : '';
  if (plain) return '<a class="fd-plainname" href="' + url + '" target="_blank" rel="noopener"><i>' + esc(name) + '</i>' + after + '</a>';
  return '<button type="button" class="fd-name-toggle" aria-expanded="false" data-sp-col="' + esc(colKey || '') + '" data-sp-legacy="' + esc(legacyKey || '') + '" data-sp-name="' + esc(name) + '"><i>' + esc(name) + '</i></button>' + after +
    '<a class="fd-gbif" href="' + url + '" target="_blank" rel="noopener" aria-label="' + esc(st('gbifAria', lang)) + '">↗</a>';
}

// Inspector Overview (TASK-007), computed in the browser from an area's species rows.
// areaEvidenceMix sums each row's per-code evidence counts: [[code, records]] desc.
function areaEvidenceMix(species) {
  var sum = {};
  (species || []).forEach(function (s) {
    var e = (s && s.e) || {};
    Object.keys(e).forEach(function (k) { sum[k] = (sum[k] || 0) + (e[k] || 0); });
  });
  return Object.keys(sum).map(function (k) { return [k, sum[k]]; })
    .sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); });
}
// topFamilies: [[family, species, records]] — one row per species already, so species
// counts rows and records sums r. Sorted by species, then records (dashboard.json's
// national families use the same [name, species, records] field order).
function topFamilies(species, n) {
  var fam = {};
  (species || []).forEach(function (s) {
    if (!s) return;
    var f = s.f || ''; // family unknown: its own bucket, labelled by familyLabel at render
    var row = fam[f] || (fam[f] = [f, 0, 0]);
    row[1] += 1;
    row[2] += s.r || 0;
  });
  return Object.keys(fam).map(function (k) { return fam[k]; })
    .sort(function (a, b) { return b[1] - a[1] || b[2] - a[2] || (a[0] < b[0] ? -1 : 1); })
    .slice(0, n == null ? 6 : n);
}
// Overview "top recorded": ranked by specimen + sighting records so a DNA soil survey
// (Okinawa Island: Global soil organisms) does not fill the top 5 with soil microfungi.
// DNA-only rows drop here; the Recorded tab still lists every species, tagged.
function topRecorded(species, n) {
  return (species || []).map(function (s) {
    var e = (s && s.e) || {};
    return { row: s, count: (e.s || 0) + (e.o || 0) };
  }).filter(function (x) { return x.row && x.count > 0; })
    .sort(function (a, b) { return b.count - a.count || (a.row.n < b.row.n ? -1 : a.row.n > b.row.n ? 1 : 0); })
    .slice(0, n == null ? 5 : n);
}
// Family incertae sedis ships as an empty name; label it rather than draw a blank bar.
function familyLabel(f, lng) {
  return f ? f : (lng === 'ja' ? '科不明' : 'Family unknown');
}
// Inspector tabs: Overview | Recorded | Could be found. The choice persists across
// area changes; arrows wrap. Unknown names fall back to the first tab.
var TABS = ['overview', 'recorded', 'possible'];
function nextTab(current, step) {
  var i = TABS.indexOf(current);
  if (i < 0) i = 0;
  return TABS[(i + (step % TABS.length) + TABS.length) % TABS.length];
}

function areaMeta(sel, t, matches) {
  var tot = sel.detail ? sel.detail.totals : { records: sel.row.records, species: sel.row.species };
  var meta = [fmtInt(tot.records) + ' ' + t('records'), fmtInt(tot.species) + ' ' + t('species')];
  if (sel.detail) {
    if (tot.squares) meta.push(fmtInt(tot.squares) + ' ' + t('squares'));
    if (tot.by_name) meta.push(fmtInt(tot.by_name) + ' ' + t('byName'));
    if (tot.unresolved) meta.push(fmtInt(tot.unresolved) + ' ' + t('unresolved'));
  }
  if (matches != null) meta.push(t('matching').replace('{n}', fmtInt(matches)));
  return meta;
}

function leadRows(leads, lang) {
  var head = lang === 'ja'
    ? ['種', '科', '近隣国の記録', 'MOの記録', '次の確認']
    : ['Species', 'Family', 'Nearby records', 'MO records', 'What to check'];
  var mobile = [];
  var body = leads.map(function (l) {
    var url = gbifTaxonUrl(l[5], l[6], l[0]);
    var link = '<a href="' + url + '" target="_blank" rel="noopener"><i>' + esc(l[0]) + '</i></a>';
    var action = esc(triage(l[4], lang));
    var family = esc(familyLabel(l[1], lang));
    mobile.push('<li>' + link + '<div>' + action + '</div><details><summary>' + family + '</summary>' +
      head[2] + ' · ' + fmtInt(l[2]) + ' / ' + head[3] + ' · ' + fmtInt(l[3]) + '</details></li>');
    return '<tr><td>' + link + '</td><td>' + family + '</td><td class="num">' +
      fmtInt(l[2]) + '</td><td class="num">' + fmtInt(l[3]) + '</td><td>' + action + '</td></tr>';
  }).join('');
  var table = '<thead><tr>' + head.map(function (h, i) {
    return '<th' + (i === 2 || i === 3 ? ' class="num"' : '') + '>' + esc(h) + '</th>';
  }).join('') + '</tr></thead><tbody>' + body + '</tbody>';
  return { mobile: mobile.join(''), table: table };
}

export {
  areaMeta, leadRows,
  MONTHS_EN, SPECIES_T, TABS, areaEvidenceMix, esc, familyLabel, findSpeciesEntry, fmtInt,
  gbifTaxonUrl, label, markersHtml, methodSnapshot, missingCoordsPct, monthName, monthStrip,
  nextTab, pct, speciesDetailsHtml, speciesMarkers, speciesNameCell, speciesSlugFor, st,
  topFamilies, topRecorded, triage,
};
