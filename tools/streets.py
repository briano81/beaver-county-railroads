#!/usr/bin/env python3
"""
Trace routes that followed streets (trolley lines, street-running railroads) along today's street map.

Trolleys mostly ran down the middle of streets, so instead of drawing them point by point we list a few
"waypoints" in data/street-routes.csv and let this tool follow the streets between them.

    python3 tools/streets.py find "7th Avenue" "17th Street"            # where do two streets cross?
    python3 tools/streets.py find "Third Street" "Buffalo Street" --near 40.695,-80.305
    python3 tools/streets.py trace                                      # rebuild every route in street-routes.csv
    python3 tools/streets.py trace bvt-bf                               # just one segment

data/street-routes.csv columns:
    segment_id   which segment (from segments.csv) the route belongs to
    step         1, 2, 3 ... in order along the route
    lat, lon     the waypoint (use "find" to get street corners)
    how          how to get FROM the previous waypoint TO this one:
                 "streets" (default) = follow the streets; "straight" = a straight line
                 (private right-of-way, an incline, a bridge that no longer exists)
    notes        anything worth remembering (e.g. "17th St & 7th Ave, Beaver Falls")

"trace" writes the traced points into data/hand-drawn-routes.csv (replacing earlier points for the same
segments) and then you run tools/build.py as usual.

The street map (data/osm/streets.json, from OpenStreetMap) is downloaded automatically the first time.
Street layouts have changed a little since the trolley days, so traced routes are approximate.
"""
import csv
import heapq
import json
import math
import os
import re
import sys
import urllib.parse
import urllib.request
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
STREETS = os.path.join(DATA, "osm", "streets.json")
BBOX = "40.56,-80.53,40.82,-80.18"
COS = math.cos(math.radians(40.7))

ORDINALS = {
    "first": "1st", "second": "2nd", "third": "3rd", "fourth": "4th", "fifth": "5th", "sixth": "6th",
    "seventh": "7th", "eighth": "8th", "ninth": "9th", "tenth": "10th", "eleventh": "11th", "twelfth": "12th",
}


def norm(name):
    n = name.lower().strip()
    for word, num in ORDINALS.items():
        n = re.sub(rf"\b{word}\b", num, n)
    n = re.sub(r"\bave\b\.?", "avenue", n)
    n = re.sub(r"\bst\b\.?", "street", n)
    return n


def download():
    print("Downloading the street map from OpenStreetMap (one time, about 7 MB)...")
    q = (f'[out:json][timeout:180];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|'
         f'residential|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|living_street)$"]'
         f'({BBOX});out geom tags;')
    req = urllib.request.Request("https://overpass-api.de/api/interpreter",
                                 data=urllib.parse.urlencode({"data": q}).encode(),
                                 headers={"User-Agent": "rail-history-map/0.1"})
    with urllib.request.urlopen(req, timeout=240) as r, open(STREETS, "wb") as f:
        f.write(r.read())


def load_graph():
    if not os.path.exists(STREETS):
        download()
    ways = json.load(open(STREETS))["elements"]
    graph = defaultdict(list)  # node -> [(neighbour, metres)]
    names = defaultdict(set)   # node -> street names
    for w in ways:
        pts = [(round(p["lat"], 7), round(p["lon"], 7)) for p in w.get("geometry", [])]
        nm = norm(w["tags"].get("name", "")) if w["tags"].get("name") else ""
        for a, b in zip(pts, pts[1:]):
            d = dist(a, b)
            graph[a].append((b, d))
            graph[b].append((a, d))
        if nm:
            for p in pts:
                names[p].add(nm)
    return graph, names


def dist(a, b):
    return math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 111320 * COS)


def nearest(graph, p):
    return min(graph, key=lambda n: (n[0] - p[0]) ** 2 + ((n[1] - p[1]) * COS) ** 2)


def route(graph, a, b):
    start, goal = nearest(graph, a), nearest(graph, b)
    best = {start: 0}
    prev = {}
    pq = [(dist(start, goal), 0, start)]
    while pq:
        _, g, n = heapq.heappop(pq)
        if n == goal:
            break
        if g > best.get(n, 1e18):
            continue
        for m, d in graph[n]:
            ng = g + d
            if ng < best.get(m, 1e18):
                best[m] = ng
                prev[m] = n
                heapq.heappush(pq, (ng + dist(m, goal), ng, m))
    if goal not in prev and goal != start:
        print(f"  ! no street connection found between {a} and {b}; drawing a straight line")
        return [a, b]
    path = [goal]
    while path[-1] != start:
        path.append(prev[path[-1]])
    return path[::-1]


def thin(pts, metres=25):
    out = [pts[0]]
    for p in pts[1:-1]:
        if dist(out[-1], p) >= metres:
            out.append(p)
    out.append(pts[-1])
    return out


def cmd_find(args):
    near = None
    if "--near" in args:
        i = args.index("--near")
        near = tuple(float(v) for v in args[i + 1].split(","))
        args = args[:i] + args[i + 2:]
    a, b = norm(args[0]), norm(args[1])
    _, names = load_graph()
    hits = [n for n, ns in names.items() if any(a in x for x in ns) and any(b in x for x in ns)]
    if near:
        hits.sort(key=lambda n: dist(n, near))
    if not hits:
        print("No crossing found. Check the spelling (OpenStreetMap usually writes '7th Avenue').")
    for n in hits[:8]:
        print(f"{n[0]:.6f},{n[1]:.6f}   {' / '.join(sorted(names[n]))}")


def cmd_trace(args):
    rows = list(csv.DictReader(open(os.path.join(DATA, "street-routes.csv"), encoding="utf-8-sig")))
    plans = defaultdict(list)
    for r in rows:
        if args and r["segment_id"] not in args:
            continue
        plans[r["segment_id"]].append(r)
    graph, _ = load_graph()
    traced = {}
    for sid, steps in plans.items():
        steps.sort(key=lambda r: float(r["step"]))
        pts = [(float(steps[0]["lat"]), float(steps[0]["lon"]))]
        for r in steps[1:]:
            p = (float(r["lat"]), float(r["lon"]))
            if (r.get("how") or "streets").strip().lower() == "straight":
                pts.append(p)
            else:
                pts += route(graph, pts[-1], p)[1:] + [p]
        pts = thin(pts)
        km = sum(dist(a, b) for a, b in zip(pts, pts[1:])) / 1000
        print(f"{sid}: {len(steps)} waypoints -> {len(pts)} points, {km:.1f} km ({km / 1.609:.1f} miles)")
        traced[sid] = pts

    hd_path = os.path.join(DATA, "hand-drawn-routes.csv")
    old = list(csv.DictReader(open(hd_path, encoding="utf-8-sig"))) if os.path.exists(hd_path) else []
    keep = [r for r in old if r["segment_id"] not in traced]
    for sid, pts in traced.items():
        for i, (lat, lon) in enumerate(pts, start=1):
            keep.append({"segment_id": sid, "point_order": str(i), "lat": f"{lat:.5f}", "lon": f"{lon:.5f}",
                         "notes": "Traced along streets from street-routes.csv" if i == 1 else ""})
    with open(hd_path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["segment_id", "point_order", "lat", "lon", "notes"], lineterminator="\n")
        w.writeheader()
        w.writerows(keep)
    print("Updated data/hand-drawn-routes.csv. Now run: python3 tools/build.py")


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in ("find", "trace"):
        print(__doc__)
        sys.exit(1)
    (cmd_find if sys.argv[1] == "find" else cmd_trace)(sys.argv[2:])
