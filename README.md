# Wada Scanner

Scan an outfit with your phone and match it to the 159 colours and 348 combinations in Sanzo Wada's
*A Dictionary of Color Combinations* (1933). It names the closest combination, the colour that would
complete it, and scores the outfit from 0 to 100. It also keeps a wardrobe on your phone, so it can
suggest pieces you already own.

Free and open source (MIT). It works offline and never uploads a photo. The full design and technical
brief is in [BRIEF.md](BRIEF.md).

## Put it on your phone (GitHub Pages, free)

1. Create a new **public** repository on GitHub, for example `wada-scanner`.
2. Push this folder to it:
   ```sh
   git remote add origin https://github.com/<you>/wada-scanner.git
   git push -u origin main
   ```
3. On GitHub, open the repository's **Settings → Pages**, and under **Build and deployment → Source** choose
   **GitHub Actions**. The included workflow tests, builds and deploys on every push to `main`.
4. When the Actions run finishes, open `https://<you>.github.io/wada-scanner/` in Chrome on Android.
   Then tap **⋮ → Install app** (or **Add to Home screen**).

This version has the live camera, so Piece mode reads colour continuously. It works offline after the
first load and saves backups as files.

## How to use it

- **Mirror:** photograph yourself in a mirror, then tap each garment. Skip skin, hair and the background.
- **Flat:** lay the outfit on a plain sheet, photograph it, then tap each piece.
- **Piece:** point the circle at one garment, or photograph it, to see its Wada colour and what pairs with it.
- **Truer colour:** tap **Mark something white** and then a white wall or sheet in the photo. For Piece mode,
  use **Settings → Calibrate**, which lasts 30 minutes.
- **Wardrobe:** add pieces one at a time, or tag pins with a garment type on a result and save them in one go.
  Back them up from **Settings → Backup**.

Results are a guide: phone cameras approximate colour, and screens differ from the printed book.

## Develop

```sh
npm install
npm run dev            # local dev server (camera needs localhost or HTTPS)
npm test               # 57 unit tests: colour maths, CIEDE2000 reference data, matching, wardrobe rules
npm run e2e            # 8 end-to-end tests in Chrome, including a fake camera feed
npm run build          # GitHub Pages PWA in dist/
npm run build:artifact # claude.ai artifact build in dist-artifact/ (no service worker, no CSP meta)
```

`npm run e2e` uses the Chrome installed on your machine (Playwright's `channel: 'chrome'`), and first
runs `vite preview` on port 4173, so run `npm run build` before it.

## How matching works

1. Each pin samples a disc of 2% of the photo's shorter side. The pixels go from sRGB to linear RGB, get
   white-balance gains if there is a white reference, become CIELAB (D65), lose the brightest and darkest
   10% by L*, and the median L*, a* and b* is the pin's colour.
2. Distances use CIEDE2000 with k_L = 2, the textile convention, so folds and shading count half.
3. Every combination is scored by trying every one-to-one assignment of pins to its colours:
   `S = 100 × Σ fit / (colours + extra non-neutral pins)`. A fit is 1 within ΔE 10 and 0 beyond ΔE 20 at
   Relaxed (Standard 7/15, Strict 5/10).
4. Neutral pins (black, grey, white, beige, denim) never count as extras, but can fill a combination colour.
   An outfit of neutrals alone gets no score.
5. The words are 80+ Harmonious, 50–79 Close, and under 50 Off. A complete two-colour match can beat an
   incomplete three-colour one: that is intended.

All thresholds and neutral bands are starting values, in `src/match/match.ts` and `src/colour/neutral.ts`.
Tune them after testing with real clothes in your own light.

## Where the build departs from the brief

- **Colour maths:** written by hand in `src/colour/` instead of using culori, so the exact CIEDE2000 weights
  are under test. It matches all 34 Sharma reference pairs to 4 decimal places.
- **Navigation:** a small screen stack that uses the history API (so the phone's back gesture works), not wouter.
- **Sampling:** runs on the main thread, not a Web Worker. Photos are capped at 2048 px and a pin reads at
  most ~4000 pixels, which takes a few milliseconds.
- **Neutral bands:** narrower than the brief's first draft (beige C* < 19.5, hue 60–100°; denim C* < 24).
  The draft classed Helvetia Blue, Olympic Blue, Seashell Pink and Sulpher Yellow as neutral. Now 9 of the 159
  Wada colours fall in a band: Ecru, Andover Green, Dark Tyrian Blue, Deep Violet / Plumbeous, White,
  Neutral Gray, Mineral Gray, Warm Gray and Black.

## Project layout

```text
data/source/        vendored dataset + licence
scripts/            build-data.mjs: src/data JSON, fails unless 159 colours / 348 combinations
src/colour/         sRGB ↔ Lab, CIEDE2000, neutrals, pin sampling and white balance
src/match/          combination scoring, ranking, wardrobe suggestions
src/store/          IndexedDB (Dexie) with a memory fallback, backup file
src/camera/         rear camera, torch, frame loop
src/screens/        camera, sample, result, colour/combination detail, browse, wardrobe, settings
src/ui/             plates, swatches, the photo stage with pins
tests/unit/         Vitest
tests/e2e/          Playwright, with fixture photos and a fake camera clip
```

See [ATTRIBUTION.md](ATTRIBUTION.md) for credits.
