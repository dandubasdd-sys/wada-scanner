# Wada outfit scanner: design and technical brief

Dec 17, 2026 · @Dan

## Overview

Wada Scanner (working name) is a free, open-source web app for an Android phone. It scans clothes with the camera, matches them to the 159 colours and 348 combinations in Sanzo Wada’s *A Dictionary of Color Combinations*, and scores how well an outfit fits a combination.

| Decision | Choice |
| --- | --- |
| Platform | Installable web app (PWA), works offline, hosted free on GitHub Pages |
| Licence | MIT, public GitHub repo |
| Opens to | The camera |
| Look | Japanese print: paper tones, serif type, colour plates laid out like the 1933 book |
| Colour names | English only |
| Results per scan | Best combination plus 2 runners-up |
| Score | Number plus word, e.g. 86 · Harmonious |
| Matching | Close enough counts; denim, black, white, grey and beige are neutrals |
| Wardrobe | Stored on the phone, tagged by garment type, backed up by export file |

**Goals**

- Scan an outfit three ways: in a mirror while wearing it, laid flat, or one piece at a time.
- Name the closest Wada combination, the colour that would complete it, and a 0–100 score.
- Suggest pieces the user already owns that complete a combination.
- Cost nothing, work offline, and never upload a photo.

**Not in version 1**

- Automatic clothing detection. The user taps each garment instead.
- Accounts, cloud sync or sharing.
- Exact colour measurement. Phone cameras approximate colour, so results are a guide.
- Volume 2 colours. No open dataset for them was found.
- Dark mode and Japanese colour names.

## Use cases

The user checks an outfit in three modes, plus one setup task. All three outfit modes end on the same result screen.

| Mode | When | How it reads colour | What comes back |
| --- | --- | --- | --- |
| Mirror | Dressed, before going out | Photo in a mirror. The user taps each garment, so skin, hair and the wall are never read. | Score, best combination, 2 runners-up, missing colour |
| Flat | Planning an outfit on the bed | Photo of the pieces on a plain sheet. The user taps each piece. | Same as Mirror |
| Piece | One garment, at home or in a shop | Live camera. A reticle in the centre reads the colour continuously. | Nearest Wada colour, the combinations that use it, wardrobe pieces that complete them |
| Add to wardrobe | First setup, or after buying something | Photo of one piece. The user taps 1–3 colours and picks a garment type. | A saved piece used in later suggestions |

**Every outfit result shows**

- **Score:** 0–100 plus a word: Harmonious, Close or Off.
- **Best combination:** its number, a plate of its colours, and which scanned garment matched each colour.
- **Missing colour:** the Wada colour that would complete the combination, plus wardrobe pieces in that colour.
- **Two runners-up:** shown smaller, below the best match.
- **Neutrals:** shown as neutral chips. They never lower the score.

## Design direction

Every screen should look like a page from the 1933 book: warm paper, black ink, serif numbers and flat colour plates, with no gradients or shadows.

| Token | Value | Use |
| --- | --- | --- |
| paper | #F2EBDD | Page background |
| paper-raised | #E9E0CE | Cards, bottom sheet |
| ink | #2A2622 | Body text and icons |
| ink-muted | #6F665C | Secondary text (4.7:1 on paper) |
| keyline | #CDC2AE | 1 px borders and swatch outlines |
| seal | #B8412C | Shutter, primary button and score only, like a hanko seal |
| Display type | EB Garamond 500 | Colour names, combination numbers, score |
| UI type | Inter 400 and 500; 15 px body, 13 px small | Buttons, labels, settings |
| Spacing | 8 px grid; 20 px screen margin | All layout |
| Corners | 2 px on plates; 12 px on sheets and buttons | All layout |

**Rules**

- Swatches sit on paper with a 1 px keyline, never over the photo. Every swatch shows its English name.
- Combination plates copy the book: equal-width colour blocks side by side, the number top-left in serif (“No. 214”), names in small caps under each block.
- Seal red appears only on the shutter, the primary button and the score word.
- Light theme only. The camera screen is the exception: a full-bleed viewfinder with a paper bottom sheet.
- Motion stays minimal: 150 ms fades, turned off under reduced-motion settings.

**Screens**

1. **Camera (home):** full-bleed viewfinder. A mode switch reads Mirror · Flat · Piece. Below it sit gallery import, the shutter and a wardrobe button; a menu leads to Browse and Settings. Piece mode adds a centre reticle and a live chip with the nearest colour’s name.
2. **Sample:** the frozen photo. Tapping drops numbered pins, up to 6. Each pin shows its matched colour chip. Drag moves a pin; long-press deletes it. A pin can be marked as the white reference or tagged with a garment type. A Match button leads to Result.
3. **Result,** top to bottom:
   1. The score in large serif (“86”), with the word in seal red.
   2. The best plate. Under each colour name: the matching pin number and its ΔE.
   3. A missing-colour card: swatch, name, “Completes No. 214”, and wardrobe thumbnails in that colour.
   4. A row of neutral chips.
   5. Two smaller runner-up plates with their scores.
   6. Actions: Add pieces to wardrobe, Retake.
4. **Colour detail:** large swatch, name, hex, RGB and Lab. Below: combinations that use it, ranked by how many of their other colours the user owns, then wardrobe pieces in this colour.
5. **Combination detail:** the plate, and for each colour the wardrobe pieces that match it.
6. **Wardrobe:** a grid grouped as Tops, Bottoms, Outerwear, Shoes and Accessories. Pieces can be added, edited and deleted.
7. **Add or edit piece:** photo, 1–3 colour pins, a garment-type picker and an optional name.
8. **Browse:** all 348 combinations and 159 colours. Filter by 2, 3 or 4 colours; search by name or number.
9. **Settings:** strictness (Relaxed by default, Standard, Strict), calibration, the neutrals list, backup export and import, credits and licence.

**User flow**

*Diagram: Everything branches from the camera screen (app flow · 9 screens)*

Mirror and Flat scans go through Sample to Result. Piece mode opens a colour straight away. Browse and Settings sit in the camera’s menu.

## Functional requirements

Version 1 ships all 20 requirements below. IDs are for reference in commits and tests.

| ID | Requirement | Detail |
| --- | --- | --- |
| F1 | Camera | Rear camera through getUserMedia, ideal 1920×1080. Stop the stream when the app is hidden. Torch toggle where the device supports it. |
| F2 | Photo fallback | Gallery import, plus a file input with capture for browsers that block the camera |
| F3 | Modes | Mirror, Flat and Piece. Remember the last mode used. |
| F4 | Live read | In Piece mode, sample the centre reticle at least 8 times a second. Show the nearest colour’s name and ΔE. The shutter freezes the frame and opens Colour detail. |
| F5 | Tap sampling | A pin samples a disc with a radius of 2% of the image’s shorter side. Up to 6 pins; each can be moved or deleted. |
| F6 | White reference | One optional pin per photo marks something white or grey. Its colour corrects all other pins. |
| F7 | Neutrals | Pins are classed as neutral automatically. The user can flip the class per pin. |
| F8 | Outfit matching | Rank all 348 combinations; show the best and 2 runners-up |
| F9 | Missing colour | For each shown combination, list its colours that no pin matched |
| F10 | Score | 0–100 plus Harmonious, Close or Off |
| F11 | Wardrobe | Add, edit and delete pieces. Each has a photo, a garment type, 1–3 colours and an optional name. |
| F12 | Add from result | Save tagged pins from a scan as wardrobe pieces in one step |
| F13 | Wardrobe suggestions | For each missing colour, show pieces that match it and whose type is not already in the outfit |
| F14 | Single-piece pairing | In Colour detail, rank combinations by how many of their other colours the wardrobe covers |
| F15 | Browse | Lists and detail pages for all combinations and colours, with a size filter and search |
| F16 | Calibration | White-card calibration for Piece mode, kept for 30 minutes |
| F17 | Strictness | Relaxed (default), Standard or Strict |
| F18 | Backup | Export everything to one JSON file. Import with merge or replace. |
| F19 | Install and offline | Installable to the home screen; fully working with no network after the first load |
| F20 | Persistent storage | Ask the browser for persistent storage on the first wardrobe save |

## Colour science

All matching happens in CIELAB with the CIEDE2000 difference (ΔE00). Camera pixels and Wada colours go through one shared conversion, so the two sides are comparable.

**Pipeline for each pin**

1. Read the pixels in the pin’s disc from the full-resolution capture, not the preview, in Display P3 where the browser supports it (an sRGB read clips vivid colours from wide-gamut phone photos by up to ΔE00 6.6).
2. Convert sRGB to linear RGB.
3. Multiply by the white-balance gains, if a reference exists.
4. Convert linear RGB to XYZ (D65), then to CIELAB.
5. Drop blown pixels (any channel at 253 or above), then the brightest 10% and darkest 10% by L\*, to remove glare and fold shadows.
6. Take the median of L\*, a\* and b\* separately. That is the pin’s colour.

**Wada colours**

- Source: colors.json from mattdesl/dictionary-of-colour-combinations (MIT). Each entry gives a name, a hex value and the combinations the colour belongs to.
- Those hex values come from a CMYK-to-RGB conversion of the printed book, so they approximate the inks.
- At build time, recompute Lab from each hex with the app’s own conversion and store it. Do not use the dataset’s own Lab values.

**White balance**

- **Photo modes:** if the user marks a white-reference pin, compute gains that turn it neutral. Apply them to every other pin in that photo.
- **Piece mode:** Settings → Calibrate. The user points at white paper; the app averages 30 frames and stores the gains. They expire after 30 minutes or on Reset. A small “Calibrated” badge shows while they are active.
- **No reference:** trust the camera’s own white balance and show the tip “For truer colour, tap something white.”
- Do not use grey-world auto white balance. The outfit’s own colours would skew it.

The gain for each channel c (R, G or B), from the white reference’s linear values R\_w, G\_w and B\_w:

```latex
g_c = \frac{\max(R_w, G_w, B_w)}{c_w}
```

**Distance and tolerance**

- Use ΔE00 with k\_L = 2, k\_C = 1, k\_H = 1. Halving the lightness weight is the textile convention, so folds and shading matter less.
- Each pin’s distance to all 159 colours is computed once per scan.
- A pin’s fit to a Wada colour runs from 1 (full match) down to 0 (no match):

```latex
f(\Delta E) = \min\left(1,\ \max\left(0,\ \frac{t_{off} - \Delta E}{t_{off} - t_{match}}\right)\right)
```

| Strictness | t\_match: full match at ΔE00 ≤ | t\_off: no match at ΔE00 ≥ |
| --- | --- | --- |
| Relaxed (default) | 10 | 20 |
| Standard | 7 | 15 |
| Strict | 5 | 10 |

These thresholds are starting values, to be tuned in the field test.

**Neutrals**

A pin is neutral when its colour falls in one of these bands. C\* is chroma and h is hue angle in CIELAB (D65). The bands are starting values too. They were narrowed during the build so that strong blues such as Helvetia Blue, and pale tints such as Seashell Pink, still count as colours.

| Neutral | L\* | C\* | h |
| --- | --- | --- | --- |
| Black, grey, white | Any | Under 8 | Any |
| Beige | Over 60 | 8 to 19.5 | 60° to 100° |
| Denim | 15 to 65 | 8 to 24 | 240° to 290° |

Phone cameras apply their own HDR and tone mapping, and screens differ from the printed book. The app says plainly that results are a guide.

## Matching and scoring

Every scan scores all 348 combinations and keeps the top three. The outfit’s score is the best combination’s score.

**Scoring one combination**

1. Take the scan’s pins (up to 6) and the combination’s colours (2, 3 or 4).
2. Try every one-to-one assignment of pins to combination colours. That is at most 360 assignments, so brute force is fine.
3. Keep the assignment with the highest total fit. Break ties by the lower total ΔE.
4. A combination colour with no pin, or a fit of 0, is **missing**.
5. A non-neutral pin that is unassigned, or has a fit of 0, is an **extra**. Neutral pins are never extras, but they can fill a combination colour they match, such as a Wada grey.
6. Score the combination, where fᵢ is the fit of combination colour i (0 if missing), k is the number of colours, and e is the number of extras:

```latex
S = 100 \times \frac{\sum_{i=1}^{k} f_i}{k + e}
```

| Score | Word |
| --- | --- |
| 80–100 | Harmonious |
| 50–79 | Close |
| 0–49 | Off |

**Worked examples (every pin a full match)**

| Outfit | Best combination | Result |
| --- | --- | --- |
| All 3 colours of a 3-colour combination | That combination | 100 · Harmonious |
| 2 of a 3-colour combination’s colours | That combination, third colour missing | 67 · Close |
| 3 colours, 2 of them a 2-colour combination | That combination, 1 extra | 67 · Close |
| 1 colour plus neutrals | A 2-colour combination that includes it | 50 · Close |
| Neutrals only | None | No score. Message: “All neutrals: add one colour”, plus the 3 two-colour combinations the wardrobe covers best |

**Ranking**

- Sort by score, then by the lower mean ΔE of assigned pairs, then by fewer missing colours.
- The runners-up are the next two in that order.

**Suggestions from the wardrobe**

- For each missing colour, list pieces with a colour whose fit to it is at least 0.5. Sort them by fit.
- Leave out garment types already in the outfit, except Accessories (up to 2). Untagged pins exclude no type.
- **Single piece (F14):** take the piece’s nearest Wada colour. For each combination that contains it, count how many of its other colours the wardrobe covers. Rank by that share, then by ΔE. Show the top 3, each with the pieces that fill it.

**Sketch for the matcher**

```ts
type Pin = { id: number; lab: Lab; neutral: boolean; type?: GarmentType };
type ComboResult = { comboId: number; score: number; word: 'Harmonious' | 'Close' | 'Off';
  pairs: { colourId: number; pinId?: number; deltaE?: number; fit: number }[];
  missing: number[]; extras: number[] };

// fit[p][c] is precomputed once per scan for every pin p and all 159 colours c
function scoreCombo(pins: Pin[], combo: number[], fit: number[][], dE: number[][]): ComboResult;
function rankOutfit(pins: Pin[], strictness: Strictness): ComboResult[]; // top 3
```

## Wardrobe and data model

The Wada dataset ships as static JSON built at compile time. Everything the user saves lives in IndexedDB on the phone.

**Static data**

| File | Contents |
| --- | --- |
| data/source/colors.json | The dataset file, vendored unchanged with its MIT licence |
| src/data/colours.json | 159 entries: id, name, hex, and Lab computed by the app’s own conversion |
| src/data/combos.json | 348 entries: id (1–348) and colourIds (2–4 each), derived from the source file |
| ATTRIBUTION.md | Credit to Sanzo Wada, the Seigensha edition and the dataset’s authors |

A script, scripts/build-data.ts, generates the two src/data files and fails the build if the counts are not 159 and 348.

**IndexedDB (through Dexie)**

```ts
type GarmentType = 'top' | 'bottom' | 'outerwear' | 'shoes' | 'accessory';

interface Piece {
  id: string;              // UUID
  type: GarmentType;       // indexed
  name?: string;
  photo: Blob;             // JPEG, long edge 1024 px, quality 0.8
  thumb: Blob;             // JPEG, long edge 256 px
  colours: PieceColour[];  // 1–3
  createdAt: number;
  updatedAt: number;
}

interface PieceColour {
  lab: [number, number, number]; // white-balanced, as measured
  hex: string;                   // for display only
  neutral: boolean;              // auto-classified, user can flip
}

interface Settings {
  schemaVersion: 1;
  strictness: 'relaxed' | 'standard' | 'strict';
  lastMode: 'mirror' | 'flat' | 'piece';
  neutrals: { blackGreyWhite: boolean; beige: boolean; denim: boolean };
  calibration: { gains: [number, number, number]; createdAt: number } | null;
}
```

- Store measured Lab, not matches. Fits and nearest colours are computed at query time, so changing strictness never rewrites data.
- A wardrobe of up to about 200 pieces is scored in memory. No colour index is needed.
- Dexie’s versioned schema handles migrations.

**Garment rules**

- Types: Top, Bottom, Outerwear, Shoes, Accessory.
- An outfit holds one of each type, except Accessory, which allows 2. Suggestions never break this.

**Backup file**

```json
{
  "app": "wada-scanner",
  "schemaVersion": 1,
  "exportedAt": "2026-12-17T12:00:00Z",
  "settings": {},
  "pieces": [
    { "id": "…", "type": "top", "photo": "data:image/jpeg;base64,…", "thumb": "data:image/jpeg;base64,…", "colours": [] }
  ]
}
```

- File name: wada-wardrobe-YYYY-MM-DD.json, saved through the share sheet or a download.
- Import checks schemaVersion, then asks: Merge (newer updatedAt wins per id) or Replace (confirmed twice).
- Photos are embedded as base64, so expect roughly 10–20 MB for 100 pieces.

## Technical architecture

The app is a static PWA: Vite and TypeScript, deployed to GitHub Pages, with no server and no network calls after the first load.

| Layer | Choice | Reason |
| --- | --- | --- |
| Build | Vite, TypeScript in strict mode | Fast builds, static output |
| UI | Preact with a small router (wouter) | React-style code, small bundle |
| Styling | Plain CSS with custom properties for the design tokens | No runtime cost |
| Colour maths | culori, for conversions and weighted ΔE00 | Tested, MIT licence |
| Storage | Dexie over IndexedDB | Versioned schema, stores Blobs |
| PWA | vite-plugin-pwa (Workbox) | Manifest and precaching |
| Fonts | EB Garamond and Inter via @fontsource, self-hosted | Works offline |
| Tests | Vitest for units, Playwright for end-to-end | Standard pairing |
| Hosting | GitHub Pages through GitHub Actions | Free HTTPS, which the camera requires |

Check each library’s current API when installing; this brief names them but does not pin versions.

**Camera**

- Request `getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })`.
- Live sampling uses `requestVideoFrameCallback` where available, otherwise `requestAnimationFrame` throttled to about 10 fps. Read only the centre region.
- Still capture uses `ImageCapture.takePhoto()` where supported, for full resolution. Otherwise draw the current frame to a canvas.
- Torch: check `getCapabilities().torch`, then `applyConstraints({ advanced: [{ torch: true }] })`.
- Stop all tracks when the page is hidden or the user leaves the camera screen.
- Read pixels from a canvas made with `{ colorSpace: 'srgb', willReadFrequently: true }`, so wide-gamut photos are converted to sRGB first.
- Decode gallery images with `createImageBitmap(file, { imageOrientation: 'from-image' })` so rotation is right.

**Processing**

- Decoding and pin sampling of full-resolution images run in a Web Worker, so the UI never stalls.
- Matching runs on the main thread. It is a few thousand small sums per scan.

**Project layout**

```text
wada-scanner/
  data/source/colors.json        vendored dataset + its LICENSE
  scripts/build-data.ts          builds src/data, checks 159 / 348
  src/
    app.tsx                      router, shell
    screens/                     Camera, Sample, Result, ColourDetail,
                                 ComboDetail, Wardrobe, PieceEditor,
                                 Browse, Settings
    camera/                      stream.ts, capture.ts, torch.ts
    colour/                      convert.ts, sample.ts, whiteBalance.ts,
                                 neutral.ts, deltaE.ts
    match/                       scoreCombo.ts, rankOutfit.ts, suggest.ts
    store/                       db.ts, backup.ts
    ui/                          tokens.css, Plate.tsx, Swatch.tsx, Pin.tsx
    workers/                     sampler.worker.ts
    data/                        colours.json, combos.json
  tests/unit/  tests/e2e/
  LICENSE (MIT)  ATTRIBUTION.md  README.md  BRIEF.md
```

**Browsers**

- Primary: current Chrome on Android.
- Secondary: Safari on iPadOS 17 and later, plus desktop Chrome and Safari for development.
- Safari can clear site data for web apps not added to the home screen. The persistent-storage request (F20) and the backup file (F18) cover this.

**How the parts connect**

*Diagram: Five steps from camera to result, all on the phone (architecture · capture to result)*

Settings give the sampler its white-balance gains and the matcher its strictness. The wardrobe gives the matcher pieces to suggest, and the screens save new pieces to it.

## Privacy, accessibility and performance

Photos never leave the phone, colour never carries meaning on its own, and the live colour read stays at 8 updates a second or more.

**Privacy**

- No analytics, accounts or third-party requests. Fonts, scripts and data are all self-hosted.
- Set a Content Security Policy in a meta tag: `default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; worker-src 'self' blob:`.
- The camera runs only on the camera screen.
- Photos leave the device only when the user exports a backup.
- Deleting a piece deletes its photo and thumbnail.

**Accessibility**

- Every swatch shows its name, and every score shows its word, so colour never carries meaning alone.
- Text contrast is at least 4.5:1; the design tokens meet this.
- Touch targets are at least 48 × 48 px.
- Swatches have accessible names, such as “Helvetia Blue, pin 2, delta E 4”.
- The result score is announced through an aria-live region.
- Layouts hold up at 200% system font size, and motion respects reduced-motion settings.
- Placing pins by tap is hard with a screen reader. Version 1 accepts this limit; automatic colour detection would address it later.

**Performance targets**

| Measure | Target |
| --- | --- |
| First load, mid-range Android on 4G | Interactive in under 3 s |
| Launch from home screen, offline | Under 1.5 s |
| Live colour chip in Piece mode | At least 8 updates per second |
| Sampling one pin on a 12 MP photo | Under 150 ms |
| Matching 6 pins against 348 combinations | Under 50 ms |
| JavaScript bundle, gzipped, without data or fonts | Under 150 KB |
| Colour and combination data, gzipped | Under 30 KB |

## Acceptance criteria and tests

Version 1 is done when every box below is ticked. The colour and matching tests run in CI on every push.

**Colour maths (Vitest)**

- [ ] sRGB to Lab: #FFFFFF gives L\* 100, #000000 gives L\* 0, and #777777 gives L\* ≈ 50.0, each within 0.05.
- [ ] ΔE00 matches the published Sharma, Wu and Dalal (2005) test pairs to 4 decimal places with k\_L = 1. A separate test covers k\_L = 2.
- [ ] Neutral classifier: #D8C3A5 (L\* 79.8, C\* 18.1, h 82°) is beige, and #4A5D7E (L\* 39.2, C\* 20.9, h 276°) is denim.
- [ ] A report lists which of the 159 Wada colours fall in a neutral band, for review by eye.

**Data**

- [ ] The build fails unless there are 159 colours and 348 combinations, each combination has 2–4 colours, and every id resolves.

**Matching (Vitest)**

- [ ] For every combination, an outfit of its exact colours scores 100 at Strict and ranks first or tied first.
- [ ] Removing one colour from a 3-colour combination scores 67 and names that colour as missing.
- [ ] Adding ΔE00 noise of 3 to every pin keeps the combination in the top 3 at Relaxed.
- [ ] Adding neutral pins never changes the score.
- [ ] A neutrals-only outfit returns no score and the “All neutrals” message.
- [ ] Suggestions never break the garment rules.

**End to end (Playwright, Chrome with a fake camera feed)**

- [ ] Flat flow: import a test photo of 3 known swatches, place 3 pins, and the result shows the expected combination.
- [ ] Piece flow: a fake feed of one solid Wada colour makes the live chip name that colour.
- [ ] Wardrobe: add, edit and delete work, and suggestions appear for a missing colour.
- [ ] Backup: export, clear site data, import, and the wardrobe comes back identical.
- [ ] Offline: after the first load, every screen works with the network off.

**Field test (on the phone)**

- [ ] 10 solid garments in daylight with a white reference: at least 8 give the same nearest colour across 3 captures.
- [ ] The same garments under warm indoor light, with and without a white reference. Record the ΔE shift and tune the thresholds from it.
- [ ] 5 real outfits in Mirror mode: the score and missing colour make sense to the user.
- [ ] Lighthouse on mobile: installable, accessibility at least 95, performance at least 90.

## Build order

Claude Code builds in nine milestones, colour maths first, so the riskiest logic is tested before any screen exists. Each milestone ends with its tests passing and one commit.

1. **M0 Scaffold:** Vite, TypeScript, Preact, linting, Vitest, Playwright, and a GitHub Actions deploy to Pages. Add LICENSE (MIT), ATTRIBUTION.md and BRIEF.md. Done when an empty app is live over HTTPS.
2. **M1 Colour core:** the build-data script, conversions, ΔE00, the neutral classifier, the matcher and the scorer. No UI. Done when the colour, data and matching tests pass.
3. **M2 Design system and Browse:** tokens.css, Plate, Swatch, and the Browse lists and detail pages (F15). Done when Browse looks like the book on a phone.
4. **M3 Photo flow:** gallery import, the Sample screen with pins and a white reference, and the Result screen (F2, F5–F10). Done when the Flat end-to-end test passes.
5. **M4 Live camera:** the stream, the three modes, the live chip and capture into Sample, plus torch (F1, F3, F4). Done when the Piece test passes and a real phone shows at least 8 updates a second.
6. **M5 Wardrobe:** the Dexie store, wardrobe screens, add from result, suggestions and single-piece pairing (F11–F14). Done when the wardrobe test passes.
7. **M6 Settings:** strictness, calibration, neutral toggles, backup and persistent storage (F16–F18, F20). Done when the backup test passes.
8. **M7 PWA polish:** manifest, icons, offline precache, the CSP and an accessibility pass (F19). Done when the offline test and Lighthouse targets pass.
9. **M8 Field test:** run the field tests, tune the thresholds and neutral bands, and record the final values in BRIEF.md.

**Handing off**

1. Export this doc as Markdown and save it as BRIEF.md in an empty folder.
2. Open Claude Code in that folder and paste the prompt below.

```text
Read BRIEF.md in full. It is the design and technical brief for Wada Scanner, an installable web app (PWA).

Build it milestone by milestone, in the order under "Build order". Start with M0 and M1 only.

Follow the brief's decisions. If anything is unclear, conflicts, or looks wrong, ask me before departing from it.
Write the tests listed under "Acceptance criteria and tests" for each milestone, and make them pass before moving on.
Initialise a git repo and commit once per milestone, naming the milestone and the requirement IDs it covers.

After M1, stop and show me: the test results, which of the 159 Wada colours fall in a neutral band, and any questions.
```

## Open questions and references

Six points are still open; none blocks M0 to M3.

- **Name:** Wada Scanner is a working name.
- **Dataset fields:** confirm the field names in colors.json during M1, before the build script relies on them.
- **Thresholds and neutral bands:** final values come from the field test in M8.
- **Automatic colour detection** for Flat mode, with the background ignored: a candidate for after version 1.
- **Patterned garments:** version 1 stores up to 3 colours per piece, unweighted. Weighting by area is a later decision.
- **Volume 2 colours and saved outfit history:** out of version 1.

**References**

- [mattdesl/dictionary-of-colour-combinations](https://github.com/mattdesl/dictionary-of-colour-combinations): the colour and combination data, MIT licence.
- [LilGeremia/ColorDictionary](https://github.com/LilGeremia/ColorDictionary): prior art for camera matching with CIEDE2000, white-card calibration and an on-device wardrobe. MIT licence, so code may be reused with credit.
- [jujupan/color\_combo\_picker](https://github.com/jujupan/color_combo_picker): prior art for the k\_L = 2 textile weighting, “one colour away” combinations and ignoring a background colour. No code licence was visible, so take ideas only, not code.
