var JAPAN_BOX = { lonMin: 122, lonMax: 154, latMin: 24, latMax: 46, refLat: 35 };
var MESH_DLAT = 5 / 60;      // JIS 2nd mesh: 5 minutes of latitude
var MESH_DLON = 7.5 / 60;    // and 7.5 minutes of longitude (about 10 km square)
var MIN_SPAN = 1.2;          // degrees: smallest zoom window

// ---- projection: equirectangular with longitudes shrunk by cos(reference latitude)
function lonScale(box) { return Math.cos((((box || JAPAN_BOX).refLat) * Math.PI) / 180); }
function mapSize(width, box) {
  box = box || JAPAN_BOX;
  var s = width / ((box.lonMax - box.lonMin) * lonScale(box));
  return { width: width, height: Math.round((box.latMax - box.latMin) * s), scale: s };
}
function project(lat, lon, width, height, box) {
  box = box || JAPAN_BOX;
  return {
    x: ((lon - box.lonMin) / (box.lonMax - box.lonMin)) * width,
    y: ((box.latMax - lat) / (box.latMax - box.latMin)) * height
  };
}
function unproject(x, y, width, height, box) {
  return {
    lat: box.latMax - (y / height) * (box.latMax - box.latMin),
    lon: box.lonMin + (x / width) * (box.lonMax - box.lonMin)
  };
}
// bbox = [latMin, latMax, lonMin, lonMax] -> padded box at least MIN_SPAN degrees each way
function zoomBox(bbox) {
  var cy = (bbox[0] + bbox[1]) / 2, cx = (bbox[2] + bbox[3]) / 2;
  var h = Math.max(MIN_SPAN, (bbox[1] - bbox[0]) * 1.25), w = Math.max(MIN_SPAN, (bbox[3] - bbox[2]) * 1.25);
  return { latMin: cy - h / 2, latMax: cy + h / 2, lonMin: cx - w / 2, lonMax: cx + w / 2, refLat: cy };
}
function bucket(n) {
  if (n < 10) return 0;
  if (n < 100) return 1;
  if (n < 1000) return 2;
  if (n < 10000) return 3;
  return 4;
}
// JIS 2nd mesh, shared with ShroomHunt's mesh_key(): row = floor(lat × 12 + 1e-9),
// col = floor(lon × 8 + 1e-9), valid inside the half-open envelope [20,46) × [122,154).
// Exact rectangle edges are rebuilt from the key, never from the rounded published centre.
function meshCell(lat, lon) {
  if (typeof lat !== 'number' || typeof lon !== 'number' || !isFinite(lat) || !isFinite(lon)) return null;
  if (lat < 20 || lat >= 46 || lon < 122 || lon >= 154) return null;
  var row = Math.floor(lat * 12 + 1e-9), col = Math.floor(lon * 8 + 1e-9);
  return { row: row, col: col, key: row + ':' + col };
}
function cellEdges(row, col) { return [row / 12, (row + 1) / 12, col / 8, (col + 1) / 8]; }
// A "row:col" key back to its integers, null for anything else. The one place the
// pattern is written (it was spelled out in five readers before, TASK-017b review).
function parseCellKey(key) {
  var m = /^(\d+):(\d+)$/.exec(String(key == null ? '' : key));
  return m ? { row: +m[1], col: +m[2] } : null;
}

// Union silhouette of mesh cells: interior edges cancel (each is traversed once per
// direction by its two cells), leaving closed boundary rings. A selection then reads
// as one region outline instead of a grid of stroked squares (PR #47 review).
// The walk tracks directed EDGES, never vertices: where two cells touch at a corner a
// ring passes the pinch vertex twice, and a vertex-based trail broke the chain there
// (found in the browser as a diagonal across tile t5339, TASK-014). Every vertex keeps
// as many unused ways out as ways in, so a walk can only end where it started.
function boundaryRings(keys, edgesOf) {
  var dir = new Map(); // "start|end" -> [start, end] with points as "lat,lon" keys
  keys.forEach(function (k) {
    var c = parseCellKey(k);
    if (!c) return;
    var e = edgesOf(c.row, c.col); // [latMin, latMax, lonMin, lonMax]
    var pts = [[e[0], e[2]], [e[0], e[3]], [e[1], e[3]], [e[1], e[2]]]; // sw se ne nw, lat/lon
    for (var i = 0; i < 4; i++) {
      var a = pts[i], b = pts[(i + 1) % 4];
      var fwd = a[0] + ',' + a[1] + '|' + b[0] + ',' + b[1];
      var rev = b[0] + ',' + b[1] + '|' + a[0] + ',' + a[1];
      if (dir.has(rev)) dir.delete(rev); else dir.set(fwd, [a, b]);
    }
  });
  var outgoing = {}; // startKey -> [end]
  var key = function (p) { return p[0] + ',' + p[1]; };
  dir.forEach(function (ed) { (outgoing[key(ed[0])] = outgoing[key(ed[0])] || []).push(ed[1]); });
  var used = {}; // "start|end" of the directed edges already walked
  var rings = [];
  dir.forEach(function (ed) {
    var startKey = key(ed[0]);
    var cur = ed[1], guard = 0, curKey = key(cur);
    if (used[startKey + '|' + curKey]) return;
    used[startKey + '|' + curKey] = true;
    var ring = [ed[0]];
    while (curKey !== startKey && guard++ < 100000) {
      ring.push(cur);
      var nexts = outgoing[curKey] || [], advanced = false;
      for (var j = 0; j < nexts.length; j++) {
        if (!used[curKey + '|' + key(nexts[j])]) {
          used[curKey + '|' + key(nexts[j])] = true;
          cur = nexts[j]; curKey = key(cur); advanced = true; break;
        }
      }
      if (!advanced) break; // defensive: cannot happen while every vertex balances ways in and out
    }
    if (ring.length >= 4) rings.push(ring); // closed, non-degenerate
  });
  return rings;
}
function cellCenter(row, col) { return { lat: (row + 0.5) / 12, lon: (col + 0.5) / 8 }; }
function meshKey(lat, lon) { var c = meshCell(lat, lon); return c ? c.key : null; }
// A geolocation fix becomes one JIS cell. A fix whose accuracy radius reaches a cell edge
// could span more than one square, so it is rejected as too imprecise.
var M_PER_DEG = 111320;
function locateCell(pos) {
  var c = pos && pos.coords;
  if (!c || typeof c.latitude !== 'number' || typeof c.longitude !== 'number' ||
    !isFinite(c.latitude) || !isFinite(c.longitude)) return { ok: false, reason: 'invalid' };
  var cell = meshCell(c.latitude, c.longitude);
  if (!cell) return { ok: false, reason: 'outside' };
  if (typeof c.accuracy === 'number' && isFinite(c.accuracy) && c.accuracy >= 0) {
    var e = cellEdges(cell.row, cell.col);
    var toLat = Math.min(c.latitude - e[0], e[1] - c.latitude) * M_PER_DEG;
    var toLon = Math.min(c.longitude - e[2], e[3] - c.longitude) * M_PER_DEG * Math.cos((c.latitude * Math.PI) / 180);
    if (c.accuracy >= Math.min(toLat, toLon)) return { ok: false, reason: 'inaccurate' };
  }
  return { ok: true, row: cell.row, col: cell.col, key: cell.key };
}
/* ---- locate (device-side only: this block must never contain a network request,
   storage, URL or analytics write — tests scan it) */
// One user-initiated fix, no watch. Only the JIS cell leaves this block; the raw position
// is discarded inside the callback. Opening the area stays a separate user action.
function runLocate(geo, sink) {
  if (!geo || typeof geo.getCurrentPosition !== 'function') { sink.status('unsupported'); return; }
  geo.getCurrentPosition(function (pos) {
    var cell = locateCell(pos);
    if (!cell.ok) { sink.status(cell.reason); return; }
    var out = { row: cell.row, col: cell.col, key: cell.key };
    sink.highlight(out);
    sink.status('located', out);
  }, function (err) {
    sink.status(err && err.code === 1 ? 'denied' : err && err.code === 3 ? 'timeout' : 'unavailable');
  }, { timeout: 10000, maximumAge: 60000 });
}
/* ---- end locate */
// Which drill-down area is under a point: a curated island first, then the area of the ~10 km square.
function areaAt(lat, lon, index) {
  var hit = null;
  (index.areas || []).forEach(function (a) {
    var b = a.bbox;
    if (!hit && a.kind === 'island' && lat >= b[0] && lat <= b[1] && lon >= b[2] && lon <= b[3]) hit = a.id;
  });
  return hit || (index.cells && index.cells[meshKey(lat, lon)]) || null;
}

/* ---- outlines for a picked genus or species (TASK-014). Areas → map pieces: islands by
   their index bbox, tiles through index.cells. Solid = recorded areas, dashed = could be
   found. Both renderers read the same sets. */
function nameOutline(entry) {
  var e = entry || {};
  var solid = Array.isArray(e.area_ids) ? e.area_ids : [];
  return { solid: solid, dashed: (Array.isArray(e.could_be_found_area_ids) ? e.could_be_found_area_ids : []).filter(function (id) { return solid.indexOf(id) < 0; }) };
}
function genusAreaIds(entries) {
  var out = [], seen = {};
  (entries || []).forEach(function (e) { ((e && e.area_ids) || []).forEach(function (id) { if (!seen[id]) { seen[id] = true; out.push(id); } }); });
  return out;
}
function areaOutline(ids, index) {
  var out = { islands: [], keys: [] };
  var want = {}, tiles = {};
  (ids || []).forEach(function (id) { want[id] = true; });
  if (!index) return out;
  (index.areas || []).forEach(function (a) { // unknown ids and groups drop
    if (!want[a.id]) return;
    if (a.kind === 'island') out.islands.push(a);
    else if (a.kind === 'tile') tiles[a.id] = true;
  });
  Object.keys(index.cells || {}).forEach(function (k) { if (tiles[index.cells[k]]) out.keys.push(k); });
  return out;
}
// The camera for an outline: zoomBox over its bboxes (tile cells by their exact edges),
// clamped to Japan so a nationwide genus never shrinks the country.
function outlineBox(outline) {
  var bs = (outline && outline.islands || []).map(function (a) { return a.bbox; });
  (outline && outline.keys || []).forEach(function (k) {
    var c = parseCellKey(k);
    if (c) bs.push(cellEdges(c.row, c.col));
  });
  if (!bs.length) return null;
  var lo = Infinity, hi = -Infinity, we = Infinity, ea = -Infinity;
  bs.forEach(function (b) { lo = Math.min(lo, b[0]); hi = Math.max(hi, b[1]); we = Math.min(we, b[2]); ea = Math.max(ea, b[3]); });
  var z = zoomBox([lo, hi, we, ea]);
  z.latMin = Math.max(z.latMin, JAPAN_BOX.latMin); z.latMax = Math.min(z.latMax, JAPAN_BOX.latMax);
  z.lonMin = Math.max(z.lonMin, JAPAN_BOX.lonMin); z.lonMax = Math.min(z.lonMax, JAPAN_BOX.lonMax);
  z.refLat = (z.latMin + z.latMax) / 2;
  return z;
}

// Tap flow: a first tap on a square previews it; a second tap on the same square opens its area.
// prev/tap are null (nothing under the pointer) or { cell: meshKey|null, areaId: area id|null }.
function tapTransition(prev, tap) {
  if (!tap) return { next: null, action: prev ? 'clear' : 'none' };
  // "The same spot" means the same square, or the same area when the tap hit island water
  // where no square is recorded.
  var same = prev && ((prev.cell && tap.cell && prev.cell === tap.cell) ||
    (!prev.cell && !tap.cell && prev.areaId && prev.areaId === tap.areaId));
  if (same && tap.areaId) return { next: null, action: 'open' };
  return { next: { cell: tap.cell, areaId: tap.areaId }, action: 'preview' };
}
// A tap is a pointer that lands and lifts within a few pixels: anything larger (or cancelled
// by the browser taking over a scroll) never becomes a selection.
function tapGuard(maxMove) {
  var limit = maxMove == null ? 10 : maxMove;
  var start = null, ok = false;
  function moved(p) {
    if (!start) return false;
    var dx = p.x - start.x, dy = p.y - start.y;
    return Math.sqrt(dx * dx + dy * dy) > limit;
  }
  return {
    down: function (p) { start = p; ok = true; },
    move: function (p) { if (moved(p)) ok = false; },
    cancel: function () { start = null; ok = false; },
    up: function (p) { var hit = !!(start && ok && !moved(p)); start = null; ok = false; return hit; }
  };
}
function bucketClass(n) { return 'fd-map__b' + bucket(n); }

// Street map (Phase 2) is entered explicitly: the stylesheet, vendored Leaflet and the
// street adapter are injected only when the Street map button is pressed, so a plain
// page load requests none of them. Scripts carry async=false to keep execution order
// (Leaflet defines window.L before the adapter registers itself).
var STREET_ASSETS = [
  { tag: 'link', href: '/assets/vendor/leaflet/leaflet.css' },
  { tag: 'script', src: '/assets/vendor/leaflet/leaflet.js' },
  { tag: 'script', src: '/assets/js/fungi-field-map.js' + new URL(import.meta.url).search }
];
function injectAssets(doc, list) {
  return Promise.all(list.map(function (a) {
    return new Promise(function (resolve, reject) {
      var el = doc.createElement(a.tag);
      if (a.tag === 'link') { el.rel = 'stylesheet'; el.href = a.href; }
      else { el.src = a.src; el.async = false; }
      el.onload = function () { resolve(el); };
      el.onerror = function () { reject(new Error('could not load ' + (a.href || a.src))); };
      (doc.head || doc.getElementsByTagName('head')[0]).appendChild(el);
    });
  }));
}

export {
  JAPAN_BOX, MESH_DLAT, MESH_DLON, STREET_ASSETS, areaAt, areaOutline, boundaryRings, bucket,
  bucketClass, cellCenter, cellEdges, genusAreaIds, injectAssets, locateCell, mapSize,
  meshCell, meshKey, nameOutline, outlineBox, parseCellKey, project, runLocate, tapGuard,
  tapTransition, unproject, zoomBox,
};
