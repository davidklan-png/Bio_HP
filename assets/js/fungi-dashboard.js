// Shroom Hunter browser controller. Node tests use the same ES modules.
import {
  JAPAN_BOX, MESH_DLAT, MESH_DLON, STREET_ASSETS, areaAt, areaOutline, boundaryRings, bucket,
  cellEdges, genusAreaIds, injectAssets, mapSize, meshKey, nameOutline, outlineBox, parseCellKey,
  project, runLocate, tapGuard, tapTransition, unproject, zoomBox,
} from './fungi/map.js';
import {
  detailJoinOf, leadsTotal, activeFilters, attributionHtml, countBandLabel, filterSpecies, ft, invertSpeciesSquares,
  jaHtml, latestOnly, mapMode, monthBarHeight, nameIndexTrusted, panelSquares, readArea,
  readDashboard, readIndex, readMapReference, readResearch, readSpeciesGenus, readSpeciesIndex,
  readSpeciesNames, readSpeciesSquares, readSpeciesSummary, researchJoins, researchView,
  resolveSnapshots, samplingNote, shareBandLabel, sourceDoiHtml, squareSpeciesRows, squaresTrusted,
  summaryTrusted, unpublishedCells, visibleRows, whereText,
} from './fungi/data.js';
import {
  SPECIES_T, TABS, areaMeta, areaEvidenceMix, esc, familyLabel, findSpeciesEntry, fmtInt,
  gbifTaxonUrl, label, markersHtml, methodSnapshot, missingCoordsPct, monthName, monthStrip,
  nextTab, pct, speciesDetailsHtml, speciesMarkers, speciesNameCell, speciesSlugFor, st,
  topFamilies, topRecorded, leadRows,
} from './fungi/display.js';
import {
  disjointAreaIds, extraWords, familyGenera, foldQuery, genusFileSlug, isLatinQuery, mapSpeciesRank, nameFold,
  nameRowIdx, noMatchKind, searchAll, speciesByKey, suggestGroups, summarySpeciesRank,
} from './fungi/search.js';
import {
  historyAction, parseAreaHash, parseSpeciesHash,
} from './fungi/routing.js';

export * from './fungi/map.js';
export * from './fungi/data.js';
export * from './fungi/routing.js';
export * from './fungi/search.js';
export * from './fungi/display.js';

if (typeof window !== "undefined") startDashboard(window);

function startDashboard(root) {
  /* ---------------------------------------------------------------- browser rendering */
  var doc = root.document;
  var lang = (doc.documentElement.getAttribute('lang') || 'en').indexOf('ja') === 0 ? 'ja' : 'en';
  var T = {
    records: ['records', '件'],
    species: ['species', '種'],
    square: ['~10 km square', '約10km四方'],
    loadError: ['The dashboard data could not be loaded.', 'ダッシュボードのデータを読み込めませんでした。'],
    indexError: ['Areas are unavailable right now; the national picture still works.', '地域データは現在利用できません。地図と国内の集計は表示しています。'],
    areaError: ['This area could not be loaded.', 'この地域のデータを読み込めませんでした。'],
    loadingArea: ['Loading', '読み込み中'],
    snapMismatch: ['The data files were updated mid-load; each part is shown separately.', '読み込み中にデータが更新されたため、各データを個別に表示しています。'],
    loc_located: ['Showing the ~10 km square containing your location.', '現在地を含む約10km区画を表示しました。'],
    loc_denied: ['Location permission was denied.', '位置情報の利用が拒否されました。'],
    loc_timeout: ['Getting your location timed out.', '位置情報の取得がタイムアウトしました。'],
    loc_unavailable: ['Your location could not be determined.', '位置情報を取得できませんでした。'],
    loc_unsupported: ['This browser cannot share your location.', 'このブラウザは位置情報に対応していません。'],
    loc_inaccurate: ['The location fix is too imprecise to place you in one square.', '位置の精度が低く、区画を特定できません。'],
    loc_outside: ['Your location is outside the mapped area.', '現在地が地図の範囲外です。'],
    locHint: ['Use Open area to see it in detail.', '「地域を開く」で詳細を表示できます。'],
    downloaded: ['downloaded', '取得日'],
    previewHint: ['tap to preview', 'タップで概要'],
    openArea: ['Open area', '地域を開く'],
    returnedAll: ['Back to all of Japan.', '日本全体の表示に戻りました。'],
    squares: ['squares', '区画'],
    byName: ['matched by place name', '地名で照合'],
    unresolved: ['records not identified to species', '件は種まで未同定'],
    sampling: ['≈{share}% of records in this area come from one survey ({title}).', 'この地域の記録の約{share}%は1つの調査（{title}）によるものです。'],
    streetLoading: ['Loading the interactive map…', '詳細地図を読み込み中…'],
    streetReady: ['Map ready. Tap a square to preview it; tap again to open its area.', '地図を表示しました。区画をタップで概要、もう一度タップで地域を開きます。'],
    streetFail: ['Street map tiles are unavailable, so the simple map is back. Press Retry for the street map.', '詳細地図のタイルを取得できないため、簡易地図に戻りました。「再試行」で詳細地図に戻れます。'],
    streetExit: ['Back to the simple map.', '簡易地図に戻りました。'],
    researchLoading: ['Loading research data…', 'リサーチデータを読み込み中…'],
    researchUnavailable: ['Research data is unavailable; the map keeps showing all-time records.', 'リサーチデータは利用できません。地図は引き続き全期間の記録を表示しています。'],
    researchSlice: ['This month and kind combination was withheld: no square has a public estimate.', 'この月・種類の組み合わせは非公開です。公開推定値のある区画はありません。'],
    noEstimate: ['No public estimate for this filter (has records overall)', 'この条件の公開推定値なし（全期間では記録あり）'],
    researchEst: ['estimated records', '推定記録数'],
    researchShare: ['genus-only share', '属のみの割合'],
    researchWithheld: ['withheld', '非公開'],
    resetAll: ['Reset all', 'すべて解除'],
    remove: ['Remove filter: {label}', '{label}を解除'],
    matching: ['Matching species: {n}', '条件に合う種：{n}'],
    searchCount: ['results', '件の結果'],
    nameFailed: ['The details could not be loaded. Try again in a moment.', '詳細を読み込めませんでした。しばらくしてからもう一度お試しください。'],
    geoDead: ['Area and place search are unavailable: their data could not be loaded. Scientific names can still be searched.', '地域一覧も地名データも読み込めないため、地域・地名の検索は利用できません。学名は検索できます。'],
    sgAreas: ['Areas', '地域'],
    sgPlaces: ['Places', '地名'],
    sgSpecies: ['Species', '種'],
    sgGenera: ['Genera', '属'],
    sgFamilies: ['Families', '科'],
    genera: ['genera', '属'],
    sgGroups: ['Island groups', '島しょ群'],
    sgIslands: ['Islands', '島'],
    moreCount: ['+{n} more', '他{n}件'],
    noResults: ['No matches.', '該当なし。'],
    noResultsNames: ['No matches. Search by scientific name (genus or species).', '該当なし。学名（属名・種名）で検索できます。'],
    namesLoading: ['Loading species names…', '学名データを読み込み中…'],
    namesUnavailable: ['Species-name search is unavailable right now; islands and places still work.', '学名検索は現在利用できません。島・地名は検索できます。'],
    chipSpecies: ['Species: {name}', '種：{name}'],
    chipGenus: ['Genus: {name}', '属：{name}'],
    chipFamily: ['Family: {name}', '科：{name}'],
    chipSquare: ['Square: {name}', 'マス：{name}'],
    squareTitle: ['Square {key}', 'マス {key}'],
    squareMeta: ['About 10 km · {n} species (all time, all kinds)', '約10km四方 · 種 {n}（全期間・すべての菌類）'],
    sqSpecies: ['Squares recording this species (all time, all kinds)', 'この種が記録されたマス（全期間・すべての菌類）'],
    sqGenus: ["Squares recording this genus' species (all time, all kinds)", 'この属の種が記録されたマス（全期間・すべての菌類）'],
    recJapan: ['Records in Japan', '全国の記録数'],
    formerly: ['(formerly {name})', '（旧名：{name}）'],
    also: ['(also {name})', '（別名：{name}）'],
    genusSquares: ['Squares with many genus-only records', '属止まりの記録が多い区画'],
    geoLoading: ['Loading place names…', '地名データを読み込み中…'],
    geoAbsent: ['Place search is unavailable: the reference geography could not be loaded.', '参照地理データを読み込めないため、地名検索は利用できません。'],
    masking: ['Sensitive species are hidden.', '保護対象種は非表示です。'],
    searchCentred: ['Map centred on', '表示位置を移動：'],
    noSpecies: ['No species match these filters.', '条件に合う種はありません。'],
    noPossible: ['No nearby candidates of this kind.', 'この種類の候補はありません。'],
    areasN: ['areas', '地域'],
    mapspEmpty: ['Open a square or island on the map to list its species here.', '地図のマスや島を開くと、ここに種が一覧表示されます。'],
    mapspNote: ['All-time records in the areas you opened. Groups include their islands. Month filters select species with records in that month.', '開いた地域の全期間の記録数です。島しょ群は所属する島を含みます。月を選ぶと、その月に記録のある種に絞ります。'],
    mapspNational: ['All public species nationwide, ranked by number of areas with records.', '全国の公開種を、記録のある地域数の順に表示しています。'],
    showAll: ['Show all', 'すべて表示'],
    showFewer: ['Show fewer', '表示を減らす'],
    showMore: ['Show more', 'さらに表示'],
    seeAll: ['See all', '一覧を見る'],
    topRecorded: ['Top recorded species (specimens and sightings)', '記録数の多い種（標本・観察）'],
    topPossible: ['Most likely to be found here', '見つかる可能性が高い種'],
    japanLeads: ['<b>{n}</b> neighbouring species have no Japanese record in this GBIF snapshot. <a href="#fd-leads">See the leads</a>.',
      '近隣の東アジアに記録があり、日本のGBIF記録にない種は<b>{n}</b>種です。<a href="#fd-leads">調査の手がかりを見る</a>。'],
    of: ['of', '/'],
    km: ['km', 'km'],
    islands: ['Islands', '島'],
    where: ['Where / habitat', '場所・生息環境'],
    nearest: ['Nearest record', '最寄りの記録'],
    likelihood: ['Likelihood', '可能性'],
    months: ['Months found', '記録された月'],
    family: ['Family', '科'],
    sp: ['Species', '種'],
    rec: ['Records', '記録数'],
    evidence: ['Evidence', '証拠']
    // ev_s/ev_d/ev_o moved into SPECIES_T (TASK-010): the pure species assembly
    // needs the same tier words, so one table serves both call sites.
  };
  function t(k) { return lang === 'ja' ? T[k][1] : T[k][0]; }
  function $(id) { return doc.getElementById(id); }

  // sel = { row: validated index row, detail: area file|null, failed: bool }. joins is
  // false only after a snapshot mismatch survived its one cache-bypassed refetch.
  // tab/spLimit/possLimit: the inspector tab persists across area changes (never in the
  // URL); the row windows step +100 from AREA_ROWS on each Show more.
  var AREA_ROWS = 50;
  var MAPSP_ROWS = 50; // species-on-map disclosure: first window, then +50 per Show more
  var state = { d: null, index: null, sel: null, kind: 'all', month: 0, box: JAPAN_BOX, // month + kind: all / m / l / o, both drive the map (TASK-013)
    cache: {}, cacheSnap: undefined, seenAreas: {}, tab: 'overview', spLimit: AREA_ROWS, possLimit: AREA_ROWS, joins: true, detailJoin: true,
    q: '', mapspLimit: MAPSP_ROWS,
    name: null, nout: null, // the open 種／属／科 panel {id, label, …} and its outline sets (TASK-014/015)
    locCell: null, snaps: { dashboard: null, index: null },
    bootBypassed: false, dDone: false, iDone: false, routed: false };
  var areaRequests = latestOnly();
  var tapState = null; // { cell: meshKey|null, areaId: id|null } once a square is previewed
  var meshCells = {};  // meshKey -> mesh row [lat, lon, records, species]
  var street = { on: false, loading: false }; // street-mode session state
  // mesh-research.json (Phase 3B, TASK-013): fetched on the first non-default filter and on the
  // first genus pick (TASK-014), never at boot; a payload that fails validation or joins no
  // loaded snapshot leaves the map on all-time records and says so.
  var research = { fetched: false, bypassed: false, loading: false, pending: null, res: null, lastNote: '' };
  var geo = { status: 'idle', places: null, ref: null }; // reference geography: coast + labels + place search
  var search = { refresh: null, live: false }; // refresh re-applies availability + re-runs the query;
  // live: the visitor is at the input (focused or typing). A picked option ends that, so data
  // arriving afterwards (mesh-research.json on a genus pick) never reopens the popup.

  /* ---- species details (TASK-010, spec item 8). The bundles load lazily behind the
     first toggle (index.json once, then the one genus file) and cache in memory for
     ~60 s. No data → the name degrades back to today's plain linked name; the browser
     still makes no API calls beyond those two bundle fetches and the Commons <img>. */
  var SPECIES_TTL = 60000;
  var species = { dead: false, deadAt: 0, index: null, indexAt: 0, genera: {} };
  var openDetail = null;      // { btn, row } — one details row open at a time
  var speciesTriedKey = null; // the last #species-<key> the router attempted

  /* ---- species/summary.json (TASK-014): every published name for search. Fetched once, on
     the first Latin query or #species-<key> that needs it — never per keystroke — and used
     only when it is the file the species index describes (summaryTrusted). A mismatch gets
     the standard treatment: one cache-bypassed refetch, then name search stays off, noted. */
  var names = { status: 'idle', rows: null, bypassed: false, at: 0 }; // idle | loading | ready | absent | mismatch
  function sha256Hex(buf) {
    var subtle = root.crypto && root.crypto.subtle; // secure contexts only
    if (!subtle) return Promise.resolve(null);      // elsewhere the snapshot comparison alone decides
    return subtle.digest('SHA-256', buf).then(function (h) {
      return Array.prototype.map.call(new Uint8Array(h), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }
  function loadSummary(bypass) {
    names.status = 'loading';                      // synchronously: the next keystroke adds no request
    if (search.refresh) search.refresh();
    // A deployment between the two files leaves the cached index naming the old summary:
    // the bypassed retry must compare against a refetched index, or it fails the same way (PR #75 review)
    if (bypass) { species.index = null; species.genera = {}; } // and the genus files of the old publication
    else names.bypassed = false;                    // each fresh load earns its own bypassed retry
    names.pending = speciesFiles().then(function () { // the index names the file to expect; the promise is shared (PR #75 review)
      if (!species.index) throw new Error('no species index'); // nothing to check a summary against
      var index = species.index;
      return root.fetch(base + 'species/summary.json', { cache: bypass ? 'reload' : 'no-cache' })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(function (buf) {
          return sha256Hex(buf).then(function (sha) {
            var sum = readSpeciesSummary(JSON.parse(new TextDecoder().decode(buf)));
            if (summaryTrusted(sum, sha, index)) { names.status = 'ready'; names.rows = sum.rows; names.indexSnap = index.snapshot; return; }
            if (!names.bypassed) { names.bypassed = true; return loadSummary(true); }
            names.status = 'mismatch';
          });
        });
    })
      .catch(function () { names.status = 'absent'; names.at = Date.now(); })
      .then(function () {
        if (search.refresh) search.refresh();
        if (!state.month && state.kind === 'all') renderMapSpecies(); // the national ranking may just have become available
        return names.status;
      })
      .then(function (st) { names.pending = null; return st; });
    return names.pending;
  }
  // The one entry point: an idle summary loads, a long-dead one retries (SPECIES_TTL, like
  // the genus index), a load in flight is awaited, anything else answers at once. Called on
  // every Latin keystroke and by a species deep link.
  function ensureSummary() {
    if (names.status === 'loading' && names.pending) return names.pending; // one route must not call another's load "unavailable"
    if (names.status === 'idle' || (names.status === 'absent' && Date.now() - names.at > SPECIES_TTL)) return loadSummary(false);
    return Promise.resolve(names.status);
  }

  /* ---- species/names.json (TASK-015): the 和名, family and synonyms that ride the summary
     rows, one row per summary row. Fetched beside the summary on the first search
     keystroke, whatever the script — the two fetches run in parallel — and used only when
     it is the file the species index names (sha256), one publication with the loaded
     summary (snapshot, row count: row i belongs to row i). Any miss leaves search at its
     TASK-014 behaviour: Latin names, no promise broken. */
  var nameIndex = { status: 'idle', rows: null, jaBy: null, at: 0, pending: null,
    ja: null, sources: null, genusJaBy: null }; // v2 (TASK-019): the genus/family 和名 maps for search, the attribution's sources, the panels' genus 和名 by display token
  /* ---- one species-file load (TASK-017b review): names.json and squares.json share it —
     fetch → bytes → sha256 → parse → trust → apply, one catch to absent, one pending
     promise cleared when settled. The reader, its trust check and the apply stay per
     file, separate and tested; an untrusted file throws and lands in the catch. */
  function loadSpeciesBundle(bundle, path, parse) {
    bundle.pending = speciesFiles().then(function () { // the index names the file to expect; the promise is shared
      if (!species.index) throw new Error('no species index');
      return root.fetch(base + path, { cache: 'no-cache' })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(function (buf) {
          return sha256Hex(buf).then(function (sha) { return parse(buf, sha); });
        });
    })
      .catch(function () { bundle.status = 'absent'; bundle.at = Date.now(); })
      .then(function () { if (search.refresh) search.refresh(); return bundle.status; })
      .then(function (st) { bundle.pending = null; return st; });
    return bundle.pending;
  }
  function loadNameIndex() {
    nameIndex.status = 'loading';                 // synchronously: the next keystroke adds no request
    if (search.refresh) search.refresh();
    nameIndex.pending = loadSpeciesBundle(nameIndex, 'species/names.json', function (buf, sha) {
      // the summary settles beside the bytes: the trust check reads the states as they
      // settled — a summary that bypass-retried refetched the index too, so this compares
      // with the publication that survived
      return ensureSummary().then(function () {
        var nm = readSpeciesNames(JSON.parse(new TextDecoder().decode(buf)));
        if (!nameIndexTrusted(nm, sha, names, species.index)) throw new Error('untrusted names bundle');
        nameIndex.status = 'ready';
        nameIndex.rows = nm.rows;
        nameIndex.jaBy = {};                   // the rendered rows look their 和名 up by raw name
        nm.rows.forEach(function (r, i) { if (r[0]) nameIndex.jaBy[names.rows[i][0]] = r[0]; });
        // v2 (TASK-019): the maps search reads (a fresh object per load, so the fold cache
        // never outlives its data), the sources the attribution renders from, and the genus
        // 和名 by display token for the panels — genera_ja is keyed by COL slug, the row's r[1]
        nameIndex.ja = nm.sources ? { genera_ja: nm.genera_ja, families_ja: nm.families_ja } : null;
        nameIndex.sources = nm.sources || null;
        nameIndex.genusJaBy = {};
        if (nm.sources) nm.rows.forEach(function (r, i) {
          var tok = speciesSlugFor(names.rows[i][0]);
          if (tok && !(tok in nameIndex.genusJaBy)) nameIndex.genusJaBy[tok] = nm.genera_ja[r[1]] || nm.genera_ja[tok] || null;
        });
        extraWords(nm.rows);                   // the fold cost lands with the load, not a keystroke
        backfillJa();
        renderNameSources(nm);
      });
    });
    return nameIndex.pending;
  }
  // The 和名 of a genus or family in a panel (TASK-019): by display token through the map the
  // load built, by the Latin family name as the rows carry it. v1, or nothing: null.
  function genusJa(genus) {
    return (nameIndex.status === 'ready' && nameIndex.genusJaBy[speciesSlugFor(genus)]) || null;
  }
  function familyJa(family) {
    return (nameIndex.status === 'ready' && nameIndex.ja && nameIndex.ja.families_ja[family]) || null;
  }
  // The attribution follows the loaded bundle (TASK-019): v2's sources replace TASK-018's
  // Wikipedia-only sentence and their DOIs join the Data section; v1, or none, keeps the sentence.
  function renderNameSources(nm) {
    var v1 = $('fd-ja-attr-v1'), v2 = $('fd-ja-attr-v2'), list = $('fd-names-sources');
    var v2on = !!(nm && nm.sources);
    if (v1) v1.hidden = v2on;
    if (v2) { v2.hidden = !v2on; v2.innerHTML = v2on ? attributionHtml(nm.sources, lang) : ''; }
    if (list) { var html = v2on ? sourceDoiHtml(nm.sources, lang) : ''; list.innerHTML = html; list.hidden = !html; }
  }
  // The same shape as ensureSummary: an idle bundle loads, a long-dead one retries, a load
  // in flight is awaited. The keystroke entry point is ensureNameSearch (both files).
  function ensureNameIndex() {
    if (nameIndex.status === 'loading' && nameIndex.pending) return nameIndex.pending;
    if (nameIndex.status === 'idle' || (nameIndex.status === 'absent' && Date.now() - nameIndex.at > SPECIES_TTL)) return loadNameIndex();
    return Promise.resolve(nameIndex.status);
  }
  // Both name files on the first query, whatever its script: the summary answers Latin
  // queries alone (TASK-014); names.json adds the 和名, families and synonyms.
  function ensureNameSearch() {
    ensureSummary();
    return ensureNameIndex();
  }

  /* ---- species/squares.json (TASK-017): which square holds which species. Fetched on the
     first need — a 種／属 panel opening or a square first tapped — never at boot, one shared
     promise, and used only when it is the file the species index names (sha256, its own
     snapshot). The summary is not loaded here: a first tap costs the index and this file
     only, and the rows behind the indices load when a panel opens. Absent or untrusted:
     every feature below stays off and nothing else changes, no console error. */
  var squares = { status: 'idle', byRow: null, bySquare: null, at: 0, pending: null, indexSnap: null }; // idle | loading | ready | absent
  function squaresReady() { return squares.status === 'ready'; }
  function loadSquares() {
    squares.status = 'loading'; // synchronously: the next tap adds no request
    squares.pending = loadSpeciesBundle(squares, 'species/squares.json', function (buf, sha) {
      var sq = readSpeciesSquares(JSON.parse(new TextDecoder().decode(buf)));
      if (!squaresTrusted(sq, sha, species.index)) throw new Error('untrusted squares bundle');
      var inv = invertSpeciesSquares(sq.rows);
      squares.status = 'ready';
      squares.byRow = inv.byRow;
      squares.bySquare = inv.bySquare;
      squares.indexSnap = species.index.snapshot; // the publication its row indices mean
      squaresArrived();
    });
    return squares.pending;
  }
  // The same shape as ensureNameIndex: an idle bundle loads, a long-dead one retries, a load
  // in flight is awaited. Called when a 種／属 panel opens and when a square is first tapped.
  function ensureSquares() {
    if (squares.status === 'loading' && squares.pending) return squares.pending;
    if (squares.status === 'idle' || (squares.status === 'absent' && Date.now() - squares.at > SPECIES_TTL)) return loadSquares();
    return Promise.resolve(squares.status);
  }
  // The bundle landed: a panel open before it re-outlines (its squares join the areas), a
  // preview showing re-checks its button. The camera stays put — it fitted the areas, and
  // the squares are already inside the country.
  function squaresArrived() {
    if (state.name) applyNameOutline();
    if (tapState) renderPreview(tapState, meshCells[tapState.cell] || null);
    drawViews();
  }

  function speciesFiles() {
    if (species.index && Date.now() - species.indexAt < SPECIES_TTL) return Promise.resolve(species.index.files);
    if (!speciesFiles.pending) { // the summary and names loads share one index fetch (TASK-015)
      speciesFiles.pending = fetchJson(base + 'species/index.json', { cache: 'no-cache' })
        .then(readSpeciesIndex)
        .then(function (r) {
          if (!r.ok) throw new Error('invalid species index');
          species.index = r;
          species.indexAt = Date.now();
          species.dead = false; // recovered (PR #75 review): a summary retry can be what refetched it
          // A page left open across a deployment: the refreshed index names another summary, so
          // the next query reloads it instead of searching the previous publication (PR #75
          // review). The names rows and their 和名 ride the summary's publication too (TASK-015).
          // The squares can be ready while the summary is still idle (a square tapped first):
          // their row indices ride the index's publication on their own (PR #79 review)
          if (squares.status === 'ready' && squares.indexSnap !== r.snapshot) {
            squares.status = 'idle';
            squares.byRow = squares.bySquare = null;
            if (state.name) state.name.rowIdx = null;
          }
          if (names.status === 'ready' && names.indexSnap !== r.snapshot) {
            names.status = 'idle';
            nameIndex.status = 'idle';
            nameIndex.jaBy = null;
            squares.status = 'idle';
            squares.byRow = squares.bySquare = null; // squares rows ride the summary's publication too (TASK-017)
            species.genera = {}; // genus files belong to a publication too
            if (state.name) state.name.rowIdx = null; // a stored row index never outlives its publication: re-resolve by key
            nameIndex.ja = nameIndex.sources = nameIndex.genusJaBy = null; // and so does the attribution the v2 bundle fed (TASK-019)
            renderNameSources(null);
          }
          return r.files;
        })
        .catch(function () {
          species.dead = true; // index gone: every name degrades to a plain link
          species.deadAt = Date.now();
          return null;
        })
        .then(function (files) { speciesFiles.pending = null; return files; });
    }
    return speciesFiles.pending;
  }
  // One genus file, fetched once and cached ~60 s. display is the token rows are keyed by.
  function speciesGenusFile(slug, display) {
    var cached = species.genera[slug];
    if (cached && Date.now() - cached.at < SPECIES_TTL) return Promise.resolve(cached.entries);
    return fetchJson(base + 'species/' + encodeURIComponent(slug) + '.json', { cache: 'no-cache' })
      .then(readSpeciesGenus)
      .then(function (r) {
        if (!r.ok) return null;
        species.genera[slug] = { at: Date.now(), entries: r.entries };
        backfillMarkers(slug, r.entries, display);   // PR #66 review: match rows by their token
        return r.entries;
      })
      .catch(function () { return null; });
  }
  // A whole genus by name (TASK-014): its file's entries, the slug resolved through aliases.
  function speciesGenus(name) {
    return speciesFiles().then(function (files) {
      var slug = genusFileSlug(name, species.index && species.index.aliases);
      return slug && files && files[slug] ? speciesGenusFile(slug, speciesSlugFor(name)) : null;
    });
  }
  function speciesEntry(colKey, legacyKey, name) {
    if (species.dead && Date.now() - species.deadAt < SPECIES_TTL) return Promise.resolve(null);
    var display = speciesSlugFor(name);           // the token rows and markers are keyed by
    if (!display) return Promise.resolve(null);
    return speciesFiles().then(function (files) {
      var resolve = function () {                 // PR #66 review: the alias map loads WITH
        return (species.index && species.index.aliases            // the index, so resolution has
          && species.index.aliases[display]) || display;          // to happen after it, not before
      };
      var slug = resolve();
      if (!files || !files[slug]) return null;
      return speciesGenusFile(slug, display).then(function (entries) {
        return entries && findSpeciesEntry(entries, colKey, legacyKey, name);
      });
    });
  }
  // Once a genus file is in, every rendered row of that genus gains its markers —
  // a toxic row must not wait for its own toggle to be pressed first.
  function backfillMarkers(slug, entries, displaySlug) {
    // PR #66 review: aliased rows carry the display token, the file the accepted
    // slug — compare on whichever the rows actually use
    var want = displaySlug || slug;
    doc.querySelectorAll('.fd-name-toggle[data-sp-name]').forEach(function (b) {
      if (b.querySelector('.fd-mark') || speciesSlugFor(b.getAttribute('data-sp-name')) !== want) return;
      var e = findSpeciesEntry(entries, b.getAttribute('data-sp-col'), b.getAttribute('data-sp-legacy'), b.getAttribute('data-sp-name'));
      if (!e) return;
      var mk = markersHtml(speciesMarkers(e), lang);
      if (mk) b.insertAdjacentHTML('beforeend', mk);
    });
  }
  // The degradation path: swap a toggle for today's plain linked name (reusing the
  // pure builder keeps one source of markup truth).
  function degradeNameCell(btn) {
    if (!btn.isConnected) return;
    var old = btn.nextElementSibling;             // a backfilled 和名 would double next to the plain name
    if (old && old.classList.contains('fd-ja')) old.remove();
    var tmp = doc.createElement('span');
    tmp.innerHTML = speciesNameCell(btn.getAttribute('data-sp-col') || undefined,
      btn.getAttribute('data-sp-legacy') || undefined, btn.getAttribute('data-sp-name'), true, lang,
      jaOf(btn.getAttribute('data-sp-name')));
    btn.parentNode.replaceChild(tmp.firstChild, btn);
  }
  // The 和名 of a rendered scientific name, when the names bundle holds one (TASK-015).
  function jaOf(name) { return (nameIndex.jaBy && nameIndex.jaBy[name]) || null; }
  // The names.json row behind a species panel (TASK-019): its 和名 and source ride the summary
  // row, stored when search or a square opened it, resolved by key when an entry or a deep link
  // did (the same resolution as nameSquares). Null until both files are in.
  function speciesNameRow(n) {
    if (nameIndex.status !== 'ready' || names.status !== 'ready') return null;
    if (n.rowIdx == null) { var row = n.key ? speciesByKey(names.rows, n.key) : null; n.rowIdx = row ? names.rows.indexOf(row) : -1; }
    return n.rowIdx >= 0 ? nameIndex.rows[n.rowIdx] : null;
  }
  // Once the names bundle is in, rows rendered before it gain their 和名 — the same DOM
  // backfill the genus files' markers use, so an area opened before the first search
  // keystroke catches up without a re-render closing its open detail row.
  function backfillJa() {
    if (!nameIndex.jaBy) return;
    doc.querySelectorAll('.fd-name-toggle[data-sp-name]').forEach(function (b) {
      var nx = b.nextElementSibling;
      if (nx && nx.classList.contains('fd-ja')) return;
      var ja = nameIndex.jaBy[b.getAttribute('data-sp-name')];
      if (ja) b.insertAdjacentHTML('afterend', '<span lang="ja" class="fd-ja">' + esc(ja) + '</span>');
    });
    doc.querySelectorAll('a.fd-plainname').forEach(function (a) {
      if (a.querySelector('.fd-ja')) return;
      var i = a.querySelector('i'), ja = i && nameIndex.jaBy[i.textContent];
      if (ja) i.insertAdjacentHTML('afterend', ' <span lang="ja" class="fd-ja">' + esc(ja) + '</span>');
    });
  }
  function closeSpeciesDetail() {
    if (!openDetail) return;
    if (openDetail.btn.isConnected) openDetail.btn.setAttribute('aria-expanded', 'false');
    if (openDetail.row.isConnected) openDetail.row.remove();
    openDetail = null;
  }
  function toggleSpecies(btn) {
    if (openDetail && openDetail.btn === btn) return closeSpeciesDetail(); // second click closes
    closeSpeciesDetail(); // one row open at a time
    var row = btn.closest('tr');
    if (!row) return;
    btn.setAttribute('aria-expanded', 'true');
    var tr = doc.createElement('tr');
    tr.className = 'fd-detail';
    var td = doc.createElement('td');
    td.colSpan = Math.max(1, row.cells.length); // recorded rows carry 3–4 columns
    tr.appendChild(td);
    row.parentNode.insertBefore(tr, row.nextSibling);
    openDetail = { btn: btn, row: tr };
    speciesEntry(btn.getAttribute('data-sp-col') || null, btn.getAttribute('data-sp-legacy') || null, btn.getAttribute('data-sp-name'))
      .then(function (entry) {
        if (!openDetail || openDetail.btn !== btn) return; // superseded or closed meanwhile
        if (!entry) {
          if (species.dead) doc.querySelectorAll('.fd-name-toggle').forEach(degradeNameCell);
          else degradeNameCell(btn);
          closeSpeciesDetail();
          return;
        }
        td.innerHTML = speciesDetailsHtml(entry, lang, state.month);
      });
  }

  /* ---- 種／属 panels (TASK-014). One surface: a species picked from search, from a genus
     panel or from a #species-<key> deep link opens the same inspector panel, and its areas
     are outlined on the map. The panel takes the inspector the way an area does — the Japan
     overview and any open area step aside — and never goes through selectArea(). */
  function nameChip() {
    var n = state.name;
    if (!n || n.miss) return [];
    // The square chip carries the key, not the label: 「マス：431:1110」, no second space
    return [{ id: n.id, label: t(n.id === 'genus' ? 'chipGenus' : n.id === 'family' ? 'chipFamily' : n.id === 'square' ? 'chipSquare' : 'chipSpecies')
      .replace('{name}', n.id === 'square' ? n.key : n.label), removable: true }];
  }
  // A 種／属 panel's own squares (TASK-017), from the inverted bundle: a species passes its
  // one summary row index (stored when search or a square panel opened it from its row,
  // resolved by key when an entry or a deep link did), a genus the union over the rows its
  // panel lists — every listed entry's name looked up in the summary, COL aliases included.
  // All-time, so the month and kind chips never reshape it.
  function nameSquares(n) {
    if (!n || !squaresReady() || (n.id !== 'species' && n.id !== 'genus')) return [];
    var items;
    if (n.id === 'species') {
      if (n.rowIdx == null) { // opened from an entry or a #species-<key> link: resolve by key
        if (names.status !== 'ready') return []; // not yet: resolved and cached once the summary is in (PR #79 review)
        var row = n.key ? speciesByKey(names.rows, n.key) : null;
        n.rowIdx = row ? names.rows.indexOf(row) : -1;
      }
      items = [n.rowIdx];
    } else if (names.status === 'ready') items = (n.rows || []).map(function (e) { return nameRowIdx(names.rows)[e.name]; });
    else items = [];
    return panelSquares(squares.byRow, items);
  }
  // The outline sets both renderers read: a species' recorded areas (solid) and the areas
  // it could be found in (dashed); a genus' union over the rows its chips leave (solid).
  // A panel's own squares (TASK-017) ride along: the cells its species were recorded in.
  function applyNameOutline() {
    var n = state.name, o = { solid: [], dashed: [] };
    if (n && n.id === 'species' && n.entry) o = nameOutline(n.entry);
    else if (n && n.id === 'genus') o.solid = genusAreaIds(n.shown);
    var sq = nameSquares(n);
    state.nout = n && (o.solid.length || o.dashed.length || sq.length) ? {
      solid: areaOutline(o.solid, state.index), dashed: areaOutline(o.dashed, state.index), sq: sq } : null;
  }
  // Outline from the panel's data, then the camera — once per pick; the chips re-filter a
  // genus without moving it. The camera fits what was recorded: could-be-found areas can run
  // the length of the country and would leave a one-area species a speck (seen in the browser).
  function nameOutlined() {
    applyNameOutline();
    var o = state.nout, fit = null;
    if (o) fit = o.solid.islands.length + o.solid.keys.length ? o.solid : o.dashed;
    state.box = outlineBox(fit) || JAPAN_BOX;
    drawViews();
  }
  // Open a panel: whatever the inspector showed steps aside (state only — history is the
  // caller's), the crumb reads 日本全体 › the name, and the 表示中 line gains its chip. The
  // camera is left where it is: nameOutlined() moves it once, to the outline (showNameMiss,
  // to Japan). A stop at Japan in between is a second move inside the street map's zoom
  // animation, which Leaflet runs last (found in the browser: genus → species showed Japan).
  function openNameShell(n) {
    closeName();
    closeSpeciesDetail(); // the area's inline row leaves with the area: Escape must reach the panel (PR #75 review)
    areaRequests.start(null);
    state.sel = null;
    state.detailJoin = true;
    state.name = n;
    state.nout = null;
    $('fd-area').hidden = true;
    var jp = $('fd-japan');
    if (jp) jp.hidden = true;
    $('fd-name').hidden = false;
    setCrumb(null, n.label);
    showRetry(false);
    areaMsg(null);
    clearPreview();
  }
  // Close the panel: the Japan overview (or the area about to be selected) returns. A
  // visitor's close of a deep-linked species pushes the bare path, so Back returns to it.
  // The camera follows only on that close (the chip, Escape): the internal callers —
  // openNameShell, selectArea, clearArea — set it themselves, and a move in between races
  // theirs on the street map.
  function closeName(push) {
    if (!state.name) return;
    state.name = null;
    state.nout = null;
    speciesTriedKey = null; // a later Forward onto the same #species-<key> re-opens it
    $('fd-name').hidden = true;
    var jp = $('fd-japan');
    if (jp && !state.sel) jp.hidden = false;
    if (!state.sel) clearCrumb();
    renderActiveFilters();
    if (push) {
      $('fd-search-input').value = '';
      state.q = '';
      state.box = JAPAN_BOX;
      drawViews();
      renderMapSpecies();
      if (root.location.hash) pushUrl(root.location.pathname);
    }
  }
  // The generic miss takes no key and names nothing: a key that is nowhere published, and
  // a masked one, read exactly the same. A note (data unavailable) replaces the line, never
  // the rule.
  function nameMissHtml() {
    return '<p class="fd-empty">' + esc(st('noPage', lang)) + '</p>';
  }
  function showNameMiss(note) {
    openNameShell({ id: 'species', key: '', label: '', miss: true, note: note || '' });
    renderNamePanel();
    // Nothing to outline: the Japan view, as when a panel closes.
    state.box = JAPAN_BOX; drawViews();
    announce(note || st('noPage', lang));
  }
  // A species from search (its summary row) or from a genus panel (its entry): one panel.
  // Without its entry the body loads it, and the outline waits for it.
  function showSpecies(spec, source) {
    var e = spec.entry || null;
    var key = String(spec.key || (spec.row && (spec.row[1] || spec.row[2])) || (e && (e.key || e.legacy_key)) || '');
    // the summary row index rides the panel (TASK-017b review): an object identity would
    // miss the reloaded rows after a publication change, an index re-resolves by key
    var n = { id: 'species', key: key, rowIdx: spec.row && names.status === 'ready' ? names.rows.indexOf(spec.row) : null,
      label: spec.row ? spec.row[0] : e.name, entry: e, settled: !!e };
    speciesTriedKey = key; // shown: the router must not show it twice, but must after a close
    openNameShell(n);
    filterChanged();
    ensureSquares(); // its own squares load on first need (TASK-017)
    ensureNameIndex().then(function () { if (state.name === n) { applyNameOutline(); drawViews(); if (n.settled) renderNamePanel(); } }); // the summary may still be loading: the squares join it when it lands, and so does the 和名's source tag (TASK-019)
    announce(n.label);
    if (historyAction(source)) pushUrl('#species-' + key);
    if (n.settled) return nameOutlined();
    speciesEntry(spec.row[1], spec.row[2], spec.row[0]).then(function (entry) {
      if (state.name !== n) return; // superseded or closed meanwhile
      n.entry = entry || null;
      n.failed = !entry;            // the summary lists this species: no entry is a load failure, never an absence
      n.settled = true;
      renderNamePanel();
      nameOutlined();
    });
  }
  // Pick a genus: its file's species fill the panel (an aliased genus only the rows named
  // under it) and their areas outline the map. mesh-research.json, still unfetched, loads
  // here for the secondary list.
  function selectGenus(genus, source) {
    var token = foldQuery(genus);
    var n = { id: 'genus', key: token, label: genus, rows: null, shown: [], settled: false };
    openNameShell(n);
    filterChanged();
    announce(genus);
    ensureSquares(); // the genus' union loads on first need (TASK-017)
    ensureNameIndex().then(function () { if (state.name === n) { applyNameOutline(); drawViews(); if (n.settled) renderNamePanel(); } }); // the union needs the summary rows; the title its 和名 (TASK-019)
    if (historyAction(source) && root.location.hash) pushUrl(root.location.pathname);
    if (!researchReady()) (research.loading && research.pending ? research.pending : loadResearch(false))
      .then(function () { if (state.name === n) renderNamePanel(); });
    speciesGenus(genus).then(function (entries) {
      if (state.name !== n) return;
      var slug = genusFileSlug(genus, species.index && species.index.aliases);
      n.settled = true;
      n.failed = !entries; // the summary listed this genus: no file is a load failure, never an empty genus
      n.rows = (entries || []).filter(function (x) { return slug === token || speciesSlugFor(x.name) === token; });
      renderNamePanel();
      nameOutlined();
    });
  }
  // A square's species (TASK-017): the preview bar's second button opens the square in the
  // inspector — the same shell a 種／属 panel takes, never selectArea(), and no hash: the
  // two-tap flow and the deep links keep the URL to themselves. The square itself is drawn
  // on the map in the locate-cell style (both renderers read the panel's cell). Its rows
  // are summary rows, so the summary loads here (ensureNameIndex), never on the first tap.
  function openSquarePanel(key) {
    var c = parseCellKey(key);
    if (!c) return;
    // The summary may still be loading: a later square, area or name the visitor chooses
    // meanwhile supersedes this open, which must not land on top of it (PR #79 review)
    var token = areaRequests.start(key);
    // The summary is what the rows are built from; the names only add the 和名. The
    // summary loads on its own, so a failed names bundle still leaves a list (PR #79 review)
    Promise.all([ensureSummary(), ensureNameIndex()]).then(function () {
      if (!areaRequests.isCurrent(token)) return;
      var idxs = squaresReady() ? (squares.bySquare[key] || []) : [];
      var rows = names.status === 'ready' ? squareSpeciesRows(idxs.map(function (i) { return names.rows[i]; }).filter(Boolean)) : [];
      if (!rows.length) return; // absent bundle or a square with nothing: never a dead panel
      var n = { id: 'square', key: key, cell: { key: key, row: c.row, col: c.col },
        label: t('squareTitle').replace('{key}', key), rows: rows };
      openNameShell(n);
      // One camera move, as a species panel fits its outline (planner check in WebKit): at
      // national zoom a single square is a few pixels, so the visitor could not see which.
      state.box = zoomBox(cellEdges(n.cell.row, n.cell.col));
      drawViews();
      filterChanged();
      announce(n.label);
      if (narrow()) reveal('fd-name-title');
    });
  }
  // The inspector panel: a species' details (the same body the inline row uses, the month
  // chip highlighting its strip), a genus' species list with the research signal under it,
  // or a family's genera (TASK-015).
  function renderNamePanel() {
    var n = state.name, body = $('fd-name-body');
    if (!n || !body) return;
    var title = $('fd-name-title'), meta = $('fd-name-meta');
    if (n.miss) { title.hidden = true; meta.textContent = ''; body.innerHTML = n.note ? '<p class="fd-empty">' + esc(n.note) + '</p>' : nameMissHtml(); return; }
    title.hidden = false;
    if (n.id === 'species') {
      var e = n.entry, nr = speciesNameRow(n); // the names row (TASK-019): the 和名 it carries, and where it came from
      var source = nr && nr[0] ? nr[4] : null; // v2 only; the tag names the row's own 和名, never the entry's
      title.innerHTML = '<i>' + esc(n.label) + '</i>' + jaHtml(source ? nr[0] : (e && e.name_ja) || null) +
        (source ? ' <span class="fd-ja">' + esc(st('src_' + source, lang)) + '</span>' : '') +
        (e ? markersHtml(speciesMarkers(e), lang) : '');
      meta.textContent = '';
      body.innerHTML = !n.settled ? '<p class="fd-empty">' + esc(t('loadingArea')) + '</p>' :
        e ? '<div class="fd-detail__wrap">' + speciesDetailsHtml(e, lang, state.month) + '</div>' :
        n.failed ? '<p class="fd-empty">' + esc(t('nameFailed')) + '</p>' : nameMissHtml();
      return;
    }
    if (n.id === 'family') {
      title.innerHTML = esc(n.label) + jaHtml(familyJa(n.label));
      meta.textContent = !n.settled ? t('loadingArea') : !n.genera ? '' :
        fmtInt(n.genera.length) + ' ' + t('genera') + ' · ' + fmtInt(n.genera.reduce(function (s, g) { return s + g.n; }, 0)) + ' ' + t('species');
      body.innerHTML = !n.settled ? '<p class="fd-empty">' + esc(t('loadingArea')) + '</p>' :
        !n.genera ? '<p class="fd-empty">' + esc(t('nameFailed')) + '</p>' : familyRowsHtml(n);
      return;
    }
    if (n.id === 'square') { // a square's species (TASK-017): no loading state — rows are in hand
      title.textContent = n.label;
      meta.textContent = t('squareMeta').replace('{n}', fmtInt(n.rows.length));
      body.innerHTML = squareRowsHtml(n.rows);
      return;
    }
    // Rows follow the chips by the same rule as the area tables; the outline follows the rows.
    n.shown = filterSpecies((n.rows || []).map(function (x) { return { x: x, k: x.kind, m: x.fruiting_months }; }), state.kind, state.month)
      .map(function (v) { return v.x; });
    title.innerHTML = esc(n.label) + jaHtml(genusJa(n.label));
    meta.textContent = !n.settled ? t('loadingArea') : n.failed ? '' : fmtInt(n.rows.length) + ' ' + t('species') +
      (n.shown.length !== n.rows.length ? ' · ' + t('matching').replace('{n}', fmtInt(n.shown.length)) : '');
    body.innerHTML = !n.settled ? '<p class="fd-empty">' + esc(t('loadingArea')) + '</p>' :
      n.failed ? '<p class="fd-empty">' + esc(t('nameFailed')) + '</p>' : genusRowsHtml(n.shown) + genusSquaresHtml(n);
  }
  function genusRowsHtml(rows) {
    var head = [t('sp'), t('rec'), t('months')];
    return '<div class="fd-scroll"><table class="fd-table"><thead><tr>' + head.map(function (h, i) { return '<th' + (i === 1 ? ' class="num"' : '') + '>' + esc(h) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + (rows.length ? rows.map(function (e) {
        var tiers = e.records_by_tier || {};
        var sub = [e.name_ja ? esc(e.name_ja) : '', esc(st('areas', lang).replace('{n}', fmtInt((e.area_ids || []).length)))].filter(Boolean).join(' · ');
        return '<tr><td class="fd-cell"><button type="button" class="fd-name-toggle" data-nm-col="' + esc(e.key || '') + '" data-nm-legacy="' + esc(e.legacy_key || '') + '" data-nm-name="' + esc(e.name) + '"><i>' + esc(e.name) + '</i></button>' +
          markersHtml(speciesMarkers(e), lang) + '<span class="fd-cell__sub">' + sub + '</span></td>' +
          '<td class="num">' + fmtInt((tiers.s || 0) + (tiers.d || 0) + (tiers.o || 0)) + '</td><td>' + monthStrip(e.fruiting_months || [], state.month, lang) + '</td></tr>';
      }).join('') : '<tr><td class="fd-empty">' + esc(t('noSpecies')) + '</td></tr>') + '</tbody></table></div>';
  }
  // A square's species (TASK-017): summary rows, so each button carries the keys the
  // species panel resolves through — and the 和名 rides names.json like every row does.
  // The count column is the species' Japan-wide record count: the file has no per-square
  // count, and the panel sorts by it.
  function squareRowsHtml(rows) {
    var head = [t('sp'), t('recJapan')];
    return '<div class="fd-scroll"><table class="fd-table"><thead><tr>' + head.map(function (h, i) { return '<th' + (i === 1 ? ' class="num"' : '') + '>' + esc(h) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.map(function (r) {
        var ja = jaOf(r[0]);
        return '<tr><td class="fd-cell"><button type="button" class="fd-name-toggle" data-nm-col="' + esc(r[1] || '') + '" data-nm-legacy="' + esc(r[2] || '') + '" data-nm-name="' + esc(r[0]) + '"><i>' + esc(r[0]) + '</i></button>' +
          (ja ? '<span lang="ja" class="fd-ja">' + esc(ja) + '</span>' : '') + '</td>' +
          '<td class="num">' + fmtInt(r[4]) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  // A family's genera (TASK-015): the same pill buttons the genus panel's squares use,
  // each carrying its species count and opening the genus panel; v2 adds each genus's 和名.
  function familyRowsHtml(n) {
    return '<h3 class="fd-area__h">' + esc(t('sgGenera')) + '</h3><div class="fd-scroll"><div class="fd-seg">' + n.genera.map(function (g) {
      return '<button type="button" data-nm-genus="' + esc(g.genus) + '">' + esc(g.genus) + jaHtml(genusJa(g.genus), 'fd-ja') +
        ' <span class="fd-search__alt">' + fmtInt(g.n) + ' ' + esc(t('species')) + '</span></button>';
    }).join('') + '</div></div>';
  }
  // Today's genus signal, kept: the squares mesh-research.json lists for this genus. Each
  // is an area and opens through selectArea(), like any other.
  function genusSquaresHtml(n) {
    if (!researchReady()) return '';
    var row = research.res.data.genera.filter(function (g) { return foldQuery(g[0]) === n.key; })[0];
    var ids = ((row && row[1]) || []).filter(function (id) { var a = findArea(id); return a && a.kind !== 'group'; });
    return ids.length ? '<h3 class="fd-area__h">' + esc(t('genusSquares')) + '</h3><div class="fd-seg">' + ids.map(function (id) {
      return '<button type="button" data-nm-area="' + esc(id) + '">' + esc(areaName(findArea(id))) + '</button>';
    }).join('') + '</div>' : '';
  }
  // Pick a family (TASK-015): its genera fill the panel, each opening the TASK-014 genus
  // panel. Nothing outlines — a family runs the length of the country — so the camera
  // settles on the Japan view, like a miss.
  function selectFamily(family, source) {
    var n = { id: 'family', key: nameFold(family), label: family, genera: null, settled: false };
    openNameShell(n);
    filterChanged();
    announce(family);
    if (historyAction(source) && root.location.hash) pushUrl(root.location.pathname);
    ensureNameSearch().then(function () {
      if (state.name !== n) return;
      n.settled = true;
      n.genera = names.status === 'ready' && nameIndex.status === 'ready' ? familyGenera(names.rows, nameIndex.rows, family) : null;
      renderNamePanel();
      nameOutlined();
    });
  }
  function pickNameRow(btn) {
    var name = btn.getAttribute('data-nm-name'), n = state.name;
    // A square panel's rows are summary rows (TASK-017): the species is public by
    // construction, so it opens from the row at once and a failed detail load is
    // reported inside its panel, never a silent no-op (PR #79 review)
    var r = n && n.id === 'square' ? (n.rows || []).filter(function (x) { return x[0] === name; })[0] : null;
    if (r) return showSpecies({ row: r }, 'search');
    // The open panel already holds the row's entry: use it, with no request that could fail
    // or land after the visitor moved on (PR #75 review)
    var e = n && (n.rows || []).filter(function (x) { return x.name === name; })[0];
    if (e) return showSpecies({ entry: e }, 'search');
    speciesEntry(btn.getAttribute('data-nm-col') || null, btn.getAttribute('data-nm-legacy') || null, name)
      .then(function (entry) { if (entry && state.name === n) showSpecies({ entry: entry }, 'search'); });
  }
  // The name of a #species-<key> the page already holds: a row of the open area, or a lead.
  function speciesInLoaded(key) {
    var det = state.sel && state.sel.detail;
    var rows = det ? (det.species || []).concat(det.possible || []) : [];
    for (var j = 0; j < rows.length; j++) if (String(rows[j].c || '') === key || String(rows[j].lk || '') === key) return { name: rows[j].n };
    var leads = (state.d && state.d.leads) || [];
    for (var i = 0; i < leads.length; i++) if (String(leads[i][5] || '') === key || String(leads[i][6] || '') === key) return { name: leads[i][0] };
    return null;
  }
  /* ---- #species-<key> deep links open the same panel. A row of the open area or a lead
     resolves from data the page already holds; every other published species resolves
     through the summary (by key) and its genus file, so all of them survive a reload.
     Anything else is the generic miss: no key printed, nothing confirmed or denied. */
  function trySpeciesHash() {
    var key = parseSpeciesHash(root.location.hash);
    if (!key || key === speciesTriedKey) return;
    speciesTriedKey = key;
    openSpeciesByKey(key);
  }
  function openSpeciesByKey(key) {
    function settle(x) { // a summary row, a genus-file entry, {miss: text}, or nothing
      if (parseSpeciesHash(root.location.hash) !== key) { // the visitor moved on: never
        speciesTriedKey = null;                            // replace what they chose, and let Back try again
        return;
      }
      if (Array.isArray(x)) showSpecies({ row: x }, 'popstate');
      else if (x && x.miss) showNameMiss(x.miss);
      else if (x) showSpecies({ entry: x }, 'popstate');
      else showNameMiss();
      $('fd-name').scrollIntoView({ block: 'center' });
    }
    var loc = speciesInLoaded(key);
    if (loc) return speciesEntry(key, key, loc.name).then(function (x) {
      // The loaded row is public: no entry is a load failure, so fall back to the summary
      // (PR #75 review); still nothing is the failure line, never an absence
      return x || ensureSummary().then(function () { return names.status === 'ready' ? speciesByKey(names.rows, key) : null; });
    }).then(function (x) { return x || { miss: t('nameFailed') }; }).then(settle);
    return ensureSummary().then(function () {
      // A summary that never arrived has looked nothing up: say so, never "no page".
      if (names.status !== 'ready') return settle({ miss: t('namesUnavailable') });
      settle(speciesByKey(names.rows, key));
    });
  }

  // One polite live region (#fd-live) announces settled changes — previews, opens, errors —
  // never pointer movement.
  function announce(msg) { if (msg) { var el = $('fd-live'); if (el) el.textContent = msg; } }
  // Area load/error status lives in the visible map/picker region (#fd-area-msg), not in the
  // detail section it describes.
  function areaMsg(msg) {
    var el = $('fd-area-msg');
    if (el) { el.hidden = !msg; el.textContent = msg || ''; }
  }
  function showRetry(on) { var b = $('fd-area-retry'); if (b) b.hidden = !on; }
  // The name-outline legend entries sit inside whichever legend is showing, and only while
  // a panel outlines something; the dashed entry only for a species with such areas, the
  // squares entry only while the panel's own squares are drawn (TASK-017) — its wording
  // follows the panel, a genus showing its species' squares.
  function nameLegend() {
    var el = $('fd-legend-name');
    if (!el) return;
    var est = $('fd-legend-estimate'), host = (state.rview && est) ? est : $('fd-legend-all');
    if (el.parentNode !== host) host.appendChild(el);
    el.classList.toggle('is-on', !!state.nout);
    var d = state.nout && state.nout.dashed;
    el.querySelector('.fd-legend__dash').hidden = !(d && d.islands.length + d.keys.length);
    var sq = el.querySelector('.fd-legend__sq');
    var on = !!(state.nout && state.nout.sq && state.nout.sq.length);
    if (sq) {
      sq.hidden = !on;
      if (on) sq.querySelector('.fd-legend__sq-t').textContent = t(state.name && state.name.id === 'genus' ? 'sqGenus' : 'sqSpecies');
    }
  }
  // Redraw every live renderer: the SVG always, the street map only while it is open.
  // The street redraw is forced so a research-mode recolour reaches it immediately.
  function drawViews() {
    nameLegend(); // the legend follows the map mode on every redraw
    if (!street.on && map.draw) map.draw();
    if (street.on && root.FungiFieldMap && root.FungiFieldMap.isActive()) root.FungiFieldMap.redraw(true);
  }
  // One tap on a square, from any renderer: first tap previews, second opens (0C flow).
  function tapAt(lat, lon) {
    if (!state.index) return;
    var key = meshKey(lat, lon);
    var m = meshCells[key] || null;
    var aid = state.joins ? areaAt(lat, lon, state.index) : null;
    var tap = m || aid ? { cell: m ? key : null, areaId: aid } : null;
    var tr = tapTransition(tapState, tap);
    tapState = tr.next;
    if (tr.action === 'open') { clearPreview(); selectArea(aid); }
    else if (tr.action === 'preview') {
      state.locCell = null;
      renderPreview(tap, m);
      drawViews();
      announce($('fd-preview-text').textContent);
    }
    else if (tr.action === 'clear') clearPreview();
  }
  // Mesh keys whose square belongs to the selected area (same join rules as the SVG).
  function selectedKeys() {
    var selCells = state.joins && state.detailJoin && state.index && state.sel ? state.index.cells : null;
    if (!selCells || !state.sel || !state.d) return [];
    var selIds = (state.sel.detail && state.sel.detail.members) || [state.sel.row.id];
    return state.d.mesh.filter(function (m) { return selIds.indexOf(selCells[meshKey(m[0], m[1])]) >= 0; })
      .map(function (m) { return meshKey(m[0], m[1]); });
  }
  function findArea(id) {
    return (state.index && state.index.areas || []).filter(function (a) { return a.id === id; })[0] || null;
  }
  function areaName(a) { return a ? (lang === 'ja' ? a.name_ja : a.name_en) : null; }
  function clearPreview() {
    tapState = null;
    state.locCell = null;
    var el = $('fd-preview');
    if (el) el.hidden = true;
    drawViews();
  }
  function renderPreview(tap, m) {
    var el = $('fd-preview');
    if (!el) return;
    if (!tap) { el.hidden = true; return; }
    var name = areaName(findArea(tap.areaId));
    var txt = m ? t('square') + ' · ' + fmtInt(m[2]) + ' ' + t('records') + ' · ' + fmtInt(m[3]) + ' ' + t('species') : '';
    if (name) txt += (txt ? ' — ' : '') + name;
    var rline = researchCellLine(tap.cell); // research mode: band + share, never a computed share
    if (rline) txt += (txt ? ' — ' : '') + rline;
    $('fd-preview-text').textContent = txt;
    $('fd-preview-open').hidden = !tap.areaId;
    var sqb = $('fd-preview-species'); // this square's species (TASK-017), only with the bundle
    if (sqb) sqb.hidden = !(tap.cell && squaresReady() && (squares.bySquare[tap.cell] || []).length);
    el.hidden = false;
    if (tap.cell) ensureSquares(); // a square first tapped: the bundle loads, the button catches up
  }

  function barRows(rows, total, fmt) {
    var max = rows.reduce(function (m, r) { return Math.max(m, r[1]); }, 0) || 1;
    return rows.map(function (r) {
      return '<div class="fd-bar"><span class="fd-bar__label">' + esc(fmt ? fmt(r[0]) : r[0]) + '</span>' +
        '<span class="fd-bar__track"><span class="fd-bar__fill" style="width:' + ((100 * r[1]) / max).toFixed(1) + '%"></span></span>' +
        '<span class="fd-bar__value">' + fmtInt(r[1]) + (total ? ' <small>' + pct(r[1], total) + '</small>' : '') + '</span></div>';
    }).join('');
  }

  function renderKpis(d) {
    var tot = d.totals;
    $('fd-total').textContent = fmtInt(tot.records) + (lang === 'ja' ? '件' : ' ');
    var k = [
      [fmtInt(tot.records), lang === 'ja' ? '国内の菌類記録' : 'fungus records from Japan'],
      [fmtInt(tot.species), lang === 'ja' ? '記録された種' : 'species recorded'],
      [pct(tot.to_species, tot.records), lang === 'ja' ? '種まで同定済み' : 'identified to species'],
      [pct(tot.georeferenced, tot.records), lang === 'ja' ? '座標付き' : 'have map coordinates'],
      [fmtInt(d.lead_totals.with_mo), lang === 'ja' ? 'Mushroom Observerの調査候補' : 'Mushroom Observer leads']
    ];
    // National figures live under the all-time inspector heading.
    $('fd-kpis').innerHTML = k.map(function (x, i) {
      // The leads tile links to the national leads card (same look, TASK-007).
      var last = i === k.length - 1;
      var tag = last ? 'a class="fd-kpi" href="#fd-leads"' : 'div class="fd-kpi"';
      var close = last ? 'a' : 'div';
      return '<' + tag + '><div class="fd-kpi__value">' + esc(x[0]) + '</div><div class="fd-kpi__label">' + esc(x[1]) + '</div></' + close + '>';
    }).join('');
  }

  /* ---------------------------------------------------------------- map */
  var map = { draw: null };
  var mapGeom = null; // shared so listeners wired once keep working across re-renders (Codex P2 on #46)
  // Unpublished squares (TASK-013): hatched outlines in the muted token, never a fill colour.
  // The pattern is re-created by every draw because svg.innerHTML replaces the whole tree.
  var HATCH = '<defs><pattern id="fd-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
    '<line class="fd-map__hatch" x1="0" y1="0" x2="0" y2="4"/></pattern></defs>';
  function setupMap(d) {
    var fig = $('fd-map'), svg = fig.querySelector('svg'), tip = fig.querySelector('.fd-map__tip');
    meshCells = {};
    d.mesh.forEach(function (m) { meshCells[meshKey(m[0], m[1])] = m; });
    function draw() {
      var box = state.box;
      var W = Math.max(280, fig.clientWidth), H = Math.max(280, fig.clientHeight);
      var size = mapSize(W, box);
      if (size.height > H) size = { width: Math.round(W * H / size.height), height: H };
      var ox = (W - size.width) / 2, oy = (H - size.height) / 2;
      mapGeom = { box: box, size: size, ox: ox, oy: oy };
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      var zoomed = box !== JAPAN_BOX;
      var paths = ['', '', '', '', ''], nx = '', sel = '', selKeys = [];
      var rv = state.rview; // estimate view: cells colour by slice band, the rest hatch
      var unpub = {}; // base squares with no cell in the active slice (withheld: all of them)
      if (rv) unpublishedCells(d.mesh, rv).forEach(function (k) { unpub[k] = true; });
      // Cell→area joins are skipped while snapshots disagree; each layer still draws alone.
      var selCells = state.joins && state.detailJoin && state.index && state.sel ? state.index.cells : null;
      var selIds = state.sel ? ((state.sel.detail && state.sel.detail.members) || [state.sel.row.id]) : [];
      d.mesh.forEach(function (m) {
        if (m[0] < box.latMin - 0.1 || m[0] > box.latMax + 0.1 || m[1] < box.lonMin - 0.1 || m[1] > box.lonMax + 0.1) return;
        var a = project(m[0] + MESH_DLAT / 2, m[1] - MESH_DLON / 2, size.width, size.height, box);
        var b = project(m[0] - MESH_DLAT / 2, m[1] + MESH_DLON / 2, size.width, size.height, box);
        var w = zoomed ? Math.max(1, b.x - a.x - 1) : Math.max(2.2, b.x - a.x);
        var h = zoomed ? Math.max(1, b.y - a.y - 1) : Math.max(2.2, b.y - a.y);
        var r = 'M' + (a.x + ox).toFixed(1) + ' ' + (a.y + oy).toFixed(1) + 'h' + w.toFixed(1) + 'v' + h.toFixed(1) + 'h' + (-w).toFixed(1) + 'z';
        var k = meshKey(m[0], m[1]);
        if (rv) {
          if (!rv.cells || unpub[k]) nx += r; else paths[rv.cells[k][0]] += r;
        } else paths[bucket(m[2])] += r;
        if (selCells && selIds.indexOf(selCells[k]) >= 0) selKeys.push(k);
      });
      // Selection as one dissolved region outline per boundary loop — interior
      // cell edges cancel, so an area reads as a region, not a grid of squares.
      // Dissolved cells → one SVG path (shared by the area selection and the name outline).
      var ringPath = function (keys) {
        var dd = '';
        boundaryRings(keys, cellEdges).forEach(function (ring) {
          ring.forEach(function (pt, i) {
            var p = project(pt[0], pt[1], size.width, size.height, box); // [lat, lon]
            dd += (i ? 'L' : 'M') + (p.x + ox).toFixed(1) + ' ' + (p.y + oy).toFixed(1);
          });
          dd += 'Z';
        });
        return dd;
      };
      if (selKeys.length) sel = ringPath(selKeys);
      // A 種／属 panel's outline (TASK-014): islands by their index bbox, tiles as dissolved
      // cells, in the selection's two-tone stroke; could-be-found areas dash. The recorded
      // (solid) areas also carry a flat translucent fill under the strokes (TASK-016), and the
      // svg takes is-named so CSS fades the record squares — the named areas are the signal.
      // Only tile cells are filled (PR #77 review): an island's bbox is open sea for the most
      // part (Ogasawara's is 3.8 degrees of Pacific), so islands keep their outline alone.
      var nameOut = '';
      if (state.nout) ['solid', 'dashed'].forEach(function (part, i) {
        var o = state.nout[part], mod = i ? ' is-dash' : '', boxes = '';
        var dd = ringPath(o.keys);
        o.islands.forEach(function (ar) {
          var bb = ar.bbox, p1 = project(bb[1], bb[2], size.width, size.height, box), q1 = project(bb[0], bb[3], size.width, size.height, box);
          ['fd-map__sel-halo', 'fd-map__sel'].forEach(function (cls) {
            boxes += '<rect class="' + cls + mod + '" x="' + (p1.x + ox).toFixed(1) + '" y="' + (p1.y + oy).toFixed(1) +
              '" width="' + (q1.x - p1.x).toFixed(1) + '" height="' + (q1.y - p1.y).toFixed(1) + '"></rect>';
          });
        });
        nameOut += (i ? '' : (dd ? '<path class="fd-map__sel-fill" d="' + dd + '"/>' : '')) +
          (dd ? '<path class="fd-map__sel-halo' + mod + '" d="' + dd + '"/><path class="fd-map__sel' + mod + '" d="' + dd + '"/>' : '') + boxes;
      });
      // Reference geography under the cells: Natural Earth coast (0E) + curated labels.
      // With a coast present the always-on dashed island boxes go away — selected
      // islands keep their outline as the selection affordance (plan §5 row 0E).
      var coast = '', labels = '';
      if (geo.ref) {
        geo.ref.land.forEach(function (rings) {
          rings.forEach(function (ring) {
            // cull whole rings outside the view by geographic bbox, not per projected point
            var lo = Infinity, hi = -Infinity, we = Infinity, ea = -Infinity;
            for (var i = 0; i < ring.length; i++) {
              if (ring[i][1] < lo) lo = ring[i][1];
              if (ring[i][1] > hi) hi = ring[i][1];
              if (ring[i][0] < we) we = ring[i][0];
              if (ring[i][0] > ea) ea = ring[i][0];
            }
            if (hi < box.latMin || lo > box.latMax || ea < box.lonMin || we > box.lonMax) return;
            var dd = '';
            for (i = 0; i < ring.length; i++) {
              var cp = project(ring[i][1], ring[i][0], size.width, size.height, box); // [lon, lat]
              dd += (i ? 'L' : 'M') + (cp.x + ox).toFixed(1) + ' ' + (cp.y + oy).toFixed(1);
            }
            coast += dd + 'Z';
          });
        });
        var placed = [];
        geo.ref.places.forEach(function (pl) {
          if (pl.at[1] < box.latMin || pl.at[1] > box.latMax || pl.at[0] < box.lonMin || pl.at[0] > box.lonMax) return;
          var lp = project(pl.at[1], pl.at[0], size.width, size.height, box);
          if (placed.some(function (p) { return Math.abs(p.x - lp.x) < 85 && Math.abs(p.y - lp.y) < 22; })) return;
          placed.push(lp);
          labels += '<text class="fd-map__lbl" x="' + (lp.x + ox).toFixed(1) + '" y="' + (lp.y + oy).toFixed(1) + '">' +
            esc(lang === 'ja' ? pl.ja : pl.en) + '</text>';
        });
      }
      var outlines = '';
      if (state.index) {
        state.index.areas.forEach(function (ar) {
          if (ar.kind !== 'island') return;
          var on = selIds.indexOf(ar.id) >= 0;
          if (geo.ref && !on) return; // the coast replaces the idle dashed boxes
          var bb = ar.bbox;
          var p = project(bb[1], bb[2], size.width, size.height, box), q = project(bb[0], bb[3], size.width, size.height, box);
          if (q.x < 0 || p.x > size.width || q.y < 0 || p.y > size.height) return;
          outlines += '<rect class="fd-map__isle' + (on ? ' is-on' : '') + '" x="' + (p.x + ox).toFixed(1) + '" y="' + (p.y + oy).toFixed(1) +
            '" width="' + Math.max(3, q.x - p.x).toFixed(1) + '" height="' + Math.max(3, q.y - p.y).toFixed(1) + '"></rect>';
        });
      }
      // The located cell is an exact JIS rectangle rebuilt from its key (never the raw fix);
      // the square panel's own square (TASK-017) takes the same locate-cell style.
      var locRect = function (cell) {
        var le = cellEdges(cell.row, cell.col);
        var lp = project(le[1], le[2], size.width, size.height, box), lq = project(le[0], le[3], size.width, size.height, box);
        return '<rect class="fd-map__loc" x="' + (lp.x + ox).toFixed(1) + '" y="' + (lp.y + oy).toFixed(1) +
          '" width="' + (lq.x - lp.x).toFixed(1) + '" height="' + (lq.y - lp.y).toFixed(1) + '"></rect>';
      };
      var loc = '';
      if (state.locCell) loc += locRect(state.locCell);
      else if (tapState && tapState.cell) loc += locRect(parseCellKey(tapState.cell));
      var sqc = state.name && state.name.id === 'square' ? state.name.cell : null;
      if (sqc) loc += locRect(sqc);
      // A 種／属 panel's own squares (TASK-017): the cells its species were recorded in —
      // cell rects, one path, above the record squares and under the outline strokes (the
      // same set the street map fills).
      var sqOut = '';
      if (state.nout && state.nout.sq.length) {
        var sd = '';
        state.nout.sq.forEach(function (k) {
          var c = parseCellKey(k);
          if (!c) return;
          var e = cellEdges(c.row, c.col);
          var p = project(e[1], e[2], size.width, size.height, box), q = project(e[0], e[3], size.width, size.height, box);
          sd += 'M' + (p.x + ox).toFixed(1) + ' ' + (p.y + oy).toFixed(1) + 'h' + (q.x - p.x).toFixed(1) + 'v' + (q.y - p.y).toFixed(1) + 'h' + (-(q.x - p.x)).toFixed(1) + 'z';
        });
        if (sd) sqOut = '<path class="fd-map__sq-fill" d="' + sd + '"/>';
      }
      // While a panel outlines, the record squares and hatch fade (CSS under .fd-map >
      // svg.is-named) so the filled areas are the signal (TASK-016).
      svg.classList.toggle('is-named', !!state.nout);
      var band = rv ? 'fd-map__e' : 'fd-map__b'; // estimate bands take the estimate ramp, never the all-time colours
      svg.innerHTML = HATCH + (coast ? '<path class="fd-map__coast" d="' + coast + '"/>' : '') + outlines +
        paths.map(function (p, i) { return '<path class="' + band + i + '" d="' + p + '"/>'; }).join('') +
        (nx ? '<path class="fd-map__nx" d="' + nx + '"/>' : '') +
        (sel ? '<path class="fd-map__sel-halo" d="' + sel + '"/><path class="fd-map__sel" d="' + sel + '"/>' : '') +
        sqOut + nameOut +
        loc + labels;
    }
    function pointer(e) {
      var r = svg.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      var ll = unproject(x - mapGeom.ox, y - mapGeom.oy, mapGeom.size.width, mapGeom.size.height, mapGeom.box);
      return { x: x, y: y, lat: ll.lat, lon: ll.lon, w: r.width };
    }
    svg.addEventListener('mousemove', function (e) {
      if (!mapGeom) return;
      var p = pointer(e);
      var m = meshCells[meshKey(p.lat, p.lon)];
      var aid = state.joins && state.index ? areaAt(p.lat, p.lon, state.index) : null;
      var area = aid && findArea(aid);
      if (!m && !area) { tip.hidden = true; svg.style.cursor = 'default'; return; }
      svg.style.cursor = area ? 'pointer' : 'default';
      var txt = m ? t('square') + ' · ' + fmtInt(m[2]) + ' ' + t('records') + ' · ' + fmtInt(m[3]) + ' ' + t('species') : '';
      if (area) txt += (txt ? ' — ' : '') + areaName(area) + ' (' + t('previewHint') + ')';
      var hline = m ? researchCellLine(meshKey(p.lat, p.lon)) : null;
      if (hline) txt += (txt ? ' — ' : '') + hline;
      tip.hidden = false;
      tip.textContent = txt;
      tip.style.left = '0px'; // reset so the measured width is the wrapped width
      tip.style.left = Math.max(0, Math.min(p.x + 12, p.w - tip.offsetWidth - 6)) + 'px';
      tip.style.top = Math.max(0, p.y - tip.offsetHeight - 8) + 'px';
    });
    svg.addEventListener('mouseleave', function () { tip.hidden = true; });
    // Tap flow for every pointer kind: first tap previews the square, second tap (or the
    // preview's Open area button, or the picker) opens it. Touch goes through pointer
    // events so a scroll that cancels the pointer can never select.
    var guard = tapGuard();
    var touchAt = 0; // a touch tap also fires a synthetic click; only one of the two may act
    function handleTap(e) {
      if (!mapGeom || !state.index) return;
      var p = pointer(e);
      tapAt(p.lat, p.lon); // shared with the street renderer: preview/open flow
    }
    // Wire listeners once: a snapshot-mismatch refetch re-renders and calls setupMap again,
    // and duplicate handlers turned one tap into preview+open (Codex P2 on #46).
    if (!setupMap.wired) {
      setupMap.wired = true;
      if (root.PointerEvent) {
        svg.addEventListener('pointerdown', function (e) {
          if (e.pointerType !== 'mouse') guard.down({ x: e.clientX, y: e.clientY });
        });
        svg.addEventListener('pointermove', function (e) { guard.move({ x: e.clientX, y: e.clientY }); });
        svg.addEventListener('pointercancel', function () { guard.cancel(); });
        svg.addEventListener('pointerup', function (e) {
          if (e.pointerType === 'mouse' || !guard.up({ x: e.clientX, y: e.clientY })) return;
          touchAt = Date.now();
          handleTap(e);
        });
      }
      svg.addEventListener('click', function (e) {
        if (Date.now() - touchAt < 600) return; // the touch pointerup already handled this gesture
        handleTap(e);
      });
      if (root.ResizeObserver) {
        var ro = new root.ResizeObserver(function () { if (map.draw) map.draw(); }); // current draw, never a stale closure
        ro.observe(fig);
      }
    }
    map.draw = draw;
    draw();
    $('fd-map-cells').textContent = fmtInt(d.mesh.length);
    $('fd-masked').textContent = fmtInt(d.totals.sensitive_species);
  }

  /* ---------------------------------------------------------------- area drill-down */
  var base = '';
  var src = '';
  function areaUrl(id) { return base + 'areas/' + encodeURIComponent(id) + '.json'; }

  // The month and kind chips always reflect one shared state.
  function syncFilters() {
    $('fd-month-select').value = String(state.month);
    $('fd-kind-select').value = state.kind;
    doc.querySelectorAll('[data-fd-month]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-fd-month') === state.month)); });
    doc.querySelectorAll('[data-fd-kind]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-fd-kind') === state.kind)); });
  }
  // Any month/kind change: the map, the area tables, the Overview, a 種／属 panel and its
  // outline, the species-on-map list and the 表示中 line all follow, and the live region
  // says the new line once.
  function filterChanged() {
    state.spLimit = state.possLimit = AREA_ROWS;
    state.mapspLimit = MAPSP_ROWS;
    syncFilters();
    // Lazy: mesh-research.json is fetched the first time a filter needs it (a failed fetch
    // retries here). Only a user change may start a fetch, so a failure cannot loop.
    if (mapMode(state.month, state.kind) === 'estimate' && !research.fetched && !research.loading) loadResearch(false);
    renderNamePanel();
    applyNameOutline(); // the panel's rows and their outline follow the chips (TASK-014)
    applyResearch(true); // quiet: the single announcement for this change is assembled below
    renderArea();
    renderMapSpecies(); // the disclosure's N follows the chips like the map's tables
    var line = renderActiveFilters();
    announce(research.lastNote && !research.loading ? line + ' — ' + research.lastNote : line);
  }
  // The 表示中 line: the label, then one chip per active filter plus the measure the map
  // shows — all in one wrapping row, so the label packs with the chips on narrow screens.
  // Removable chips are buttons (a ✕ inside a 44 px target); the 種／属 chip (TASK-014) comes
  // in as the extra and clearFilter clears it. Returns the line as text for the live region.
  function renderActiveFilters() {
    var el = $('fd-active-chips');
    if (!el) return '';
    var chips = activeFilters(state, lang, nameChip());
    var any = chips.some(function (c) { return c.removable; });
    $('fd-active').hidden = !any;
    el.innerHTML = '<span class="fd-active__label">' + esc(ft('showing', lang)) + '</span>' + chips.map(function (c) {
      if (!c.removable) return '<span class="fd-chip">' + esc(c.label) + '</span>';
      return '<button type="button" class="fd-chip" data-fd-clear="' + esc(c.id) + '" aria-label="' +
        esc(t('remove').replace('{label}', c.label)) + '">' + esc(c.label) + '<span class="fd-chip__x" aria-hidden="true">✕</span></button>';
    }).join('') + (any ? '<button type="button" class="fd-btn" data-fd-clear="*">' + esc(t('resetAll')) + '</button>' : '');
    return chips.map(function (c) { return c.label; }).join(' · ');
  }
  function clearFilter(id) {
    if (id === '*' || id === 'month') state.month = 0;
    if (id === '*' || id === 'kind') state.kind = 'all';
    if (id === '*' || (state.name && id === state.name.id)) closeName(true); // the 種／属 chip
    filterChanged();
  }

  // Toolbar wiring (TASK-008): the area picker is gone — its contents are the search
  // box's empty-state suggestions — so what remains is static widget wiring that no
  // longer needs the index to arrive first (the old picker never wired on index failure).
  function setupToolbar() {
    // Wrap, don't pass clearArea directly: the click Event would land in keepHash and
    // read as truthy, silently skipping the bare-path push (TASK-007 history fix).
    $('fd-area-back').addEventListener('click', function () { clearArea(); });
    // The initial markup reserves space. Both control sizes share labels and state.
    ['month', 'kind'].forEach(function (key) {
      var menu = $('fd-' + key + '-select');
      function choose(value) {
        state[key] = key === 'month' ? Number(value) : value;
        filterChanged();
      }
      $('fd-' + key).querySelectorAll('button').forEach(function (b, i) {
        var value = b.getAttribute('data-fd-' + key);
        if (i) menu.add(new Option(b.textContent, value));
        b.addEventListener('click', function () { choose(value); });
      });
      menu.addEventListener('change', function () { choose(menu.value); });
    });
    $('fd-view-map').addEventListener('click', function () { reveal('fd-map-title'); });
    var chips = $('fd-active-chips'); // the line's own ✕ and Reset all buttons
    if (chips) chips.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-fd-clear]') : null;
      if (b) clearFilter(b.getAttribute('data-fd-clear'));
    });
    syncFilters();
    renderActiveFilters();
  }

  // Selecting from the search box, a tap, a suggestion or a deep link: the validated index
  // row fits the camera immediately; detail only fills the tables and never moves the camera
  // afterwards. source feeds historyAction: user selections push, the initial deep link
  // replaces, a popstate reroute writes nothing.
  function reveal(id) {
    var heading = $(id);
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  function narrow() { return root.matchMedia('(max-width: 1023px)').matches; }

  function selectArea(id, source) {
    if (!state.index) return;
    var row = findArea(id);
    if (!row) return clearArea(true); // unknown id (bad deep link): Japan view, no history rewrite
    closeName(); // an area takes the inspector back from a 種／属 panel
    var token = areaRequests.start(id);
    state.sel = { row: row, detail: null, failed: false };
    state.spLimit = state.possLimit = AREA_ROWS;
    state.box = zoomBox(row.bbox);
    $('fd-area').hidden = false;
    var jp = $('fd-japan');
    if (jp) jp.hidden = true;
    setCrumb(row);
    showRetry(false);
    clearPreview();
    drawViews();
    renderSelection();
    var act = historyAction(source);
    if (act) pushUrl('#area-' + row.id, act + 'State');
    loadDetail(row, token, false);
    if (narrow() && (!source || source === 'suggestion')) reveal('fd-area-title');
  }

  // Breadcrumb + context line: the selected area's name and headline counts are
  // page-level context, not text buried inside the dropdown (UI review). A 種／属 panel
  // (TASK-014) passes its own label and no row: the name alone, no counts.
  function setCrumb(row, label) {
    var name = label || (row ? areaName(row) : '');
    $('fd-area-back').hidden = false;
    $('fd-crumb-sep').hidden = $('fd-crumb-area').hidden = !name; // a miss names nothing: 日本全体 alone
    $('fd-crumb-area').textContent = name;
    var ctx = $('fd-context');
    if (ctx) {
      ctx.hidden = !row;
      if (row) // the breadcrumb already names the area; this line carries only its counts
        ctx.innerHTML = '<small>' + fmtInt(row.species) + ' ' + t('species') +
          ' · ' + fmtInt(row.records) + ' ' + t('records') + '</small>';
    }
  }
  function clearCrumb() {
    $('fd-area-back').hidden = true;
    $('fd-crumb-sep').hidden = true;
    $('fd-crumb-area').hidden = true;
    var ctx = $('fd-context');
    if (ctx) ctx.hidden = true;
  }

  // Five most-recently-used details, dropped whenever the index snapshot changes.
  // Entries are reader results ({ok, snapshot, data}), so a known-mismatched file
  // stays mismatched when served warm — a bare-data cache would forget its snapshot
  // and silently re-enable joins (Codex P1 on #46).
  function cacheGet(id) {
    var hit = state.cache[id];
    if (hit) { delete state.cache[id]; state.cache[id] = hit; }
    return hit;
  }
  function cachePut(id, res) {
    delete state.cache[id];
    state.cache[id] = res;
    var keys = Object.keys(state.cache);
    if (keys.length > 5) delete state.cache[keys[0]];
  }

  function loadDetail(row, token, bypass) {
    areaMsg(t('loadingArea') + ': ' + areaName(row));
    var cached = cacheGet(row.id);
    var got = cached
      ? Promise.resolve(cached)
      : root.fetch(areaUrl(row.id), { cache: bypass ? 'reload' : 'no-cache' })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(readArea);
    got.then(function (res) {
      if (!areaRequests.isCurrent(token)) return; // superseded by a newer selection
      if (!res.ok) throw new Error('invalid area file');
      // An index/detail snapshot mismatch earns exactly one refetch with cache bypass.
      if (res.snapshot && state.snaps.index && res.snapshot !== state.snaps.index && !bypass)
        return loadDetail(row, token, true);
      cachePut(row.id, res);
      state.seenAreas[row.id] = res.data.species; // non-evicting: the species-on-map list never shrinks within a visit (TASK-018)
      state.sel.detail = res.data;
      state.sel.failed = false;
      state.detailJoin = detailJoinOf(res, state.snaps.index);
      areaMsg(null);
      showRetry(false);
      renderSelection();
      drawViews();
      if (!state.detailJoin) announce(t('snapMismatch'));
      else announce(areaName(res.data) + ' · ' + fmtInt(res.data.totals.records) + ' ' + t('records') + ' · ' + fmtInt(res.data.totals.species) + ' ' + t('species'));
    }).catch(function () {
      if (!areaRequests.isCurrent(token)) return;
      state.sel.failed = true; // keep the selected area, offer retry
      areaMsg(t('areaError'));
      showRetry(true);
      announce(t('areaError'));
      renderSelection();
    });
  }

  function clearArea(keepHash) {
    closeName(); // the Japan crumb closes a 種／属 panel too
    areaRequests.start(null);
    state.sel = null;
    state.detailJoin = true;
    state.box = JAPAN_BOX;
    $('fd-area').hidden = true;
    var jp = $('fd-japan');
    if (jp) jp.hidden = false;
    clearCrumb();
    $('fd-search-input').value = '';
    state.q = '';
    renderMapSpecies();
    showRetry(false);
    areaMsg(null);
    clearPreview();
    announce(t('returnedAll'));
    // A user clear (crumb, picker, Escape) pushes the bare path so Back returns to the
    // area; a popstate reroute keeps the entry it already landed on.
    if (!keepHash) pushUrl(root.location.pathname);
    drawViews();
  }

  // Long tables inside the inspector: first AREA_ROWS rows, then Show more steps +100;
  // once everything is visible the button flips to Show fewer (back to AREA_ROWS).
  function moreButton(id, needed, expanded, toggle) {
    var b = $(id);
    b.hidden = !needed;
    if (!needed) return;
    // textContent becomes the accessible name; drop the static aria-label from the include
    b.removeAttribute('aria-label');
    b.textContent = expanded ? t('showFewer') : t('showMore');
    b.setAttribute('aria-expanded', String(expanded));
    b.onclick = toggle;
  }

  // Species-on-map disclosure (TASK-011; data path corrected TASK-018): the areas opened
  // this visit, held in the non-evicting state.seenAreas — the five-entry detail cache
  // evicts, so reading it here made the list shrink once a 6th area loaded. No new
  // fetches; the species index/genus files stay untouched.
  function loadedAreaSpecies() {
    return disjointAreaIds(Object.keys(state.seenAreas), state.index && state.index.areas).map(function (id) { return state.seenAreas[id]; });
  }
  function renderMapSpecies() {
    var box = $('fd-mapspecies');
    if (!box) return;
    // No filter: the published national ranking (all-months, all-kinds) once the summary is
    // in; it loads on the first name search or when this disclosure is opened (PR #80
    // review), never at boot. Any filter falls back to the accumulator above.
    var unfiltered = !state.month && state.kind === 'all';
    var national = unfiltered && names.status === 'ready';
    var loaded = national ? [] : loadedAreaSpecies();
    var rows = national ? summarySpeciesRank(names.rows, state.q || '') : mapSpeciesRank(loaded, state.month, state.q || '', state.kind);
    var any = unfiltered || loaded.length > 0;
    box.hidden = !any; // a "(0)" under an empty map reads as "no species"
    // A failed summary (absent, or still mismatched after its retry) is not a load in
    // progress: say so (PR #80 review). ensureSummary() retries an absent one after its TTL.
    var failed = names.status === 'absent' || names.status === 'mismatch';
    var nEl = $('fd-mapsp-n');
    if (nEl) nEl.textContent = national || !unfiltered ? fmtInt(rows.length) : '';
    var note = $('fd-mapsp-note');
    if (note) {
      note.hidden = false;
      note.textContent = national ? t('mapspNational') : unfiltered ? (failed ? t('namesUnavailable') : t('namesLoading')) : (loaded.length ? t('mapspNote') : t('mapspEmpty'));
    }
    var list = $('fd-mapsp-list');
    if (list) {
      if (!any || (unfiltered && !national)) list.innerHTML = ''; // nothing yet: not "no matches" while the summary loads
      else if (!rows.length) list.innerHTML = '<li class="fd-empty">' + esc(t('noResults')) + '</li>';
      else {
        var view = visibleRows(rows, state.mapspLimit, false);
        list.innerHTML = view.rows.map(function (s) {
          return '<li><span class="fd-cell"><a href="' + gbifTaxonUrl(s.c, s.lk, s.n) + '" target="_blank" rel="noopener"><i>' + esc(s.n) + '</i></a>' +
            '<span class="fd-cell__sub">' + fmtInt(s.areas) + ' ' + esc(t('areasN')) + ' · ' + fmtInt(s.r) + ' ' + esc(t('records')) + '</span></span></li>';
        }).join('');
      }
    }
    moreButton('fd-mapsp-more', rows.length > state.mapspLimit || state.mapspLimit > MAPSP_ROWS, state.mapspLimit >= rows.length, function () {
      state.mapspLimit = state.mapspLimit >= rows.length ? MAPSP_ROWS : state.mapspLimit + 50; renderMapSpecies();
    });
    mapSpeciesLoad(); // an open disclosure that just became unfiltered loads too (PR #80 review)
  }
  // The national list's data loads only for a visitor who has the disclosure open on the
  // unfiltered view: on its toggle, or when a filter is reset while it stays open. Never at
  // boot, and nothing while a load is in flight or has just failed (ensureSummary retries an
  // absent summary after its TTL).
  function mapSpeciesLoad() {
    var box = $('fd-mapspecies');
    var idle = names.status === 'idle', stale = names.status === 'absent' && Date.now() - names.at > SPECIES_TTL;
    if (box && box.open && !state.month && state.kind === 'all' && (idle || stale)) {
      ensureSummary().then(renderMapSpecies); // one request per state: a load in flight, a mismatch or a fresh failure never loops
    }
  }

  // Header from the index row (or the detail once it lands); tables only with valid detail.
  function renderSelection() {
    var sel = state.sel;
    if (!sel) return;
    var src = sel.detail || sel.row;
    $('fd-area-title').textContent = lang === 'ja' ? src.name_ja : src.name_en;
    if (sel.detail) return renderArea();
    $('fd-area-meta').textContent = areaMeta(sel, t).join(' · ');
    var ph = '<tbody><tr><td class="fd-empty">' + esc(sel.failed ? t('areaError') : t('loadingArea')) + '</td></tr></tbody>';
    $('fd-area-months').innerHTML = '';
    $('fd-month-values').textContent = '';
    $('fd-area-note').hidden = true;
    $('fd-area-count').textContent = '';
    $('fd-poss-count').textContent = '';
    $('fd-area-species').innerHTML = ph;
    $('fd-area-possible').innerHTML = ph;
    // PR #60 review: the previous area's Overview must not linger under the new
    // heading while the detail loads — or forever, if that request fails
    ['fd-ov-evidence', 'fd-ov-families', 'fd-ov-top'].forEach(function (oid) {
      var oe = $(oid); if (oe) oe.innerHTML = '';
    });
    var oph = $('fd-ov-ph');
    if (oph) { oph.hidden = false; oph.textContent = sel.failed ? t('areaError') : t('loadingArea'); }
  }

  // Inspector tabs (roving tabindex; state.tab survives area changes, never enters the URL).
  function setTab(name, focus) {
    state.tab = name;
    for (var i = 0; i < TABS.length; i++) {
      var n = TABS[i], b = $('fd-tab-' + n), p = $('fd-panel-' + n);
      if (!b || !p) continue;
      var on = n === name;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      p.hidden = !on;
      if (on && focus) b.focus();
    }
  }

  function gbifNameLink(row) {
    // key-based like the table rows (PR #59); keyless rows fall through to search
    return '<a href="' + gbifTaxonUrl(row.c || undefined, row.lk || undefined, row.n) + '" target="_blank" rel="noopener"><i>' + esc(row.n) + '</i></a>';
  }
  function italicise(sel) {
    var unknown = familyLabel('', lang); // a Japanese label never goes italic
    doc.querySelectorAll(sel + ' .fd-bar__label').forEach(function (el) { if (el.textContent !== unknown) el.style.fontStyle = 'italic'; });
  }

  // Overview tab: evidence mix + top families from the area's species rows (Phase 2 will
  // move these to published per-area aggregates; the caveat stays until then), plus the
  // top 5 recorded and top 5 possible species with a See-all that switches tab.
  function renderOverview(list, poss) {
    var oph = $('fd-ov-ph');
    if (oph) oph.hidden = true;
    $('fd-ov-evidence').innerHTML = barRows(areaEvidenceMix(list), 0,
      function (k) { return SPECIES_T['ev_' + k] ? st('ev_' + k, lang) : k; });
    $('fd-ov-families').innerHTML = barRows(topFamilies(list, 6).map(function (f) { return [familyLabel(f[0], lang), f[1]]; }), 0,
      function (x) { return x; });
    italicise('#fd-ov-families');
    var top = topRecorded(list, 5);
    var tp = poss.slice().sort(function (a, b) { return b.s - a.s; }).slice(0, 5);
    var seeAll = function (tab) {
      return '<button type="button" class="fd-seeall" data-goto="' + tab + '">' + esc(t('seeAll')) + '</button>';
    };
    var li = function (row, sub) {
      return '<li><span class="fd-cell">' + gbifNameLink(row) + '<span class="fd-cell__sub">' + sub + '</span></span></li>';
    };
    $('fd-ov-top').innerHTML =
      '<div class="fd-ovhead"><h3 class="fd-area__h">' + esc(t('topRecorded')) + '</h3>' + seeAll('recorded') + '</div>' +
      '<ul class="fd-ovlist">' + top.map(function (x) {
        return li(x.row, esc(familyLabel(x.row.f, lang)) + ' · ' + fmtInt(x.count) + ' ' + esc(t('records')));
      }).join('') + '</ul>' +
      '<div class="fd-ovhead"><h3 class="fd-area__h">' + esc(t('topPossible')) + '</h3>' + seeAll('possible') + '</div>' +
      '<ul class="fd-ovlist">' + tp.map(function (p) {
        return li(p, esc(familyLabel(p.f, lang)) + ' · ' + fmtInt(p.d) + ' ' + esc(t('km')) + ' · ' + esc(lang === 'ja' ? p.wj : p.w));
      }).join('') + '</ul>';
  }

  function renderArea() {
    var a = state.sel && state.sel.detail;
    if (!a) return;
    closeSpeciesDetail(); // rebuilt tables: the open row and its toggle state go with them
    var note = samplingNote(a.dominant_source);
    $('fd-area-note').hidden = !note;
    if (note) $('fd-area-note').textContent = t('sampling').replace('{share}', note.share).replace('{title}', note.title);
    syncFilters();
    // The area months bar is not split by kind in the data: under a kind chip it is still
    // every fungus's year, so it says so (TASK-013).
    $('fd-month-values').innerHTML = a.months.map(function (v, i) {
      return '<div><dt>' + esc(monthName(i + 1, lang)) + '</dt><dd>' + fmtInt(v) + '</dd></div>';
    }).join('');
    var mmax = Math.max.apply(null, a.months);
    $('fd-area-months').innerHTML = (state.kind !== 'all' ? '<span class="fd-months__scope">' + esc(ft('allFungi', lang)) + '</span>' : '') + a.months.map(function (v, i) {
      return '<div class="fd-mbar' + (state.month === i + 1 ? ' is-on' : '') + '" title="' + fmtInt(v) + ' ' + esc(t('records')) + '"><span style="height:' +
        monthBarHeight(v, mmax) + '%"></span><small>' + esc(monthName(i + 1, lang)) + '</small></div>';
    }).join('');

    var names = a.member_names || {};
    var list = filterSpecies(a.species, state.kind, state.month);
    var poss = filterSpecies(a.possible || [], state.kind, state.month);
    renderOverview(list, poss);
    // Under a filter the header totals stay unfiltered (TASK-013) and also say how many
    // species match, from the same filtered rows the Recorded tab lists.
    var matches = mapMode(state.month, state.kind) === 'estimate' ? list.length : null;
    $('fd-area-meta').textContent = areaMeta(state.sel, t, matches).join(' · ');

    // Recorded: two-line rows — name over a muted `family · evidence` (· member islands
    // for groups). The Where column waits for a governed habitat field: hidden while the
    // publish (index-level has_habitat) or the area itself says none ships.
    var spView = visibleRows(list, state.spLimit, false);
    $('fd-area-count').textContent = spView.hidden ? fmtInt(spView.rows.length) + ' ' + t('of') + ' ' + fmtInt(list.length) : fmtInt(list.length);
    moreButton('fd-area-more', list.length > state.spLimit || state.spLimit > AREA_ROWS, state.spLimit >= list.length, function () {
      state.spLimit = state.spLimit >= list.length ? AREA_ROWS : state.spLimit + 100; renderArea();
    });
    var showWhere = a.kind !== 'group' && (a.has_habitat !== false && !(state.index && state.index.has_habitat === false));
    var head = [t('sp'), t('rec'), t('months')];
    if (showWhere) head.push(t('where'));
    $('fd-area-species').innerHTML = list.length ? '<thead><tr>' + head.map(function (h, i) { return '<th' + (i === 1 ? ' class="num"' : '') + '>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      spView.rows.map(function (s) {
        var sub = [esc(familyLabel(s.f, lang))];
        var ev = Object.keys(s.e || {}).map(function (k) { return SPECIES_T['ev_' + k] ? st('ev_' + k, lang) : k; }).join(', ');
        if (ev) sub.push(esc(ev));
        if (a.kind === 'group')
          sub.push(esc((s.i || []).map(function (id) { return names[id] ? names[id][lang === 'ja' ? 1 : 0] : id; }).join(', ')));
        return '<tr><td class="fd-cell">' + speciesNameCell(s.c, s.lk, s.n, species.dead, lang, jaOf(s.n)) + '<span class="fd-cell__sub">' + sub.join(' · ') + '</span></td>' +
          '<td class="num">' + fmtInt(s.r) + '</td><td>' + monthStrip(s.m, state.month, lang) + '</td>' +
          (showWhere ? '<td class="fd-where">' + esc(whereText(s, lang)) + '</td>' : '') + '</tr>';
      }).join('') + '</tbody>' : '<tbody><tr><td class="fd-empty">' + esc(t('noSpecies')) + '</td></tr></tbody>';

    // Could be found: name over `family · distance · nearest record`, then likelihood + months.
    var pView = visibleRows(poss, state.possLimit, false);
    $('fd-poss-count').textContent = pView.hidden ? fmtInt(pView.rows.length) + ' ' + t('of') + ' ' + fmtInt(poss.length) : fmtInt(poss.length);
    moreButton('fd-poss-more', poss.length > state.possLimit || state.possLimit > AREA_ROWS, state.possLimit >= poss.length, function () {
      state.possLimit = state.possLimit >= poss.length ? AREA_ROWS : state.possLimit + 100; renderArea();
    });
    var phead = [t('sp'), t('likelihood'), t('months')];
    $('fd-area-possible').innerHTML = poss.length ? '<thead><tr>' + phead.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      pView.rows.map(function (p) {
        return '<tr><td class="fd-cell">' + speciesNameCell(p.c, p.lk, p.n, species.dead, lang, jaOf(p.n)) + '<span class="fd-cell__sub">' + esc(familyLabel(p.f, lang)) + ' · ' + fmtInt(p.d) + ' ' + t('km') + ' · ' +
          esc(lang === 'ja' ? p.wj : p.w) + '</span></td>' +
          '<td><span class="fd-like" title="' + p.s + '/100"><span style="width:' + p.s + '%"></span></span></td>' +
          '<td>' + monthStrip(p.m, state.month, lang) + '</td></tr>';
      }).join('') + '</tbody>' : '<tbody><tr><td class="fd-empty">' + esc(t('noPossible')) + '</td></tr></tbody>';
    renderMapSpecies(); // a newly loaded area joins the disclosure's accumulator
    trySpeciesHash(); // a deep-linked species may just have become reachable
  }

  // All Japan overview: island-group suggestions (fastest route into Okinawa & co),
  // top unidentified genera, the phylum split, top families and a leads teaser.
  // Renders whatever is loaded: groups need the index, the rest the dashboard file.
  function renderJapan() {
    var d = state.d, ix = state.index;
    var g = $('fd-japan-groups');
    if (g && ix) {
      var groups = ix.areas.filter(function (a) { return a.kind === 'group'; })
        .sort(function (a, b) { return a.bbox[0] - b.bbox[0]; }); // same order as the search suggestions
      g.innerHTML = groups.map(function (a) {
        return '<button type="button">' + esc(lang === 'ja' ? a.name_ja : a.name_en) + '</button>';
      }).join('');
      Array.prototype.forEach.call(g.querySelectorAll('button'), function (b, i) {
        b.addEventListener('click', function () { selectArea(groups[i].id, 'suggestion'); });
      });
    }
    if (!d) return;
    $('fd-japan-unresolved').innerHTML = barRows(d.unresolved_genera.slice(0, 8).map(function (x) { return [x[0], x[2]]; }), 0,
      function (x) { return x; });
    italicise('#fd-japan-unresolved');
    $('fd-japan-phyla').innerHTML = barRows(d.phyla, d.totals.records, function (k) { return label(k, lang); });
    $('fd-japan-families').innerHTML = barRows(d.families.slice(0, 8).map(function (f) { return [familyLabel(f[0], lang), f[1]]; }), 0,
      function (x) { return x; });
    italicise('#fd-japan-families');
    var lead = $('fd-japan-leads');
    if (lead) lead.innerHTML = t('japanLeads').replace('{n}', fmtInt(leadsTotal(d.lead_totals)));
  }

  function renderLeads(d) {
    var rows = leadRows(d.leads, lang);
    $('fd-lead-shown').textContent = fmtInt(d.leads.length);
    $('fd-leads-mobile').innerHTML = rows.mobile;
    $('fd-leads-table').innerHTML = rows.table;
    $('fd-lead-total').textContent = fmtInt(leadsTotal(d.lead_totals));
    $('fd-lead-mo').textContent = fmtInt(d.lead_totals.with_mo);
    $('fd-lead-unres').textContent = fmtInt(d.lead_totals.with_unresolved_jp_genus);
  }

  function renderSources(d) {
    $('fd-sources').innerHTML = d.sources.map(function (s) {
      return '<li><a href="https://doi.org/' + esc(s.doi) + '" target="_blank" rel="noopener">doi.org/' + esc(s.doi) + '</a> · ' +
        fmtInt(s.records) + ' ' + t('records') + ' · ' + t('downloaded') + ' ' + esc(String(s.created || '').slice(0, 10)) + '</li>';
    }).join('');
    $('fd-generated').textContent = methodSnapshot(d);
    var miss = $('fd-missing');
    if (miss) miss.textContent = missingCoordsPct(d);
  }

  function render(d) {
    state.d = d;
    renderKpis(d);
    renderJapan();
    setupMap(d);
    renderMapSpecies(); // the national disclosure is offered from the first paint (PR #80 review); its data loads when opened
    $('fd-evidence').innerHTML = barRows(d.evidence.slice(0, 5), d.totals.records, function (k) { return label(k, lang); });
    $('fd-depth').innerHTML = barRows(d.id_depth, d.totals.records, function (k) { return label(k, lang); });
    $('fd-decades').innerHTML = barRows(d.decades.filter(function (r) { return r[0] >= 1950; }).reverse(), 0,
      function (y) { return lang === 'ja' ? y + '年代' : y + 's'; });
    $('fd-unresolved').innerHTML = barRows(d.unresolved_genera.slice(0, 10).map(function (g) { return [g[0], g[2]]; }), 0,
      function (g) { return g; });
    $('fd-unresolved').querySelectorAll('.fd-bar__label').forEach(function (el) { el.style.fontStyle = 'italic'; });
    renderLeads(d);
    renderSources(d);
    var lb = $('fd-locate');
    if (lb) lb.disabled = false; // locating needs only the rendered map
    startInteractiveMap();
    doc.querySelector('.fd').classList.add('is-ready');
  }

  /* ---- locate wiring (device-side only; the runLocate core above the exports is scanned) */
  function wireLocate() {
    var btn = $('fd-locate');
    if (!btn) return;
    btn.addEventListener('click', function () {
      runLocate(root.navigator && root.navigator.geolocation, {
        highlight: function (cell) {
          state.locCell = cell;
          var row = state.d ? state.d.mesh.filter(function (m) { return meshKey(m[0], m[1]) === cell.key; })[0] : null;
          var areaId = state.joins && state.index && state.index.cells ? (state.index.cells[cell.key] || null) : null;
          tapState = { cell: cell.key, areaId: areaId }; // the preview carries the separate Open area action
          renderPreview(tapState, row);
          drawViews();
        },
        status: function (kind) {
          var msg = t('loc_' + (kind === 'invalid' ? 'unavailable' : kind)) +
            (kind === 'located' ? ' ' + t('locHint') : '');
          areaMsg(msg);
          announce(msg);
        }
      });
    });
  }
  /* ---- end locate */

  // The local coastline is the first interactive layer. Only use GSI at
  // national zoom if the independent reference file could not be loaded.
  function startInteractiveMap() {
    if (!state.d || geo.status === 'loading' || geo.status === 'idle') return;
    if (!street.auto) { street.auto = true; enterStreet(); }
  }
  function streetEvent(kind) {
    if (kind === 'ready') { announce(t('streetReady')); return; }
    if (kind === 'fail') {
      street.failed = true;
      street.ownsMsg = true; // this line belongs to the street map; only it may clear it
      areaMsg(t('streetFail')); announce(t('streetFail'));
      showRetry(true); // retry re-enters the street map
    }
    street.on = false;
    var sec = doc.querySelector('.fd');
    if (sec) sec.classList.remove('is-street');
    drawViews();
  }
  function streetCtx() {
    return {
      container: $('fd-map-street'),
      geography: geo.ref, lang: lang,
      shared: { unpublishedCells, meshKey, cellEdges, bucket, boundaryRings }, latestOnly: latestOnly,
      box: function () { return state.box; },
      mesh: function () { return state.d ? state.d.mesh : []; },
      tapAt: tapAt, selectedKeys: selectedKeys,
      nameOutlines: function () { return state.nout; }, // a 種／属 panel's solid, dashed and square sets (TASK-014/017)
      locCell: function () { return state.locCell || (tapState && tapState.cell ? { key: tapState.cell } : null); },
      squareCell: function () { return state.name && state.name.id === 'square' ? state.name.cell : null; }, // a square panel's own square (TASK-017)
      researchView: function () { return state.rview; }, // street cells recolour with research
      onEvent: streetEvent
    };
  }
  // The SVG remains available if Leaflet or detailed tiles fail.
  function enterStreet() {
    var tipEl = doc.querySelector('.fd-map .fd-map__tip');
    if (tipEl) tipEl.hidden = true; // the hidden SVG keeps no stale tooltip
    if (street.on || street.loading || !state.d) return;
    street.loading = true;
    announce(t('streetLoading'));
    injectAssets(doc, STREET_ASSETS).then(function () {
      street.loading = false;
      if (!root.FungiFieldMap || !root.FungiFieldMap.enter(streetCtx())) return; // enter failed: onEvent('fail') ran
      street.on = true;
      street.failed = false;
      // A street retry that gets this far clears its own fallback line — never the
      // index-failure status, which the boot-time auto-enter used to race away (TASK-008).
      if (street.ownsMsg) { street.ownsMsg = false; areaMsg(null); }
      doc.querySelector('.fd').classList.add('is-street');
    }).catch(function () {
      street.loading = false;
      streetEvent('fail');
    });
  }
  /* ---- end street */

  /* ---- estimates + place/name search (Phase 3B, one map rule TASK-013). mesh-research.json
     loads on the first non-default filter and the first genus pick (TASK-014);
     japan-outline.json is requested at boot (coast + labels). Invalid or absent research
     data degrades to a status on the 表示中 line; the overview, search that does not need
     the payload and tables all stay up. */
  function researchCellLine(key) {
    var rv = state.rview;
    if (!rv || !key) return null;
    var row = rv.cells ? rv.cells[key] : null;
    if (!row) return t('noEstimate'); // a hatched square: the same words as its legend entry
    var s = t('researchEst') + ': ' + countBandLabel(row[0]);
    s += ' · ' + t('researchShare') + ': ' + (row[1] == null ? t('researchWithheld') : shareBandLabel(row[1]));
    return s; // the share band is published as-is, never computed here
  }
  // The estimate view exists only off the default filter, and only with a payload that joins
  // the loaded snapshots. Until it lands (or if it never does) the map keeps its all-time
  // colours and legend, and the line above the map says why. Never loads: a fetch may start
  // from a user change only (filterChanged), so a failed one cannot re-trigger itself.
  function applyResearch(quiet) {
    var res = research.res;
    var usable = !!(res && res.ok && researchJoins(state.snaps.dashboard, state.snaps.index, res.snapshot));
    var estimate = mapMode(state.month, state.kind) === 'estimate';
    state.rview = estimate && usable ? researchView(res.data, state.month, state.kind) : null;
    var note = '';
    if (estimate && !usable) note = research.loading ? t('researchLoading') : t('researchUnavailable');
    else if (state.rview && state.rview.withheld) note = t('researchSlice');
    var noteEl = $('fd-research-note');
    if (noteEl) { noteEl.hidden = !note; noteEl.textContent = note; }
    if (note !== research.lastNote) { // announce settled changes only, never each redraw
      research.lastNote = note;
      if (note && !quiet && !research.loading) announce(note);
    }
    var lgA = $('fd-legend-all'), lgE = $('fd-legend-estimate');
    if (lgA) lgA.hidden = !!state.rview; // the legend describes what is drawn
    if (lgE) lgE.hidden = !state.rview;
    if (search.refresh) search.refresh(); // genus-mode availability may have changed
    drawViews();
  }
  // The payload may be used only when it validates and joins the loaded snapshots.
  function researchReady() {
    return !!(research.res && research.res.ok && researchJoins(state.snaps.dashboard, state.snaps.index, research.res.snapshot));
  }
  // Resolves when this attempt (and any bypassed refetch) has settled.
  function loadResearch(bypass) {
    research.fetched = true;
    research.loading = true;
    return research.pending = fetchJson(base + 'mesh-research.json', { cache: bypass ? 'reload' : 'no-cache' })
      .then(readResearch)
      .then(function (res) {
        research.res = res;
        // Standard 0D treatment for a snapshot mismatch: exactly one cache-bypassed
        // refetch, then research shows unavailable while everything else stays.
        if (res.ok && !researchJoins(state.snaps.dashboard, state.snaps.index, res.snapshot) && !research.bypassed) {
          research.bypassed = true;
          research.fetched = false;
          research.loading = false;
          return loadResearch(true);
        }
        research.loading = false;
        applyResearch();
      })
      .catch(function () {
        research.res = { ok: false };
        research.fetched = false; // a failed fetch retries on the next filter change
        research.loading = false;
        applyResearch();
      });
  }

  function ensureGeo() {
    if (geo.status !== 'idle') return;
    geo.status = 'loading';
    if (search.refresh) search.refresh();
    fetchJson(base + 'japan-outline.json', { cache: 'no-cache' })
      .then(readMapReference)
      .then(function (res) {
        geo.status = res.ok ? 'ready' : 'absent';
        geo.places = res.ok ? res.data.places : [];
        geo.ref = res.ok ? res.data : null;
        if (search.refresh) search.refresh();
        if (map.draw) map.draw();
      })
      .catch(function () {
        geo.status = 'absent';
        geo.places = [];
        if (search.refresh) search.refresh();
      }).then(startInteractiveMap);
  }
  function wireSearch() {
    var box = $('fd-search'), input = $('fd-search-input'), results = $('fd-search-results');
    if (!box || !input || !results) return;
    var noteEl = $('fd-search-note');
    function note(msg) {
      $('fd-protection').hidden = msg !== t('masking');
      if (noteEl) { noteEl.hidden = !msg; noteEl.textContent = msg || ''; }
    }
    var options = []; // [{el, pick}] in DOM order; focus never leaves the input (APG combobox)
    var active = -1;
    var seq = 0;      // unique ids for aria-activedescendant / aria-labelledby
    var countTimer = null;
    function clearPopup() {
      if (countTimer) { clearTimeout(countTimer); countTimer = null; }
      results.hidden = true;
      results.innerHTML = '';
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      active = -1;
      options = [];
    }
    // Never disabled (PR #75 review): without the area index and the geography the box still
    // searches scientific names, which load on the first Latin query and need neither. A
    // failed source degrades to a muted note. The masking caption shows whatever
    // mesh-research.json did (TASK-014).
    function avail() {
      var dead = !state.index && geo.status === 'absent';
      note(dead ? t('geoDead') : geo.status === 'absent' ? t('geoAbsent') :
        geo.status === 'loading' ? t('geoLoading') : t('masking'));
    }
    function open() { results.hidden = false; input.setAttribute('aria-expanded', 'true'); }
    function announceCount(n) { // debounced: one line per settled result set, never per keystroke
      if (countTimer) clearTimeout(countTimer);
      countTimer = setTimeout(function () { announce(fmtInt(n) + ' ' + t('searchCount')); }, 600);
    }
    function centreOn(p) {
      if (state.sel || state.name) clearArea();
      setCrumb(null, lang === 'ja' ? p.ja : p.en);
      state.box = zoomBox([p.at[1], p.at[1], p.at[0], p.at[0]]); // camera only, no selection
      clearPreview();
      drawViews();
      announce(t('searchCentred') + ' ' + (lang === 'ja' ? p.ja : p.en));
    }
    // A picked option navigates; it is not a filter, so the disclosure resets.
    function finish(label) {
      input.value = label;
      clearPopup();
      avail();
      state.q = '';
      renderMapSpecies();
      search.live = false;
      if (narrow()) reveal(state.name ? 'fd-name-title' : state.sel ? 'fd-area-title' : 'fd-map-title');
    }
    function groupEl(title) {
      var li = doc.createElement('li');
      li.setAttribute('role', 'group');
      var h = doc.createElement('p');
      h.className = 'fd-search__head';
      h.id = 'fdsg-' + (++seq);
      h.textContent = title;
      li.setAttribute('aria-labelledby', h.id);
      li.appendChild(h);
      return li;
    }
    function textLi(text) { var li = doc.createElement('li'); li.className = 'fd-search__more'; li.textContent = text; return li; }
    function addOption(li, html, pick) {
      var el = doc.createElement('div');
      el.className = 'fd-search__opt';
      el.setAttribute('role', 'option');
      el.id = 'fdso-' + (++seq);
      el.innerHTML = html;
      // Focus stays on the combobox: swallow mousedown so the blur-close cannot race the click.
      el.addEventListener('mousedown', function (e) { e.preventDefault(); });
      el.addEventListener('click', function (e) { e.preventDefault(); pick(); });
      li.appendChild(el);
      options.push({ el: el, pick: pick });
    }
    function setActive(i) {
      active = i;
      options.forEach(function (o, j) { o.el.setAttribute('aria-selected', String(j === i)); });
      input.setAttribute('aria-activedescendant', options[i].el.id);
      options[i].el.scrollIntoView({ block: 'nearest' });
    }
    var HEADS = { groups: 'sgGroups', islands: 'sgIslands', areas: 'sgAreas', places: 'sgPlaces', species: 'sgSpecies', genera: 'sgGenera', families: 'sgFamilies' };
    function renderGroups(groups) {
      var count = 0;
      groups.forEach(function (g) {
        var li = groupEl(t(HEADS[g.group] || 'sgAreas'));
        g.items.forEach(function (item) {
          if (item.area) {
            var row = item.area;
            addOption(li, esc(areaName(row)) + ' <span class="fd-search__alt">' + fmtInt(row.species || 0) + ' ' + esc(t('species')) + '</span>',
              function () { selectArea(row.id, 'search'); finish(areaName(row)); });
          } else if (item.place) {
            var p = item.place;
            addOption(li, esc(lang === 'ja' ? p.ja : p.en) + ' <span class="fd-search__alt">' + esc(lang === 'ja' ? p.en : p.ja) + '</span>',
              function () {
                if (p.area_id && findArea(p.area_id)) selectArea(p.area_id, 'search'); // validated index only
                else centreOn(p);
                finish(lang === 'ja' ? p.ja : p.en);
              });
          } else if (item.row) { // a species: its name, its 和名, ⚠/固有 markers, the old name a
            // synonym query reached it by or the alias that did (TASK-019: 別名), and how many
            // areas record it (TASK-015 adds the 和名 and 旧名)
            var sp = item.row;
            addOption(li, '<i>' + esc(sp[0]) + '</i>' + jaHtml(item.ja, 'fd-ja') +
              markersHtml({ toxic: !!sp[5], endemic: !!sp[6] }, lang) +
              (item.syn ? ' <span class="fd-search__alt">' + esc(t('formerly').replace('{name}', item.syn)) + '</span>' : '') +
              (item.alias ? ' <span class="fd-search__alt">' + esc(t('also').replace('{name}', item.alias)) + '</span>' : '') +
              ' <span class="fd-search__alt">' + esc(st('areas', lang).replace('{n}', fmtInt(sp[3]))) + '</span>',
              function () { showSpecies({ row: sp }, 'search'); finish(sp[0]); });
          } else if (item.family) { // a family: its 和名 (v2) and how many species its rows count (TASK-015)
            addOption(li, esc(item.family) + jaHtml(item.ja, 'fd-ja') + ' <span class="fd-search__alt">' + fmtInt(item.n) + ' ' + esc(t('species')) + '</span>',
              function () { selectFamily(item.family, 'search'); finish(item.family); });
          } else { // a genus: its 和名 (v2) and how many species its file holds (an aliased genus: the rows it lists)
            var token = foldQuery(item.genus), slug = genusFileSlug(item.genus, species.index && species.index.aliases);
            var file = species.index && species.index.files[slug];
            var n = file ? file.species : 0; // not `count`: a var here is the outer result counter (PR #75 review)
            if (file && slug !== token) n = names.rows.filter(function (r) { return speciesSlugFor(r[0]) === token; }).length;
            addOption(li, '<i>' + esc(item.genus) + '</i>' + jaHtml(item.ja, 'fd-ja') + ' <span class="fd-search__alt">' + fmtInt(n) + ' ' + esc(t('species')) + '</span>',
              function () { selectGenus(item.genus, 'search'); finish(item.genus); });
          }
          count++;
        });
        if (g.more > 0) li.appendChild(textLi(t('moreCount').replace('{n}', fmtInt(g.more))));
        results.appendChild(li);
      });
      return count;
    }
    function run() {
      clearPopup();
      avail(); // replace any stale no-match note before filling new results
      var q = input.value.trim();
      state.q = q; // the species-on-map list shares this filter (spec item 9)
      renderMapSpecies();
      if (!q) { // empty state: the dropdown's former contents as suggestions
        if (state.index && !input.disabled) { open(); announceCount(renderGroups(suggestGroups(state.index.areas))); }
        return;
      }
      // Both name files load on the first query, whatever its script (once; their
      // search.refresh re-runs the query when they land), and the query reads them from
      // memory after that. A Latin query searches the summary alone until names.json
      // lands; anything else waits for both. A v2 bundle brings its genus and family 和名.
      var latin = isLatinQuery(q);
      ensureNameSearch();
      var groups = searchAll(input.value, {
        areas: state.index ? state.index.areas : null,
        places: geo.status === 'ready' ? geo.places : null,
        names: names.status === 'ready' || nameIndex.status === 'ready' ? { rows: names.rows, extra: nameIndex.status === 'ready' ? nameIndex.rows : null, ja: nameIndex.status === 'ready' ? nameIndex.ja : null } : null
      });
      renderGroups(groups);
      // While a name file loads — or when it could not be trusted — the groups above stand
      // and a muted note says so; a "No matches" must never answer for names not yet
      // searched. A Latin query needs only the summary; anything else needs both files.
      var nn = (latin ? names.status !== 'ready' : names.status !== 'ready' || nameIndex.status !== 'ready') ?
        t(names.status === 'loading' || nameIndex.status === 'loading' ? 'namesLoading' : 'namesUnavailable') : '';
      if (!results.children.length) {
        note(nn || t(noMatchKind(q) === 'names' ? 'noResultsNames' : 'noResults')); // by context, never a masking note
        return;
      }
      if (nn) note(nn);
      open();
      announceCount(options.length);
    }
    // PR #61 review: a focused empty input re-runs too, so suggestions appear as soon
    // as the async area index lands instead of waiting for a keystroke
    search.refresh = function () { avail(); if (search.live && (!results.hidden || doc.activeElement === input)) run(); };
    input.addEventListener('focus', function () { search.live = true; if (input.disabled || !results.hidden) return; run(); });
    input.addEventListener('input', function () { search.live = true; run(); });
    input.addEventListener('blur', function () { clearPopup(); avail(); }); // Tab leaves: the popup goes with the focus
    input.addEventListener('keydown', function (e) {
      if (e.isComposing || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (results.hidden) run(); // arrows reopen after Esc
        if (!options.length) return;
        setActive(e.key === 'ArrowDown'
          ? (active < 0 ? 0 : Math.min(active + 1, options.length - 1))
          : (active < 0 ? options.length - 1 : Math.max(active - 1, 0)));
      } else if ((e.key === 'Home' || e.key === 'End') && !results.hidden && options.length) {
        e.preventDefault();
        setActive(e.key === 'Home' ? 0 : options.length - 1);
      } else if (e.key === 'Enter' && !results.hidden && options.length) {
        e.preventDefault();
        pickOption(active < 0 ? 0 : active);
      } else if (e.key === 'Escape') {
        // Esc closes, then clears — and never reaches the page-level handler, which
        // would otherwise drop the selected area from inside the search box.
        e.preventDefault();
        if (!results.hidden) clearPopup();
        else if (input.value) { input.value = ''; state.q = ''; renderMapSpecies(); }
      }
    });
    function pickOption(i) { options[i].pick(); }
    input.disabled = false;
    avail();
  }
  /* ---- end research + search */

  function fetchJson(url, opts) {
    return root.fetch(url, opts).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }

  function applyDashboard(res) {
    state.dDone = true;
    if (res.ok) {
      state.d = res.data;
      state.snaps.dashboard = res.snapshot;
      render(res.data);
    } else if (!state.d) {
      $('fd-status').hidden = false;
      $('fd-status').textContent = t('loadError');
      announce(t('loadError'));
    }
    reconcile();
  }

  function applyIndex(res) {
    state.iDone = true;
    if (res.ok) {
      state.index = res.data;
      state.snaps.index = res.snapshot;
      if (state.cacheSnap !== res.snapshot) { state.cache = {}; state.seenAreas = {}; state.cacheSnap = res.snapshot; } // a new publication invalidates the visit's opened areas too
      renderJapan(); // the island-group suggestions need the validated index
      if (state.name) nameOutlined(); else drawViews(); // a deep link that resolved first now gets its outline
      if (!state.routed) { // early route: the camera fits from the validated index alone
        state.routed = true;
        var id = parseAreaHash(root.location.hash);
        if (id) selectArea(id, 'init'); // deep link: replace, so Back leaves the page
      }
      if (search.refresh) search.refresh(); // genus search needs the validated index
    } else {
      areaMsg(t('indexError')); // area selection is disabled; the national layers stay usable
      announce(t('indexError'));
    }
    reconcile();
  }

  // Dashboard and index load concurrently and validate independently. Once both settle, a
  // snapshot mismatch earns one cache-bypassed refetch; after that, joins across snapshots
  // are disabled and each valid layer renders alone.
  function reconcile() {
    if (!state.dDone || !state.iDone) return;
    var plan = resolveSnapshots({ dashboard: state.snaps.dashboard, index: state.snaps.index }, state.bootBypassed);
    if (plan.refetch && !state.bootBypassed) {
      state.bootBypassed = true;
      loadBoot(true);
      return;
    }
    if (!plan.joins && state.joins) {
      state.joins = false;
      areaMsg(t('snapMismatch'));
      announce(t('snapMismatch'));
      drawViews();
    }
    // A cold #species-<key> routes here, once both boot files have settled and whatever
    // either did: its panel needs the area index for its outline, never dashboard.json
    // (PR #75 review). Idempotent while one key is pending or shown.
    if (parseSpeciesHash(root.location.hash)) trySpeciesHash();
  }

  function loadBoot(bypass) {
    state.dDone = false;
    state.iDone = false;
    var opts = { cache: bypass ? 'reload' : 'no-cache' };
    fetchJson(src, opts).then(readDashboard).then(applyDashboard).catch(function () { applyDashboard({ ok: false }); });
    fetchJson(base + 'areas/index.json', opts).then(readIndex).then(applyIndex).catch(function () { applyIndex({ ok: false }); });
  }

  // Back/Forward (and a hand-edited #area-<id> or #species-<key>): re-select or clear
  // without pushing another entry. Unrelated in-page anchors (#fd-leads) are left
  // alone — jumping to the leads card must not deselect an open area or name panel.
  var lastRoute = null;
  // Every history write the page makes (an area, the crumb clear, a 種／属 panel). pushState
  // fires no popstate or hashchange, so the router's guard against the duplicate event (below)
  // must hear of each one here — otherwise a visitor who closes a panel or area and goes Back
  // onto the href it had is ignored (found in the browser, TASK-014).
  function syncLanguageLink() {
    var link = doc.querySelector('[data-lang-switch]');
    var h = root.location.hash;
    if (link) link.hash = parseSpeciesHash(h) || parseAreaHash(h) ? h : '';
  }
  function pushUrl(url, how) {
    try { root.history[how || 'pushState'](null, '', url); lastRoute = root.location.href; syncLanguageLink(); } catch (e) { /* ignore */ }
  }
  function routeFromLocation() {
    // PR #60 review: Back/Forward between same-document entries fires popstate AND
    // hashchange; route once — the second event sees the same location
    if (root.location.href === lastRoute) return;
    lastRoute = root.location.href;
    syncLanguageLink();
    var h = root.location.hash;
    if (parseSpeciesHash(h)) { trySpeciesHash(); return; }
    speciesTriedKey = null; // a later return to the same species hash re-attempts it
    if (h && h !== '#' && !parseAreaHash(h)) return;
    var id = parseAreaHash(h);
    if (id) selectArea(id, 'popstate'); // both close an open 種／属 panel (TASK-014)
    else clearArea(true);
  }

  function start() {
    var el = doc.querySelector('.fd');
    if (!el) return;
    $('fd-preview-open').addEventListener('click', function () {
      if (tapState && tapState.areaId) { var id = tapState.areaId; clearPreview(); selectArea(id); }
    });
    $('fd-preview-species').addEventListener('click', function () { // this square's species (TASK-017)
      if (tapState && tapState.cell) openSquarePanel(tapState.cell);
    });
    $('fd-area-retry').addEventListener('click', function () {
      if (street.failed) { enterStreet(); return; } // blocked tiles: retry re-enters the default street map
      if (state.sel && state.sel.failed) loadDetail(state.sel.row, areaRequests.start(state.sel.row.id), true);
    });
    // Inspector tabs: roving tabindex, arrow keys wrap, click selects; Overview is the
    // default and the choice persists across area changes (state only, never the URL).
    var tl = $('fd-tabs');
    if (tl) {
      tl.addEventListener('keydown', function (e) {
        var step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        setTab(nextTab(state.tab, step), true);
      });
      Array.prototype.forEach.call(tl.querySelectorAll('[role="tab"]'), function (b) {
        b.addEventListener('click', function () { setTab(b.getAttribute('data-tab'), false); });
      });
      setTab(state.tab, false);
    }
    var ovt = $('fd-ov-top');
    if (ovt) ovt.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-goto]') : null;
      if (b) setTab(b.getAttribute('data-goto'), false);
    });
    syncLanguageLink();
    root.addEventListener('popstate', routeFromLocation);
    root.addEventListener('hashchange', routeFromLocation);
    doc.addEventListener('keydown', function (e) {
      if (e.isComposing || e.keyCode === 229 || e.key !== 'Escape' || e.defaultPrevented) return;
      if (openDetail) { closeSpeciesDetail(); return; }
      if (state.name) { closeName(true); return; } // a 種／属 panel, before the preview and the area
      var pv = $('fd-preview');
      if (pv && !pv.hidden) { clearPreview(); return; }
      if (state.sel || state.box !== JAPAN_BOX) clearArea();
    });
    // Species toggles (TASK-010): the tables rebuild their rows on every filter change,
    // so clicks delegate from the persistent <table> elements to whichever row shows.
    ['fd-area-species', 'fd-area-possible'].forEach(function (id) {
      var tb = $(id);
      if (tb) tb.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('.fd-name-toggle') : null;
        if (b) toggleSpecies(b);
      });
    });
    // The 種／属 panel rebuilds the same way (TASK-014): a species row opens that species;
    // a square of the genus secondary list is an area and opens through selectArea().
    var nbody = $('fd-name-body');
    if (nbody) nbody.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-nm-area], [data-nm-name], [data-nm-genus]') : null;
      if (!t) return;
      if (t.hasAttribute('data-nm-area')) selectArea(t.getAttribute('data-nm-area'), 'toolbar');
      else if (t.hasAttribute('data-nm-genus')) selectGenus(t.getAttribute('data-nm-genus'), 'toolbar'); // a family panel row (TASK-015)
      else pickNameRow(t);
    });
    wireLocate();
    setupToolbar();
    // The national species-on-map list needs the species summary: it loads when the
    // disclosure is first opened on the unfiltered view, never at boot (PR #80 review)
    var mapsp = $('fd-mapspecies');
    if (mapsp) mapsp.addEventListener('toggle', mapSpeciesLoad);
    wireSearch();
    src = el.getAttribute('data-src');
    base = src.slice(0, src.lastIndexOf('/') + 1);
    loadBoot(false);
    ensureGeo(); // local coastline and place labels
    // mesh-research.json is not requested at boot (TASK-014): the first non-default filter
    // and the first genus pick load it.
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
}
