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
- **Wardrobe:** add pieces one at a time, or tag pins with a garment type on a result and save them in one go.
  Back them up from **Settings → Backup**.
- **Mix and match** (Wardrobe → *Mix and match outfits*, or the menu):
  - **Ideas** lists outfits from your own clothes that form a Wada combination, best first. For each of the 348
    combinations it covers the colours with your pieces (one top, bottom, outerwear and pair of shoes, up to two
    accessories), adds a neutral top or bottom if needed, then scores the whole outfit. A striped piece can cover
    two colours. **One piece away** lists combinations you could complete by buying one piece in a colour you
    don't own yet.
  - **Build** lets you pick a piece for each slot. The score, the closest combination and any missing colour
    update as you go, and pieces you own in the missing colour are one tap away.

### Getting exact colours

1. **Mark white in the photo.** Include white paper, a white wall or a white sheet, then tap **Mark white**
   and tap it. This removes the light's colour cast: in tests a warm indoor cast went from up to ΔE 8.9
   off to under 0.3. The app warns if the white is blown out, too dark or not actually white.
2. **Avoid shine and glare.** Pins ignore blown-out pixels and warn when a spot is over-exposed.
3. **Use the magnifier.** Touch and slide on the photo to aim. Each pin's ring is the exact area it averages;
   change it with **Sample size** (small for thin stripes and accessories, large for textured knits).
4. **For the live Piece readout, calibrate first** (**Settings → Calibrate**, pointing at white paper). Where
   the phone allows it, this locks the camera's white balance so it can't drift towards the garment's own colour.

Results are a guide: screens differ from the printed book, and the dataset's colours are conversions of
printed inks.

## Develop

```sh
npm install
npm run dev            # local dev server (camera needs localhost or HTTPS)
npm test               # 74 unit tests: colour maths, CIEDE2000 reference data, Display P3, glare, white balance, matching
npm run e2e            # 12 end-to-end tests in Chrome: flows, fake camera feed, pin dragging, P3 photo, white reference, mix and match
npm run build          # GitHub Pages PWA in dist/
npm run build:artifact # claude.ai artifact build in dist-artifact/ (no service worker, no CSP meta)
```

`npm run e2e` uses the Chrome installed on your machine (Playwright's `channel: 'chrome'`), and first
runs `vite preview` on port 4173, so run `npm run build` before it.

## How matching works

1. **Capture:** the live camera takes a full-resolution still with the flash forced off (a flash in a mirror
   washes colours out), turned to match the preview if the phone returns it sideways. The preview is 4:3 and
   shows the whole frame, so what you see is what is captured.
2. **Display:** the original photo is shown as it is. Re-drawing it through a scaled canvas caused banding and
   moiré on fabric.
3. **Sampling:** the photo is read into a buffer of up to 3072 px, in Display P3 where the browser supports it.
   Many Android phones save P3 photos, and reading them as sRGB clipped vivid colours by up to ΔE 6.6. Each pin
   reads a disc (1%, 2% or 3.5% of the shorter side), drops blown pixels, applies the white reference's gains,
   converts to CIELAB (D65), trims the brightest and darkest 10% by L*, and takes the median L*, a* and b*.
4. **White reference:** gains are `g_c = max(R,G,B) / c` from the reference's linear RGB. Balancing to the brightest
   channel removes the cast without darkening the photo.
5. **Distance:** CIEDE2000 with k_L = 2, the textile convention, so folds and shading count half.
6. **Scoring:** every combination is scored by trying every one-to-one assignment of pins to its colours:
   `S = 100 × Σ fit / (colours + extra non-neutral pins)`. A fit is 1 within ΔE 10 and 0 beyond ΔE 20 at
   Relaxed (Standard 7/15, Strict 5/10). Neutral pins never count as extras. The words are 80+ Harmonious,
   50–79 Close, under 50 Off. A complete two-colour match can beat an incomplete three-colour one.

All thresholds and neutral bands are starting values, in `src/match/match.ts` and `src/colour/neutral.ts`.
Tune them after testing with real clothes in your own light.

## Where the build departs from the brief

- **Colour maths:** written by hand in `src/colour/` instead of using culori, so the exact CIEDE2000 weights
  are under test. It matches all 34 Sharma reference pairs to 4 decimal places.
- **Navigation:** a small screen stack that uses the history API (so the phone's back gesture works), not wouter.
- **Sampling:** runs on the main thread, not a Web Worker. A pin reads at most ~4000 pixels, which takes a
  few milliseconds.
- **White-balance gains:** balanced to the reference's brightest channel, not its mean (the mean darkened
  garments and made a warm cast slightly worse in tests).
- **Updates:** a new version waits for you to tap **Reload**, so a deploy never reloads the app mid-scan.
- **Neutral bands:** narrower than the brief's first draft (beige C* < 19.5, hue 60–100°; denim C* < 24).
  The draft classed Helvetia Blue, Olympic Blue, Seashell Pink and Sulpher Yellow as neutral. Now 9 of the 159
  Wada colours fall in a band: Ecru, Andover Green, Dark Tyrian Blue, Deep Violet / Plumbeous, White,
  Neutral Gray, Mineral Gray, Warm Gray and Black.

## Project layout

```text
data/source/        vendored dataset + licence
scripts/            build-data.mjs: src/data JSON, fails unless 159 colours / 348 combinations
src/colour/         sRGB ↔ Lab, CIEDE2000, neutrals, pin sampling and white balance
src/match/          combination scoring, ranking, wardrobe suggestions, outfit generator (outfits.ts)
src/store/          IndexedDB (Dexie) with a memory fallback, backup file
src/camera/         rear camera, torch, frame loop
src/screens/        camera, sample, result, colour/combination detail, browse, wardrobe, settings
src/ui/             plates, swatches, the photo stage with pins
tests/unit/         Vitest
tests/e2e/          Playwright, with fixture photos and a fake camera clip
```

See [ATTRIBUTION.md](ATTRIBUTION.md) for credits.
