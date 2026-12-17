# Side Street

Side Street is a local music discovery app for digging through new releases by Canadian and US artists. Its Listening Desk lets you start with a year and a format, tune the sound you want, and rank recommendations using artists you like or a CSV of your listening history.

The included MusicBrainz snapshot covers **69,886 release groups** from January 2024 through December 2, 2026. You can browse and rank the catalog offline. Cover images and credit links load online.

## Run it

Download the repository from **Code → Download ZIP**, extract the folder, and open **index.html** in a modern browser. Keep the files together. The app runs directly in the browser with no build step, account, API key, or package installation.

For a consistent browser storage location, you can also serve the folder locally with Python 3.

```sh
git clone https://github.com/smedlipotski/sidestreet.git
cd sidestreet
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://localhost:8000) and use the same address on future visits. Stop the local server with Ctrl+C.

## Find your first record

1. Open **Discover**. The initial selection covers 2026 albums from Canada and the USA.
2. Choose **Edit artists** and add a favorite artist. The desk shows the genres it recognized. Leave seeds empty to explore the wider catalog.
3. Adjust the four faders. The queue updates as you move them. Open **Sound profile & credits** on a release to inspect the available estimates and visit its MusicBrainz page.
4. Choose **Save** to keep a release in **My Taste**. **More like this** promotes that release in Recommended order. **Less like this** hides it from Discover. Select an active rating again in My Taste to clear it.
5. **Show more releases** adds 40 entries at a time. The match count covers the full filtered index.

## Tune the queue

| Control | Effect |
| --- | --- |
| Release year | Filters by earliest documented release year across editions. All years spans the included snapshot. |
| Artist origin | Uses the country-level area of the first credited artist. A collaboration displays its full credit. |
| Release type | Includes any selected combination of albums, EPs and singles. |
| Min. fit | Sets the minimum score out of 100. Zero also admits unscored releases. |
| Max. tags | Caps artist tagging activity. Lower values favor artists with fewer MusicBrainz tag votes. Set it to 100 to include unknown activity. |
| Experiment | Sets an experimentation target. Releases with a known estimate must fall within 25 points. |
| Energy | Sets an energy target with the same 25-point tolerance. |
| Listening history | Appears after importing likes. It blends genre affinity with the normal fit score. |

**Recommended** puts positive ratings first, then sorts by fit, known front-cover availability and release date. **Least tag activity** and **Newest first** offer alternative orderings. Reset restores the default filters and recommended ordering. You manage seed artists and imported likes separately.

## Import YouTube Music likes

In **My Taste → Import CSV**, choose a UTF-8 file up to 15 MB with artist names and song titles. Commas, semicolons and tabs work as separators. The importer recognizes headers such as `Band name`, `Artist Name`, `Song name` and `Track Title`. When multiple artist columns exist, it prefers the one with the most populated rows.

```csv
Artist,Song
Portishead,Glory Box
Radiohead,"Everything in Its Right Place"
```

Check the two column selectors and the header checkbox. Review the match count, strongest genres, duplicates and skipped rows before choosing **Use these likes**. Files containing only video IDs need artist names and titles added first.

- Each distinct artist and title pair contributes once. Incomplete rows and rows with a different column count are skipped.
- The importer looks up artist names in the local genre directory and splits recognized collaborations across matched artists. A song counts as matched when at least one artist resolves. Song titles help identify duplicates.
- The desk starts with 60% listening-history influence. Move the slider to 0% to hear what your other settings would recommend. Seed and release filters still apply at every setting.
- Choose **Replace likes** to preview a new export or **Remove profile** to clear the imported profile. Replacing a profile supersedes its previous weights.

## How fit works

The app combines artist and release genres from MusicBrainz. A small set of genre mappings supplies estimated energy and experimentation values. The base score subtracts the average distance from the two fader targets from 100. When seed artists resolve, releases must share at least one seed genre. Shared genres then contribute half the base score.

An imported profile weights genres by the number of distinct songs associated with each artist. The strongest two matching genres drive each release’s listening-history score. **From your likes** identifies shared genres on the card. Fit is a ranking heuristic based on metadata. The app performs no audio analysis, and tag activity measures community tagging rather than streams or listener counts.

## Privacy and storage

CSV parsing and ranking happen in your browser. Saved IDs, feedback, seed names, filters and a compact taste summary are stored in local storage. The summary includes counts, top artist names and weighted genres. The app does not upload your CSV or retain the full track list. Cover requests send release identifiers to the Cover Art Archive. Opening credits takes you to MusicBrainz.

Browser profiles and different local addresses can have separate storage. Clearing site data removes preferences and saves. Private browsing or restrictions on local files can limit persistence.

## Catalog and attribution

The December 2, 2026 snapshot contains 25,928 albums, 35,848 singles and 8,110 EPs. It groups editions by MusicBrainz release group. Missing dates, missing country assignments and artist areas recorded only at a finer geographic level can leave releases outside the index. Cover references exist for 57,848 groups. An unavailable cover does not prevent browsing. New catalog entries require a refreshed index.

- MusicBrainz core metadata is available under CC0. This project uses a [pinned Parquet conversion](https://huggingface.co/datasets/tompipe/musicbrainz/tree/d53607bf7d7bf4f5c98a75871218e8747d258e9a).
- Artist and release-group tags and cover references come from the [matching MusicBrainz derived and Cover Art Archive dumps](https://data.metabrainz.org/pub/musicbrainz/data/fullexport/20261202-002233/). The adapted index joins, filters and summarizes these tables and is distributed under [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/). See [MusicBrainz data licensing](https://musicbrainz.org/doc/About/Data_License).
- Album images are served by the [Cover Art Archive](https://coverartarchive.org/). Rights remain with their respective owners.

## Project files

| File | Purpose |
| --- | --- |
| `index.html` | App entry point and navigation |
| `style.css` | Responsive control panel and album layouts |
| `app.js` | Filters, ranking, saves, feedback and rendering |
| `likes.js` | CSV parsing, profile preview and genre affinity |
| `provider.js` | Release normalization and genre-to-sound mappings |
| `release-index.js` | Generated release data, artist profiles and seed directory |

## Troubleshooting

- **Empty queue** — Reset the filters, check that an origin and format are selected, then remove restrictive seeds. Set Min. fit to 0 and Max. tags to 100 to include sparse metadata.
- **Few CSV matches** — Check the first-row setting and column mapping. Ambiguous names and artists without indexed genres can remain unmatched.
- **Missing artwork** — Check connectivity. Some releases have no archived front cover.
- **Blank page after downloading** — Extract the entire ZIP and confirm that the large release index sits beside index.html.
