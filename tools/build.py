#!/usr/bin/env python3
"""
Build the map data from the spreadsheets in data/.

Run it after changing anything in data/:
    python3 tools/build.py

What it does:
  1. Reads the spreadsheets (lines, segments, companies, ownership, stations, places).
  2. Takes the railway tracks downloaded from OpenStreetMap (data/osm/railways.json),
     keeps only those inside Beaver County, and sorts them into lines and segments.
  3. Fills in map coordinates for any station whose lat/lon is blank, using its
     "place" from places.csv, moved onto the nearest track of its line.
  4. Checks the spreadsheets for mistakes and prints friendly warnings.
  5. Writes app/data.js, which the map and poster pages load.

Only the Python standard library is used, so nothing needs installing.
"""
import csv
import heapq
import json
import math
import os
import re
import sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
OUT = os.path.join(ROOT, "app", "data.js")

warnings = []


def warn(msg):
    warnings.append(msg)


def read_csv(name):
    path = os.path.join(DATA, name)
    with open(path, newline="", encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    # strip whitespace everywhere so stray spaces typed in Excel don't matter
    return [{(k or "").strip(): (v or "").strip() for k, v in r.items()} for r in rows]


def write_csv(name, rows):
    path = os.path.join(DATA, name)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def year(v, where):
    if v == "":
        return None
    try:
        return int(float(v))
    except ValueError:
        warn(f"{where}: '{v}' is not a year (expected something like 1879)")
        return None


# ---------------------------------------------------------------- geometry
COS = math.cos(math.radians(40.7))  # shrink longitude so distances are roughly true


def xy(lat, lon):
    return (lon * COS, lat)


def point_in_poly(lon, lat, poly):
    inside = False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[i - 1]
        if (y1 > lat) != (y2 > lat) and lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def dist_to_seg(p, a, b):
    """Distance from p to segment a-b, plus position t (0..1) along it."""
    ax, ay = a
    bx, by = b
    px, py = p
    dx, dy = bx - ax, by - ay
    L = dx * dx + dy * dy
    t = 0 if L == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L))
    cx, cy = ax + t * dx, ay + t * dy
    return math.hypot(px - cx, py - cy), t, (cx, cy)


def simplify(pts, tol):
    """Douglas-Peucker line simplification (pts are (lat, lon))."""
    if len(pts) < 3:
        return pts
    P = [xy(*p) for p in pts]
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        best, idx = 0, None
        for k in range(i + 1, j):
            d, _, _ = dist_to_seg(P[k], P[i], P[j])
            if d > best:
                best, idx = d, k
        if idx is not None and best > tol:
            keep[idx] = True
            stack += [(i, idx), (idx, j)]
    return [p for p, k in zip(pts, keep) if k]


# ---------------------------------------------------------------- load
lines = read_csv("lines.csv")
segments = read_csv("segments.csv")
companies = read_csv("companies.csv")
ownership = read_csv("ownership.csv")
stations = read_csv("stations.csv")
places_rows = read_csv("places.csv")

places = {}
for r in places_rows:
    try:
        places[r["place"]] = (float(r["lat"]), float(r["lon"]))
    except ValueError:
        warn(f"places.csv: '{r['place']}' has a bad lat/lon")

line_ids = {l["line_id"] for l in lines}
seg_ids = {s["segment_id"] for s in segments}
company_ids = {c["company_id"] for c in companies}

county = json.load(open(os.path.join(DATA, "osm", "county-boundary.json")))
county_poly = county["coordinates"][0]
osm = json.load(open(os.path.join(DATA, "osm", "railways.json")))["elements"]
rivers_osm = json.load(open(os.path.join(DATA, "osm", "rivers.json")))["elements"]

# ---------------------------------------------------------------- check spreadsheets
for s in segments:
    w = f"segments.csv row '{s['segment_id']}'"
    if s["line_id"] not in line_ids:
        warn(f"{w}: line_id '{s['line_id']}' is not in lines.csv")
    for col in ("from_place", "to_place"):
        if s[col] and s[col] not in places:
            warn(f"{w}: {col} '{s[col]}' is not in places.csv")
    s["opened"] = year(s["opened"], w)
    s["closed"] = year(s["closed"], w)

for i, o in enumerate(ownership, start=2):
    w = f"ownership.csv line {i}"
    if o["applies_to"] not in seg_ids and o["applies_to"] not in line_ids:
        warn(f"{w}: applies_to '{o['applies_to']}' is not a segment_id or line_id")
    if o["company_id"] not in company_ids:
        warn(f"{w}: company_id '{o['company_id']}' is not in companies.csv")
    o["start_year"] = year(o["start_year"], w)
    o["end_year"] = year(o["end_year"], w)
    if o["start_year"] and o["end_year"] and o["end_year"] < o["start_year"]:
        warn(f"{w}: end_year is before start_year")

for c in companies:
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", c["color"] or ""):
        warn(f"companies.csv '{c['company_id']}': color '{c['color']}' should look like #1f5fa8")
    for col in ("founded", "ended"):
        c[col] = year(c[col], f"companies.csv '{c['company_id']}'")

for st in stations:
    w = f"stations.csv '{st['station_id']}'"
    if st["line_id"] not in line_ids:
        warn(f"{w}: line_id '{st['line_id']}' is not in lines.csv")
    st["opened"] = year(st["opened"], w)
    st["closed"] = year(st["closed"], w)
    if st["photo"] and not os.path.exists(os.path.join(ROOT, "photos", st["photo"])):
        warn(f"{w}: photo '{st['photo']}' was not found in the photos folder")

seen = set()
for st in stations:
    if st["station_id"] in seen:
        warn(f"stations.csv: station_id '{st['station_id']}' is used twice")
    seen.add(st["station_id"])

# ---------------------------------------------------------------- sort OSM tracks into lines
def railway_type(t):
    if t.get("railway") in ("rail", "abandoned", "disused", "razed", "dismantled", "preserved"):
        return t["railway"]
    if t.get("abandoned:railway"):
        return "abandoned"
    return t.get("railway", "")


def parse_area(text, where):
    """'lat lon; lat lon; ...' -> polygon as [(lon, lat), ...]"""
    pts = []
    for part in text.split(";"):
        part = part.strip()
        if not part:
            continue
        try:
            lat, lon = (float(v) for v in part.replace(",", " ").split())
            pts.append((lon, lat))
        except ValueError:
            warn(f"{where}: could not read match_area point '{part}' (expected 'lat lon')")
    return pts if len(pts) >= 3 else None


for l in lines:
    l["_ids"] = {x.strip() for x in re.split(r"[;, ]+", l.get("match_osm_ids", "")) if x.strip()}
    l["_area"] = parse_area(l.get("match_area", ""), f"lines.csv '{l['line_id']}'") if l.get("match_area") else None
    l["_kind"] = (l.get("match_track_kind") or "main").strip().lower()


def match_line(w):
    """Which line (if any) an OpenStreetMap track belongs to. First matching row in lines.csv wins."""
    t = w["tags"]
    rtype = railway_type(t)
    kind = "service" if t.get("service") else "main"
    g = w["geometry"]
    clat = sum(p["lat"] for p in g) / len(g)
    clon = sum(p["lon"] for p in g) / len(g)
    for l in lines:
        if l["_ids"]:
            if str(w["id"]) in l["_ids"]:
                return l["line_id"]
            continue
        if l["_kind"] != "any" and l["_kind"] != kind:
            continue
        if kind == "service" and t.get("service") in ("crossover",):
            continue
        tests = (
            (l.get("match_osm_name", ""), t.get("name", "")),
            (l.get("match_osm_historic_operator", ""), t.get("old_railway_operator", "")),
            (l.get("match_osm_railway_type", ""), rtype),
        )
        if not any(rule for rule, _ in tests) and not l["_area"]:
            continue
        if l["_area"] and not point_in_poly(clon, clat, l["_area"]):
            continue
        if all(not rule or re.search(rule, val) for rule, val in tests):
            return l["line_id"]
    return None


segs_by_line = defaultdict(list)
for s in segments:
    segs_by_line[s["line_id"]].append(s)


def segment_for(line_id, lat, lon):
    """Pick the segment of this line whose from->to stretch is nearest the point."""
    cands = segs_by_line.get(line_id, [])
    if len(cands) == 1:
        return cands[0]["segment_id"]
    best, best_id = 1e9, None
    p = xy(lat, lon)
    for s in cands:
        a, b = places.get(s["from_place"]), places.get(s["to_place"])
        if not a or not b:
            continue
        d, _, _ = dist_to_seg(p, xy(*a), xy(*b))
        if d < best:
            best, best_id = d, s["segment_id"]
    return best_id or (cands[0]["segment_id"] if cands else None)


geom = defaultdict(list)  # segment_id -> list of polylines [(lat, lon), ...]
unmatched = 0
for w in osm:
    if w["type"] != "way" or "geometry" not in w:
        continue
    lid = match_line(w)
    if not lid:
        unmatched += 1
        continue
    run, cur_seg = [], None
    for p in w["geometry"]:
        lat, lon = p["lat"], p["lon"]
        if not point_in_poly(lon, lat, county_poly):
            if len(run) > 1:
                geom[cur_seg].append(run)
            run, cur_seg = [], None
            continue
        sid = segment_for(lid, lat, lon)
        if sid != cur_seg and run:
            run.append((lat, lon))
            if len(run) > 1:
                geom[cur_seg].append(run)
            run = [(lat, lon)]
        elif not run:
            run = [(lat, lon)]
        else:
            run.append((lat, lon))
        cur_seg = sid
    if len(run) > 1:
        geom[cur_seg].append(run)

TOL = 0.00004  # about 4 metres
seg_geo = {}
for sid, runs in geom.items():
    seg_geo[sid] = [[[round(a, 5), round(b, 5)] for a, b in simplify(r, TOL)] for r in runs]
# hand-drawn routes (for lines OpenStreetMap doesn't have, e.g. trolleys and long-gone short lines)
hd_path = os.path.join(DATA, "hand-drawn-routes.csv")
if os.path.exists(hd_path):
    hd = defaultdict(list)
    for i, r in enumerate(read_csv("hand-drawn-routes.csv"), start=2):
        if r["segment_id"] not in seg_ids:
            warn(f"hand-drawn-routes.csv line {i}: segment_id '{r['segment_id']}' is not in segments.csv")
            continue
        try:
            hd[r["segment_id"]].append((float(r["point_order"]), float(r["lat"]), float(r["lon"])))
        except ValueError:
            warn(f"hand-drawn-routes.csv line {i}: bad point_order/lat/lon")
    for sid, pts in hd.items():
        pts.sort()
        # a segment's hand-drawn route replaces any OpenStreetMap pieces that were matched to it
        seg_geo[sid] = []
        seg_geo[sid].append([[round(a, 5), round(b, 5)] for _, a, b in pts])

# ---------------------------------------------------------------- poster routes
# The exhibit poster draws whole lines (lines.csv rows with a "color"), including the stretches
# beyond the county line, out to the neighboring towns.
line_by_id = {l["line_id"]: l for l in lines}
poster_line_ids = {l["line_id"] for l in lines if (l.get("color") or "").strip()}
# a branch with "poster_part_of" is drawn as part of its parent line
poster_parent = {}
for l in lines:
    parent = (l.get("poster_part_of") or "").strip()
    if parent and parent not in poster_line_ids:
        warn(f"lines.csv '{l['line_id']}': poster_part_of '{parent}' is not a line with a color")
    elif parent:
        poster_parent[l["line_id"]] = parent
track_graph = defaultdict(lambda: defaultdict(dict))  # line -> point -> {neighbor: distance}
poster_runs = defaultdict(list)
# "poster_area" (a polygon like match_area) limits which part of a line the poster draws
poster_area = {l["line_id"]: parse_area(l["poster_area"], f"lines.csv '{l['line_id']}' poster_area") for l in lines if l.get("poster_area")}
for w in osm:
    if w["type"] != "way" or "geometry" not in w:
        continue
    lid = match_line(w)
    lid = poster_parent.get(lid, lid)
    if lid in poster_line_ids and (line_by_id.get(lid) or {}).get("network") != "trolley":
        pts = [(p["lat"], p["lon"]) for p in w["geometry"]]
        for a, b in zip(pts, pts[1:]):
            dist = math.dist(xy(*a), xy(*b))
            track_graph[lid][a][b] = track_graph[lid][b][a] = dist
        run = []
        for q in pts + [None]:
            if q and (not poster_area.get(lid) or point_in_poly(q[1], q[0], poster_area[lid])):
                run.append(q)
                continue
            if len(run) > 1:
                poster_runs[lid].append([[round(a, 5), round(b, 5)] for a, b in simplify(run, 0.0001)])
            run = []

# trolley lines are drawn on their poster from their segments' (mostly traced) routes
for s in segments:
    l = line_by_id.get(s["line_id"]) or {}
    lid = poster_parent.get(s["line_id"], s["line_id"])
    # (railroads normally come from OpenStreetMap; a hand-drawn stretch such as Darlington–New Galilee is added too)
    hand = (s.get("map_route") or "").startswith("hand-drawn")
    if (l.get("network") == "trolley" or hand) and lid in poster_line_ids:
        for r in seg_geo.get(s["segment_id"], []):
            if len(r) > 1:
                poster_runs[lid].append(r)

for l in lines:
    lid = l["line_id"]
    c = (l.get("color") or "").strip()
    if c and not re.fullmatch(r"#[0-9a-fA-F]{6}", c):
        warn(f"lines.csv '{lid}': color '{c}' should look like #d7191c")
    if c and not poster_runs.get(lid):
        warn(f"lines.csv '{lid}': has a poster color but no track was found for it")
    if l.get("poster_letter_at"):
        try:
            a, b = (float(v) for v in l["poster_letter_at"].replace(",", " ").split())
            l["poster_letter_at"] = [a, b]
        except ValueError:
            warn(f"lines.csv '{lid}': poster_letter_at should be 'lat lon', e.g. '40.62 -80.24'")
            l["poster_letter_at"] = ""



def route_along(line_id, start, end):
    """Shortest path along a line's track between the track points nearest two places.
    (Double track can be two separate pieces, so the end is the nearest point that can be reached from the start.)"""
    g = track_graph[line_id]
    if not g:
        return None
    a = min(g, key=lambda n: math.dist(xy(*n), xy(*start)))
    best, prev, heap = {a: 0}, {}, [(0, a)]
    while heap:
        d, n = heapq.heappop(heap)
        if d > best[n]:
            continue
        for m, step in g[n].items():
            if d + step < best.get(m, 1e9):
                best[m], prev[m] = d + step, n
                heapq.heappush(heap, (d + step, m))
    z = min(best, key=lambda n: math.dist(xy(*n), xy(*end)))
    if math.dist(xy(*z), xy(*end)) > 0.03:  # about 3 km
        return None
    path = [z]
    while path[-1] != a:
        path.append(prev[path[-1]])
    return path[::-1]


# notable trains marked along the track (e.g. Lincoln's inaugural train); one row per stretch of line
special_trains = {}
if os.path.exists(os.path.join(DATA, "special-trains.csv")):
    for r in sorted(read_csv("special-trains.csv"), key=lambda r: (r["route_id"], float(r["step"] or 0))):
        where = f"special-trains.csv '{r['route_id']}' step {r['step']}"
        if r["from_place"] not in places or r["to_place"] not in places:
            warn(f"{where}: from_place or to_place is not in places.csv")
            continue
        path = route_along(r["line_id"], places[r["from_place"]], places[r["to_place"]])
        if not path:
            warn(f"{where}: could not follow line '{r['line_id']}' between those places")
            continue
        t = special_trains.setdefault(r["route_id"], {k: r[k] for k in ("route_id", "name", "text", "symbol", "color", "source", "verified")} | {"steps": []})
        t["steps"].append({"line_id": r["line_id"], "path": [[round(a, 5), round(b, 5)] for a, b in simplify(path, 0.0001)]})

# landmarks marked on the exhibit posters (e.g. Junction Park)
landmarks = []
if os.path.exists(os.path.join(DATA, "landmarks.csv")):
    for r in read_csv("landmarks.csv"):
        try:
            r["lat"], r["lon"] = float(r["lat"]), float(r["lon"])
            landmarks.append(r)
        except ValueError:
            warn(f"landmarks.csv '{r['landmark_id']}': lat/lon missing or not a number")

# railroad yards (drawn on the exhibit poster from their OpenStreetMap tracks, e.g. Conway Yard)
yards = []
if os.path.exists(os.path.join(DATA, "yards.csv")):
    for r in read_csv("yards.csv"):
        runs = []
        for w in osm:
            if w["type"] == "way" and "geometry" in w and r["match_osm_name"] and re.search(r["match_osm_name"], w["tags"].get("name", "")):
                runs.append([[round(p["lat"], 5), round(p["lon"], 5)] for p in w["geometry"]])
        if not runs:
            warn(f"yards.csv '{r['yard_id']}': no tracks named '{r['match_osm_name']}' were found")
        r["opened"] = year(r.get("opened", ""), f"yards.csv '{r['yard_id']}'")
        yards.append(dict(r, runs=runs))

# towns shown on the poster
towns = []
if os.path.exists(os.path.join(DATA, "towns.csv")):
    for r in read_csv("towns.csv"):
        try:
            r["lat"], r["lon"] = float(r["lat"]), float(r["lon"])
        except ValueError:
            warn(f"towns.csv '{r.get('town')}': bad lat/lon")
            continue
        towns.append(r)

for s in segments:
    if s["segment_id"] not in seg_geo and not s.get("map_route", "").lower().startswith("not"):
        warn(f"segments.csv '{s['segment_id']}': no track was found for it on the map")

# ---------------------------------------------------------------- station coordinates
filled = 0
for st in stations:
    if st["lat"] and st["lon"]:
        continue
    pl = places.get(st["place"])
    if not pl:
        warn(f"stations.csv '{st['station_id']}': no lat/lon, and place '{st['place']}' is not in places.csv")
        continue
    p = xy(*pl)
    best, best_pt = 1e9, None
    for s in segs_by_line.get(st["line_id"], []):
        for run in seg_geo.get(s["segment_id"], []):
            for a, b in zip(run, run[1:]):
                d, _, c = dist_to_seg(p, xy(*a), xy(*b))
                if d < best:
                    best, best_pt = d, c
    if best_pt and best < 0.03:  # within ~3 km: move onto the track
        lat, lon = best_pt[1], best_pt[0] / COS
    else:
        lat, lon = pl
    st["lat"], st["lon"] = f"{lat:.5f}", f"{lon:.5f}"
    filled += 1

if filled:
    # write the filled-in coordinates back so they can be hand-corrected later
    raw = read_csv("stations.csv")
    by_id = {s["station_id"]: s for s in stations}
    for r in raw:
        s = by_id.get(r["station_id"])
        if s and not (r["lat"] and r["lon"]):
            r["lat"], r["lon"] = s["lat"], s["lon"]
    write_csv("stations.csv", raw)

for st in stations:
    try:
        st["lat"], st["lon"] = float(st["lat"]), float(st["lon"])
    except (ValueError, TypeError):
        st["lat"] = st["lon"] = None

# ---------------------------------------------------------------- rivers (for the poster)
river_lines = defaultdict(list)
for w in rivers_osm:
    if w["type"] != "way":
        continue
    pts = [(p["lat"], p["lon"]) for p in w["geometry"]]
    river_lines[w["tags"].get("name", "")].append(
        [[round(a, 4), round(b, 4)] for a, b in simplify(pts, 0.0002)]
    )

# ---------------------------------------------------------------- write
historic = []
cfg_path = os.path.join(DATA, "historic-maps.csv")
if os.path.exists(cfg_path):
    for r in read_csv("historic-maps.csv"):
        try:
            r["bounds"] = [[float(r["south"]), float(r["west"])], [float(r["north"]), float(r["east"])]]
        except ValueError:
            warn(f"historic-maps.csv '{r.get('map_id')}': bad bounds")
            continue
        historic.append(r)

# stories (short illustrated history notes shown beside the map)
stories = []
if os.path.exists(os.path.join(DATA, "stories.csv")):
    station_ids = {st["station_id"] for st in stations}
    for r in read_csv("stories.csv"):
        w = f"stories.csv '{r.get('story_id')}'"
        r["year"] = year(r.get("year", ""), w)
        ids = {"segment": seg_ids, "line": line_ids, "station": station_ids}.get(r.get("link_type", ""))
        if r.get("link_id") and ids is not None and r["link_id"] not in ids:
            warn(f"{w}: link_id '{r['link_id']}' is not a known {r['link_type']}")
        if r.get("photo") and not os.path.exists(os.path.join(ROOT, "photos", r["photo"])):
            warn(f"{w}: photo '{r['photo']}' was not found in the photos folder")
        stories.append(r)
    stories.sort(key=lambda r: (r["year"] is None, r["year"] or 0))

for l in lines:
    if l.get("network", "railroad") not in ("railroad", "trolley"):
        warn(f"lines.csv '{l['line_id']}': network should be 'railroad' or 'trolley'")

out = {
    "built": __import__("datetime").datetime.now().strftime("%Y-%m-%d %H:%M"),
    "lines": [{k: v for k, v in l.items() if not k.startswith("_")} for l in lines],
    "segments": [dict(s, geometry=seg_geo.get(s["segment_id"], [])) for s in segments],
    "companies": companies,
    "ownership": ownership,
    "stations": stations,
    "county": [[round(lat, 5), round(lon, 5)] for lon, lat in county_poly],
    "rivers": river_lines,
    "posterRoutes": poster_runs,
    "towns": towns,
    "yards": yards,
    "landmarks": landmarks,
    "specialTrains": list(special_trains.values()),
    "historicMaps": historic,
    "stories": stories,
    "warnings": warnings,
}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8") as f:
    f.write("// Generated by tools/build.py -- do not edit by hand; edit the files in data/ instead.\n")
    f.write("window.MAP_DATA = ")
    json.dump(out, f, separators=(",", ":"))
    f.write(";\n")

# stamp the page links with a version so browsers (and iPads) fetch the new files instead of old copies
stamp = __import__("datetime").datetime.now().strftime("%Y%m%d%H%M%S")
for page in ("index.html", "poster.html"):
    p = os.path.join(ROOT, "app", page)
    with open(p, encoding="utf-8") as f:
        html = f.read()
    html = re.sub(r'((?:src|href)="(?!vendor)[\w\-]+\.(?:js|css))\?v=[^"]*"', rf'\1?v={stamp}"', html)
    with open(p, "w", encoding="utf-8") as f:
        f.write(html)

n_pts = sum(len(r) for runs in seg_geo.values() for r in runs)
print(f"Built app/data.js: {len(segments)} segments ({n_pts} track points), "
      f"{len(stations)} stations, {len(companies)} companies, {len(ownership)} ownership rows.")
if filled:
    print(f"Filled in map coordinates for {filled} station(s) in stations.csv.")
if warnings:
    print(f"\n{len(warnings)} thing(s) to check:")
    for w in warnings:
        print("  -", w)
else:
    print("No problems found.")
