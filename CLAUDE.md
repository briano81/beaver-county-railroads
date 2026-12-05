# Beaver County Railroad Map: notes for Claude

This project is a "working model" of a museum exhibit for the **Beaver Area Heritage Foundation** (Beaver, PA).
It maps the railroads (and later trolleys) of Beaver County, PA: where the lines ran, when they were built,
which companies owned and operated each stretch over time, and the stations, many of them now gone.
A caboose exhibit next to the museum will feature it.

**The main user is not a programmer.** He is a local historian. Talk to him in plain language, skip the
jargon, and don't show code unless he asks. When he gives you a new historical fact, record it in the
spreadsheets, rebuild, and tell him in one or two sentences what changed on the map.

## How it fits together

```
data/*.csv           <- THE SOURCE OF TRUTH. Every historical fact lives here.
data/osm/*.json      <- track routes, county outline and rivers downloaded from OpenStreetMap (rarely changes)
tools/build.py       <- reads data/, writes app/data.js (run after ANY change in data/)
app/index.html       <- interactive map (year slider, click lines/stations, 1895 overlay, timeline)
app/poster.html      <- printable 24x36 poster built from the same data, with style options; exports SVG
photos/              <- station photos; file names referenced from stations.csv "photo" column
historic-maps/       <- scanned old maps (overlays), placed via data/historic-maps.csv
```

After editing anything in `data/`, always run:

```
python3 tools/build.py
```

It fills in missing station coordinates and prints warnings (bad IDs, missing photos, bad years).
Fix the warnings, or explain them to the user. The app also lists them in its side panel.
To view: open `app/index.html` in a browser (works straight from disk), or double-click `Open Map.command`.

## Publishing (the live website)

The map is published with GitHub Pages from the `main` branch of the GitHub repository
`briano81/beaver-county-railroads`. The live site is https://briano81.github.io/beaver-county-railroads/
and the user's father views it on his iPad. **After any change the user wants to keep**, publish it:

```
python3 tools/build.py
git add -A
git commit -m "<plain-English summary of the history change>"
git push
```

The site updates about a minute after pushing. Tell the user it's live and to reload the page on the iPad.
Write commit messages in plain English ("Add 1910 P&LE purchase of Monaca–Beaver Falls"), since they double as
a research log. If the user wants to undo a change, use git history (`git log`, `git revert`).
The repository is **public**, so never add anything private (personal contact details, unpublished
donor information, etc.). Ask first if a photo or document might have copyright or permission issues.

## The spreadsheets (data/)

- **lines.csv**: a railroad *route* (e.g. `ple` = P&LE main line). The `match_osm_*` columns are regexes that
  pick which OpenStreetMap tracks belong to the line (by OSM `name`, `old_railway_operator`, and railway type).
  Rows are checked in order and the first match wins, so the catch-all `prr_br` and `unid` rows must stay last.
- **segments.csv**: a stretch of a line between two places (`from_place`/`to_place` are names from places.csv).
  Tracks are assigned to whichever segment's straight from→to chord is closest, so to **split a segment**, add a
  row with new from/to places (add the places to places.csv if needed) and rebuild. `opened`/`closed` are years.
  A blank `opened` means "date unknown"; those segments are hidden unless "Track with unknown dates" is ticked.
- **ownership.csv**: one row per company per role per period. `applies_to` is a `segment_id` **or** a `line_id`.
  For any given year, rows for the specific segment override rows for the whole line. `role` is one of:
  `owner+operator`, `owner`, `operator` (e.g. a lessee), `parent company`. Years are start-inclusive and
  end-exclusive (`1869,1968` covers 1869 through 1967). A blank end_year means "to the present".
- **companies.csv**: railroad companies with a map `color` (hex). Add a company here before using its id.
- **stations.csv**: one row per railroad's station (two railroads in one town = two rows). Leave `lat`/`lon` blank
  and set `place` (from places.csv), and the build moves it onto the nearest track of its line and writes the
  coordinates back. If the user gives a better location, overwrite lat/lon. `label_position` (right/left/above/
  below/hide) controls the poster label. `photo` is a file name inside `photos/`.
- **places.csv**: named points used for segment ends and station locations.
- **historic-maps.csv**: scanned maps placed as north-up rectangles (south/west/north/east bounds).

### Sources and verification
Every fact row has `source` and `verified` (yes/no). **Most of the starting data was guessed by Claude** from
general knowledge and the 1895 map, and is marked `verified=no` with source "Starter guess (Claude) - needs
verification". When the user confirms or corrects a fact, update it, record their source (book, annual report,
newspaper, with page and date where possible), and set `verified=yes` only if *they* say it's confirmed.
Never mark something verified yourself. The app shows a "Research progress" box and can dash unverified lines.

## Known gaps / research questions (as of Dec 2026)
- Start dates for the Youngstown Line (PRR, east side of the Beaver), the Koppel Secondary, the P&W
  Connoquenessing line, the Darlington line companies, and the Ohio River Secondary (Shippingport branch).
- Exact P&LE route history around the Ohio River crossing (the 1895 map shows a Beaver station on the west bank).
- Station locations marked "Location is a rough guess" in places.csv.
- Trolley lines (e.g. Beaver Valley Traction) are not in yet. OpenStreetMap only had the PHB&NC interurban.
  Trolley routes will probably need to be traced by hand: add a line plus segments with hand-made geometry.
  build.py only takes track from OSM today, so supporting hand-drawn routes (e.g. a `data/custom-tracks.geojson`)
  is the obvious next feature.
- The 1895 map placement is a straight north-up fit and is off by up to ~2 km in places.

## Conventions
- Keep everything editable in Excel/Numbers: plain CSV and no formulas. Keep column names stable.
- The app must keep working when opened straight from disk (no server, no build tools besides Python 3's
  standard library). Leaflet is vendored in `app/vendor/`. Only the background map tiles need internet.
- Keep the UI wording plain, for museum volunteers.
