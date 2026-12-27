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
- Changes in **Settings → Screens** show on a screen after **Apply**, or at once with **Change it while I edit**.

| Page | URL |
|---|---|
| Operator | `http://localhost:4000/` (inside the app) |
| LED wall | `/display/led-wall` |
| Stage projector | `/display/stage` |
| Singers' confidence view | `/display/confidence` |
| Phone remote | `/remote` |
| Printable event | `/print/event` |

`<operator>` is the laptop's IP, or `<computer-name>.local`, which keeps working when the IP changes (needs mDNS: macOS, Windows 10+). Both are listed in **Settings → Screens**.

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

Data (songs, screens, events) is stored as JSON in the Electron user-data folder (`%APPDATA%\SongPresentation` on Windows). `npm run server` uses `./.data`.

## OBS setup (LED wall PC)

1. Add a **Browser** source with the URL `http://<operator>:4000/display/led-wall`.
2. Width **2048**, height **1024** (match the profile).
3. Turn **off** "Shutdown source when not visible" and "Refresh browser when scene becomes active".
4. A see-through background in the screen's settings overlays lyrics on the mixer AUX video.

Give the operator laptop a DHCP reservation, or use the `.local` address. On Windows, allow the app through the firewall on first start.

## SongTreasures

Settings → SongTreasures → **Sign in to SongTreasures** → pick songbooks and languages → **Download selected**.
**Check for updates** downloads only new or changed songs.

- Downloaded texts are locked. Change a song by making **your own version** of it (below).

- Uses the church's own SongTreasures account. Imported songs MUST stay within its licence.
- API mapping lives in `server/sources/songtreasures.cjs` (API v4.0). Raw samples land in `<data>/songtreasures-raw/`.
- The Bible collection is not available through this API. Add readings as own items (below).

## Live

| Key | Action |
|---|---|
| → ↓ Space PgDn | Next verse (jumps over skipped verses) |
| ← ↑ PgUp | Previous verse |
| B or . | Blank on or off |
| Digits, Enter | Show the song with that number |
| Enter | Show the open song |
| [ / ] | Previous / next song in the songbook |
| N / P | Next / previous item in the event (an original and its version count as one) |
| L | LED looks off or on |
| / | Search |

- Search by number (`408`, `DP 408`) or by words. Polish and Norwegian letters are optional. Enter on a number shows it, Enter on words only opens it.
- A number picks the event's own version of the song, if the open event has one.
- Click a verse to skip it. **Show** puts a verse on the screens directly.
- **Notes for singers** are saved per place in the song: a note on one refrain MAY differ from the next, or be used for all of them.
- The layout follows the window width, down to 480 px, so another app can stay beside it.

## Events

An event is the list of songs for one meeting, with its date and languages. A new event starts with the default language only. **Close** in Live ends the event: the originals and the default language are used again. Add a language to choose what each screen shows.

To prepare on one computer and show on another:

1. Open the event and click **Save to file**.
2. Send the `.songevent.json` file to the person running the screens.
3. They click **Open event from a file**.

The file holds the songs, versions, medleys, notes, skipped verses, languages and LED looks. Screens stay as they are on each computer. Opening a newer file of the same event updates it. A song already on the other computer is found by its ID, or by the same title and text (ignoring spaces), so it is not added twice; its wording there is kept. Songs with the same title but different text are added as new. SongTreasures songs in the file MUST stay within the church's licence.

Setlists from version 0.8 and older become events on the first start. The old data is kept in `state.before-events.json`.

## Songs and versions

- Songs → a song → **Make your own version**: a copy to change for a feast. The original stays as it is and is used unless an event picks the version.
- A copy made by hand before versions existed MAY be moved under its original with **Make it a version of…**.
- **Add new**: paste the text, leave an empty line between verses. Without a title, the first line is used. Drag a screen to change the order. A verse that comes back is marked as the refrain. Poems, readings and announcements work the same way: an empty line starts a new screen.
- A Bible reference on the last line, like `(Obj. 19:7, 9)`, is shown smaller.

## Screens

- Settings → Screens → **Change**. The first page has the everyday choices, **Advanced settings** the rest.
- Drag the number, authors or text in the picture to resize them. Drag the yellow frame to move the text area, its corners to resize it.
- **Back to default look** restores a screen's defaults (its name is kept).

## LED looks

- Every song uses the standard look, unless you pick another in its event or in Live. The choice is remembered with the song.
- Settings → LED looks: make one, or **Open from a file**. The app ships with none. Ready ones are in [`templates/`](templates/) (`*.ledtemplate.json`). An event file already includes the looks its songs use.
- A look can carry its own fonts and a **moving scene**: an HTML file drawn behind the text, with inline CSS, SVG and scripts. It runs in a sandbox without network, so images MUST be data URLs. Leave its background transparent.
- To build one from source, make a folder like `templates/christmas-night/` and run `node templates/pack.mjs`.
- Only screens with **Show LED looks here** use them; by default the LED wall.
- The name above a poem comes from the verse note (**Who reads it**, or **Notes for singers** in Live). It stays until a later verse has another note. Numbered songs never show their notes this way.

## Song text format

Text with these markers is also accepted when pasted into the editor.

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
