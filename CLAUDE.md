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
app/index.html       <- interactive map (year slider, click lines/stations, 1895 overlay, timeline, stories)
                        index.html = Railroads exhibit; index.html?network=trolley = Trolleys exhibit
app/poster.html      <- printable posters from the same data; exports SVG. Layout "Exhibit poster" (36x24 landscape,
                        the design the Heritage Foundation asked for in Dec 2026: main lines in fixed colors, short
                        lines as letters A/B/C, neighboring towns, legends listing every company name by date) and
                        "One year at a time" (24x36, also ?network=trolley)
tools/streets.py     <- traces routes along streets (for trolleys): find street corners, trace waypoints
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

- **lines.csv**: a railroad or trolley *route* (e.g. `ple` = P&LE main line). `network` is `railroad` or
  `trolley`, and decides which exhibit (tab) the line, its segments, stations and ownership rows appear in.
  The two exhibits are deliberately kept separate (the museum plans a separate trolley exhibit). Columns that pick which OpenStreetMap tracks
  belong to the line (rows are checked in order, first match wins, so the catch-alls `prr_br` and `unid` stay last):
  - `match_osm_ids`: exact OSM way ids (space-separated). When set, nothing else is checked. Best for small lines.
  - `match_osm_name` / `match_osm_historic_operator` / `match_osm_railway_type`: regexes on OSM `name`,
    `old_railway_operator` and the railway type (rail/abandoned/disused/razed).
  - `match_area`: polygon `lat lon; lat lon; ...`. The track's midpoint must be inside it.
  - `match_track_kind`: `main` (default: running track only), `service` (yards/spurs/sidings, e.g. mill
    railroads), or `any`.
  To see which OSM ways exist somewhere, inspect `data/osm/railways.json` (Overpass JSON with `out geom tags`;
  it covers a wider box than the county, 40.44–40.93 N, 80.07–80.70 W, so the poster can reach neighboring towns).
  Exhibit-poster columns: `color` (fixed line color; a line with a color is drawn on the exhibit poster, beyond the
  county line too, and the interactive map's "Line" mode uses it), `poster_order`, `poster_name` (legend heading),
  `poster_letter` (short lines: shown only as a lettered circle, no track) and `poster_letter_at` ("lat lon" to
  move the letter; blank = middle of the line). The poster nudges lines that run side by side apart so each color
  shows. Its legends list every owner and operator from ownership.csv (line-level rows only), and put a red "?"
  beside any row whose `source` contains "guess" or is blank. The Heritage Foundation wants guesses marked this way
  because a local railroad expert will review the poster.
- **hand-drawn-routes.csv**: points (`segment_id, point_order, lat, lon`) for routes OpenStreetMap doesn't have,
  such as trolleys and long-gone short lines. Set that segment's `map_route` to say how it was drawn (for example
  "hand-drawn (approximate)"). A segment with `map_route` = "not mapped yet" has no route; it still appears in the
  timeline and gives no build warning.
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
- **stories.csv**: short illustrated history notes shown in the "Stories" panel (`network`, `year`, `title`,
  `text`, `photo`, and `link_type`/`link_id` = segment, line or station to show when clicked). Write the text in
  your own words (don't copy published articles) and always fill in `source`.
- **street-routes.csv**: waypoints for routes that followed streets. Run `python3 tools/streets.py trace` (it fills
  hand-drawn-routes.csv) and then build. `python3 tools/streets.py find "7th Avenue" "17th Street"` gives
  street-corner coordinates. Use `how = straight` for off-street stretches.
  More poster columns in lines.csv: `poster_part_of` (a branch drawn and listed under its parent line, e.g. `ors`
  under `ple`), `poster_area` (polygon limiting which part the poster draws), and `passenger_service` (yes/no),
  `passenger_years`, `passenger_source` (the coach symbol in the legend; blank = treated as freight only).
- **special-trains.csv**: notable trains marked with symbols along the track: Lincoln, Feb 14, 1861 (white arrowheads,
  east) and McKinley's funeral train, Sept 17, 1901 (black arrowheads, northwest toward Canton). One row per stretch
  of line, in the order the train went; the build follows that line's track between `from_place` and `to_place`.
  `symbol` = arrow (points the way the train went), star or dot. Where two trains share track their arrows alternate.
- **yards.csv**: railroad yards drawn on the exhibit poster as a gray band of their own tracks (OSM ways whose name
  matches `match_osm_name`), with a "Railroad yards" legend entry (`name`, `opened`, `legend_text`, `source`).
  Conway Yard: opened 1884, hump-yard rebuild 1953–58, largest freight yard in the world 1956–80 (Wikipedia citing
  Schafer & Solomon 2009 and the PRR's 1957 inspection report).
- **landmarks.csv**: places marked with a symbol on an exhibit poster (`network`, `symbol` park/power/picnic, `legend_text`),
  e.g. Junction Park and the BVT power plant (locations approximate).
- **Trolley exhibit poster** (`poster.html?network=trolley`, Dec 2026, from the Heritage Foundation): BVT red (with the
  Ohio River and Monaca lines as `poster_part_of`), Incline purple, Harmony Line green (only Zelienople–Ellwood City and
  down to Morado; route joined from OSM pieces), Woodlawn & Southern orange (traced along Route 51, approximate),
  Yellow Car yellow (runs beside BVT Vanport–Beaver). Lines with `poster_legacy_of` = bvt (horsecars brown, Riverview
  teal, People's grey) are earlier companies: drawn thinner beside the BVT and listed in their own legend section with
  `poster_text`. An enlarged inset of Beaver Falls–Rochester sits beside the legend (bounds `INSET` in poster.js).
  towns.csv `show_on_trolley_poster` (blank = same as show_on_poster) and `inset_label_position` (or "omit") serve this poster.
  Round 2 (Dec 2026): the earliest lines appear only in the inset, under "Earliest lines – later part of BVTC"
  (`poster_legacy_heading` on bvt); `poster_side` (west/east/...) keeps a line on one side of its neighbors (horsecars
  west of the BVT); landmarks.csv `poster_where` = inset/main, `symbol` picnic = trolley park (Junction, Morado,
  Rock Point). Green and yellow run on past the county line to the map edge (Ohio part of the Yellow Car drawn along
  the river, approximate). People's ran Rochester – St. Clair (south end of Freedom), not to the Junction. Riverview
  route redrawn from the Heritage Foundation's description; they have an old map that could make it exact.
  Round 3 (Dec 2026): the Junction is at the EAST end of today's Veterans Memorial Bridge (40.7161, -80.3001); the BVT
  ran from it down the east bank to Rochester (`bvt-ro`) and over the bridge to Bridgewater (`bvt-bv`); `bvt-rb` is the
  Rochester-Bridgewater bridge. Junction Park was just north of that bridge, the power plant next to it on the south,
  both on the east side (landmark symbols are set back from the line so they don't cover it). The horsecars used the
  same route as the BVT (a line with `poster_side` is drawn exactly beside the line it shares a route with). Rock Point
  Park was in Lawrence County. Aliquippa's dot is at the old downtown on Franklin Avenue, where the orange line starts.
  Round 4 (Dec 2026): simplified legend: main trolley lines show only `poster_text` (`poster_hide_names` = yes), and the
  "?" note is left out when no "?" appears. Earliest lines in date order (horsecars, People's, Riverview). Riverview now
  runs on past the PRR station in a ~2-mile S curve up the hill (`rvsr-hill`, approximate). Yellow Car ends at the P&LE
  station in Beaver. Bridge dates from the Heritage Foundation: Bridgewater-Rochester 1884, Sharon bridge to Junction
  Park 1888 (bridges, not trolley openings). Monaca line opened 1912.
  Round 5 (Dec 2026): Riverview redrawn from the Heritage Foundation's picture map and the street names in Warren's
  article (Milestones 26:4): 14th St, Penn, 11th St, 10th Ave, 6th St, 12th Ave in New Brighton; the Tenth Street bridge
  landed at 4th St in Beaver Falls (south of today's 10th St); then 3rd Ave and 11th St to the PRR depot. The hill S curve
  is still a sketch. Riverview start is shown as 1892 (his note said 1882, taken as a typo: company organized 1892, and he
  approved 1892 earlier). Horsecars 1885-1891. Yellow Car 42 miles.
  Round 6 (Dec 2026): French Point Street Railway (`fpsr`, light blue), Ambridge-Baden, 1905, acquired by BVT 1908. It is
  the one earliest line drawn on the large map (lines.csv `poster_where` = main; blank = enlarged map only).
- **places.csv**: named points used for segment ends and station locations.
- **towns.csv**: towns labeled on the exhibit poster (`size` large/small, `label_position`, `show_on_poster` yes/no).
- **historic-maps.csv**: scanned maps placed as north-up rectangles (south/west/north/east bounds).

### Sources and verification
Every fact row has `source` and `verified` (yes/no). **Most of the starting data was guessed by Claude** from
general knowledge and the 1895 map, and is marked `verified=no` with source "Starter guess (Claude) - needs
verification". When the user confirms or corrects a fact, update it, record their source (book, annual report,
newspaper, with page and date where possible), and set `verified=yes` only if *they* say it's confirmed.
Never mark something verified yourself. The app shows a "Research progress" box and can dash unverified lines.

## Short lines (added Dec 2026, all unverified)
- `as`: Aliquippa & Southern (J&L), today's Aliquippa & Ohio River. Mill tracks come from OSM via match_area.
- `bvrr`: Beaver Valley Railroad, the "Fifth Street" freight line from the P&LE at Bridgewater through Beaver and
  Vanport to the PRR. Built by J.N. Pew (Sun Oil), incorporated 1899, gone by 1970. OSM way 1116087396.
  Not the same company as the Beaver Valley *Traction* Co. (trolleys).
- `nsr`: North Shore Railroad, a brick-works line up Crows Run from Conway (~5 mi). 1884–1916 (start year from the
  Heritage Foundation, Dec 2026). Ousted by court in 1916.
  Route hand-drawn along the creek.
- `rbfw`: Rochester, Beaver Falls & Western Ry. Left OFF the exhibit poster (Heritage Foundation, Dec 2026: too little info). Opened Dec 1, 1890 (Pennsylvania Co.). Route unknown, possibly
  the Beaver Falls "Marginal Branch" street trackage (OSM).
- `pswr` (letter D): legend reads "Pittsburgh Crucible Steel Railroad, 1911" plus one descriptive line, as the Heritage
  Foundation asked (Dec 2026). Later names (Midland Railway 1982–2003, then Watco's Pennsylvania Southwestern) stay in
  ownership.csv but are kept off the poster with `poster_hide_names` = yes in lines.csv.
- For short lines, `poster_text` is a sentence shown under the names in the poster legend.
- Beaver & Ellwood Railroad (was letter E, Koppel–Ellwood City): dropped altogether at the Heritage Foundation's request.
- `sfb`: Smith's Ferry Branch (pink, a main-line color): north from Smiths Ferry up Little Beaver Creek (mostly in Ohio)
  to Negley, Ohio. Track from OSM way ids. 1932–1967, built by the Pittsburgh Coal Co., operated by the
  Youngstown & Southern; later a tourist line, last the Little Beaver Creek Valley RR in the 1990s (Heritage Foundation). Darlington line (`dar-2`) runs on east to New
  Galilee (hand-drawn stretch; hand-drawn segments of railroad lines are drawn on the poster too).
- `prr_sb`: abandoned south-bank line Georgetown–Shippingport (found in OSM, history unknown).
Research leads: Wayne A. Cole's books (*Ghost Rails*, *Beaver Valley Railroad Company*), *Milestones* articles at
bcpahistory.org (Railroads and Trolleys sections), ICC valuation reports, PRR/P&LE timetables.

## East side of the Beaver / Koppel (from the ICC valuation of the PY&A, Dec 2026)
- `yng` (east side) = New Brighton & New Castle Railroad (inc. 1881, Kenwood–Wampum Jct opened Aug 18, 1884)
  → Youngstown, Lawrence & Pittsburgh (1887) → Pittsburgh, Youngstown & Ashtabula RR (1887) → PY&A Ry (1906),
  run by the Pennsylvania Company. The year the PRR itself took over (1918) and the later years are guesses.
- `kop` (west side, Homewood north) is *probably* the New Castle & Beaver Valley RR (opened Oct 3, 1863). The
  identification comes from OpenStreetMap notes and is unconfirmed.
- Darlington line: chartered Mar 3, 1852, completed 1855, sold 1880, passenger trains until 1930 (Hoover, Milestones
  25:2). Hoover says the 1880 sale was to the PL&W and that the line was "at one time" the PM&C; years unresolved.
- The exhibit legend is in chronological order (`poster_order`), as the Heritage Foundation asked. Re-check the order
  if a line's first year changes. Shippingport branch: "think it was 1956".
- Decided by the Heritage Foundation (Dec 2026): show only Lincoln's Feb 14 trip, not the Feb 15 return; short lines
  were freight only. Get the visuals right first; then outside reviewers will check names and dates (the "?" marks).
- Left off the exhibit poster: the south-bank Georgetown–Shippingport line (history unknown) and minor PRR spurs.

## Known gaps / research questions (as of Dec 2026)
- Start dates for the Youngstown Line (PRR, east side of the Beaver), the Koppel Secondary, the P&W
  Connoquenessing line, the Darlington line companies, and the Ohio River Secondary (Shippingport branch).
- Exact P&LE route history around the Ohio River crossing (the 1895 map shows a Beaver station on the west bank).
- Station locations marked "Location is a rough guess" in places.csv.
- Trolleys (added Dec 2026, all unverified): routes come mainly from Milestones articles (BVT 1968 centennial
  history, Walter W. Warren's Riverview article, the "Trolley Trail" series, Patterson Heights Incline by
  Edwin R. Weeber) and are traced along today's streets, so they're approximate. Open questions: Monaca streets,
  People's Electric (St. Clair, Bolesville), Woodlawn & Southern, Central Electric and College & Grandview lines,
  the exact Riverview hilltop route, opening dates for the river line to Ambridge/Leetsdale, the Junction Park location,
  and who ran the "yellow car" before 1917.
- The 1895 map placement is a straight north-up fit and is off by up to ~2 km in places.

## Conventions
- Keep everything editable in Excel/Numbers: plain CSV and no formulas. Keep column names stable.
- The app must keep working when opened straight from disk (no server, no build tools besides Python 3's
  standard library). Leaflet is vendored in `app/vendor/`. Only the background map tiles need internet.
- Keep the UI wording plain, for museum volunteers.
