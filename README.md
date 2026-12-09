# SongPresentation

[![Release](https://github.com/eliassk/SongPresentation/actions/workflows/release.yml/badge.svg)](https://github.com/eliassk/SongPresentation/actions/workflows/release.yml)
[![Latest version](https://img.shields.io/github/v/release/eliassk/SongPresentation)](https://github.com/eliassk/SongPresentation/releases/latest)

Operator app for church services. It shows song lyrics on LAN displays: a **bilingual** LED wall (e.g. Polish | Norwegian, 2048×1024), a single-language stage projector, and a **confidence view** for singers.

## Install

Download the latest installer from [Releases](https://github.com/eliassk/SongPresentation/releases/latest):

- **Windows**: `SongPresentation-Setup-<version>.exe`
- **macOS**: `SongPresentation-<version>.dmg` (or `-arm64.dmg` for Apple silicon)

The app checks for a new version at start and every 4 hours. It asks before downloading, and again before restarting. If you choose **Later**, the update installs when you quit the app.

## How it works

- Electron starts a local server on port **4000** (`0.0.0.0`, reachable on the LAN).
- The operator UI, every display and the phone remote are web pages served by that server and kept in sync over WebSocket (`/ws`).
- A display is a **profile**: resolution, languages, text area, layout, fonts, colours. Open it at `http://<operator>:4000/display/<profile-id>`.
- Edits in the **Displays** tab go live on all screens immediately.

| Page | URL |
|---|---|
| Operator | `http://localhost:4000/` (inside the app) |
| LED wall | `/display/led-wall` |
| Stage projector | `/display/stage` |
| Singers' confidence view | `/display/confidence` |
| Phone remote | `/remote` |
| Printable setlist | `/print/setlist` |

`<operator>` is the laptop's IP, or `<computer-name>.local`, which keeps working when the IP changes (needs mDNS: macOS, Windows 10+). Both are listed in the Displays tab.

## Run and build

```bash
npm install
npm run dev        # rebuilds UI on change + starts Electron (Cmd/Ctrl+R after edits)
npm run server     # server only, no Electron (open http://localhost:4000)
npm run dist:win   # Windows installer → release/
npm run dist:mac   # macOS dmg → release/
```

## Releasing a new version

1. Bump the version: `npm version patch` (or `minor` / `major`). This commits and creates the tag `vX.Y.Z`.
2. Push the commit and the tag: `git push --follow-tags`.
3. The **Release** workflow builds the Windows and macOS installers and publishes them as a GitHub Release.
4. Running apps see the new version on their next check.

The tag MUST match `version` in `package.json`, otherwise the workflow stops.

macOS only installs signed and notarized updates. Set these repository secrets (Settings → Secrets and variables → Actions):

| Secret | Value |
|---|---|
| `MAC_CERT_P12_BASE64` | Developer ID Application certificate, exported as `.p12`, then `base64 -i cert.p12` |
| `MAC_CERT_PASSWORD` | Password of that `.p12` |
| `APPLE_ID` | Apple ID email of the developer account |
| `APPLE_APP_SPECIFIC_PASSWORD` | App-specific password from appleid.apple.com |
| `APPLE_TEAM_ID` | Team ID (`Q9SMQCVNWJ`) |

Windows builds are unsigned. Windows SmartScreen may warn on first install; updates still install.

Data (songs, profiles, setlists) is stored as JSON in the Electron user-data folder (`%APPDATA%\SongPresentation` on Windows). `npm run server` uses `./.data`.

## OBS setup (LED wall PC)

1. Add a **Browser** source with the URL `http://<operator>:4000/display/led-wall`.
2. Width **2048**, height **1024** (match the profile).
3. Turn **off** "Shutdown source when not visible" and "Refresh browser when scene becomes active".
4. A `Transparent` background in the profile overlays lyrics on the mixer AUX video.

Give the operator laptop a DHCP reservation, or use the `.local` address. On Windows, allow the app through the firewall on first start.

## SongTreasures

Songs tab → **Sign in to SongTreasures** → pick collections and languages → **Import selected**.
**Check for updates** re-checks imported collections and downloads only new or changed songs.

- Uses the church's own SongTreasures account. Imported songs MUST stay within its licence.
- API mapping lives in `server/sources/songtreasures.cjs` (API v4.0). Raw samples land in `<data>/songtreasures-raw/`.
- The Bible collection is not available through this API. Add readings as slides (below).

## Operating

| Key (Live tab) | Action |
|---|---|
| → ↓ Space PgDn | Next verse (skips disabled verses) |
| ← ↑ PgUp | Previous verse |
| B or . | Blank toggle |
| Digits, Enter | Jump to song number in the current collection |
| Enter | Show the selected song |
| [ / ] | Previous / next song in collection |
| N / P | Next / previous song in setlist |
| / | Search all collections |

- Click a verse to skip it. ▶ shows a verse directly.
- **Screens follow selection** makes a click in the list go live immediately.
- Language buttons per display: click = only that language, Shift-click = add or remove a column.
- Setlists: name, save, load, start new, print for musicians.
- **L** switches the screens between the song's template and the standard one.

## Displays tab

- Drag the song number, credits or lyrics in the preview to resize. Drag the text-area label to move it, its corners to resize.
- **Text area** keeps text off the lower part of the LED wall (default: upper 60%).
- **Reset layout** restores a profile's defaults (name is kept).

## Events: prepare on one computer, show on another

1. Build a setlist in the Live tab, name it, and click **Export event**.
2. Send the `.songevent.json` file to the person running the screens.
3. They click **Import event** in their Live tab.

The file holds the songs, medleys, notes, skipped verses, sung languages and LED templates. Displays stay as they are on each computer. Importing a newer file of the same event updates its setlist. A song already on the other computer is found by its ID, or by the same title and text (ignoring spaces), so it is not added twice; its wording there is kept. Songs with the same title but different text are added as new. Both computers MUST run a version with this feature. SongTreasures songs in the file MUST stay within the church's licence.

## LED templates and poems

- Every song uses the standard template. Other templates are files: **LED templates → Import template**. The app ships with none. Ready ones are in [`templates/`](templates/) (`*.ledtemplate.json`).
- Edit a template in the app, then **Export** it to share it. An event file already includes the templates its songs use.
- A template can carry its own fonts and a **scene**: an HTML file drawn behind the text, with inline CSS, SVG and scripts. It runs in a sandbox without network, so images MUST be data URLs. Leave its background transparent.
- To build one from source, make a folder like `templates/christmas-night/` and run `node templates/pack.mjs`.
- Pick a template for a song in the Live or Songs tab. It is remembered and returns each time the song is shown. Only displays with **Show LED templates on this display** (Displays → Screen) use it; by default the LED wall.
- Songs tab → **New poem**: paste the text, an empty line starts a new screen.
- The name above a poem comes from the verse note (**Who reads it**, or **Annotate** in the Live tab). It stays until a later verse has another note. Numbered songs never show their notes this way.

## Slides (announcements, Bible readings)

Songs tab → **New announcement** or **New Bible reading**. Slides are songs without a number: the title (e.g. `Jan 3:16`) shows in the header, and each `[1]`, `[2]`… is one screen. Add them to a setlist like any song.

## Song text format

```
[1]
First verse line
Second line

[c]
Chorus line

[2]
...

[c]
```

A repeated `[c]` on its own repeats the chorus. Keys line up across languages.
