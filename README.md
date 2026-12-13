# Railroads of Beaver County: Working Map

A working model of a railroad history map for the Beaver Area Heritage Foundation. It shows where the railroads
ran, when they were built, which companies owned and ran each stretch over the years, and the stations.

## Looking at the map

Double-click **`Open Map.command`**. It updates the map from the spreadsheets and opens it in your web browser.
(The first time, your Mac may ask whether to open it. Choose Open. If it says it needs to install
"command line developer tools", say yes. That's a one-time install.)

You can also just open `app/index.html` in a browser.

There are two exhibits, with tabs at the top right: **Railroads** and **Trolleys**. They are kept separate on
purpose. The Trolleys page also has a **Stories** panel: short history notes (with photos once we have them).
Click a story to jump to that year and place on the map.

On the map you can:
- **Drag the year slider** (or press ▶) to watch the railroads appear and change hands.
- **Click a line or a station** to see its history on the left.
- **Lay the 1895 map on top** to compare it with today's map.
- **Change "Color lines by"**: who ran the trains, who owned the track, who built it, or what's still in use.
- Use the **timeline** at the bottom: each bar is a stretch of track, colored by railroad over the years.
  Click anywhere on it to jump to that year.
- Click **Poster view** (top right) to see a printable 24 × 36 inch version. Try the different styles and
  "Color by" options. **Download SVG** gives a file a print shop or designer can use.

## Updating the history

All the history is in ordinary spreadsheets in the `data` folder. They open in Excel or Numbers:

| File | What's in it |
|---|---|
| `ownership.csv` | Which company owned or ran each line, from what year to what year, and the source |
| `stations.csv` | Each station: name, years, photo file name, notes, source |
| `segments.csv` | Each stretch of track and when it opened and closed |
| `companies.csv` | The railroad companies and the color each one gets on the map |
| `stories.csv` | Short history notes shown in the Stories panel |
| `lines.csv`, `places.csv` | The railroad and trolley lines (the `network` column says which exhibit), and named places |

**The easiest way to make changes is to ask Claude Code**, in plain English. For example:

> "The P&LE bought the line between Monaca and Beaver Falls in 1910. Source: P&LE annual report, 1911, page 4."
>
> "Here's a photo of the old Freedom station, photos/freedom.jpg. It was torn down in 1962."
>
> "Make the B&O dark green instead of blue."
>
> "Show me what the poster looks like in 1920 with the vintage style."

> "On the exhibit poster, make the P&LE a darker yellow and move the Sewickley label to the left."

Claude will update the spreadsheets, rebuild the map, and tell you what changed.

If you edit a spreadsheet yourself, save it as CSV, then double-click `Open Map.command` to see the change.

### About the starting data

Almost everything in here to start with is **a first guess** and still needs checking. It came from the 1895 map
and general knowledge. Each fact is marked `verified = no`. The map's **Research progress** box counts how many
have been checked. When you confirm a fact, write down where you found it in the `source` column and change
`verified` to `yes`.

## Station photos

Put photos in the `photos` folder (for example `photos/stations/freedom.jpg`) and put the file name
(`stations/freedom.jpg`) in the station's `photo` column in `stations.csv`. Or just give Claude the photo
and tell it which station it is.

## Where the track routes come from

The routes of the rail lines come from OpenStreetMap, which records active and many abandoned railroads.
The 1895 map is a scan of a county railroad map. Its exact source should be noted in `data/historic-maps.csv`.
