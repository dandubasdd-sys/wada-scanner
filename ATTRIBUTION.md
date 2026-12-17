# Attribution

**Colours and combinations:** Sanzo Wada (1883–1967), *Haishoku Sōkan* (1933–34), published in English as
*A Dictionary of Color Combinations* by Seigensha Art.

**Dataset:** [mattdesl/dictionary-of-colour-combinations](https://github.com/mattdesl/dictionary-of-colour-combinations),
MIT licence, © 2020 Matt DesLauriers, based on data compiled and open-sourced by Dain M. Blodorn Kim
([dblodorn/sanzo-wada](https://github.com/dblodorn/sanzo-wada)). Vendored unchanged in `data/source/` with its licence.
The app recomputes each colour's Lab value from its hex with its own sRGB → CIELAB (D65) conversion.

**Fonts:** EB Garamond and Inter, SIL Open Font License, bundled through @fontsource.

**Colour difference:** CIEDE2000 as published by Sharma, Wu and Dalal (2005), implemented in `src/colour/deltaE.ts`
and tested against their 34 reference pairs.

**Prior art:** [LilGeremia/ColorDictionary](https://github.com/LilGeremia/ColorDictionary) (MIT) and
[jujupan/color_combo_picker](https://github.com/jujupan/color_combo_picker) informed the camera-matching and
"one colour away" ideas. No code was copied from either.
