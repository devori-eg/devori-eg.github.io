# AR/EN switch — work state

Arabic stays the source in the HTML; English is applied at runtime. Nothing is pushed yet, so shoppers still see Arabic only.

## Done (uncommitted, in the working tree)
- `assets/i18n.js` — engine: reads `localStorage.devori_lang` (`?lang=en` also works), sets `lang=en` / `dir=ltr`, translates text nodes and the attributes `placeholder, aria-label, title, alt, content`, translates `document.title`, converts Arabic-Indic digits and «جنيه» to EGP, has regex rules for counts/prices/dates/shipping, and a MutationObserver so cart, live.js overlay, share dialog and listing re-renders get translated too. Also injects the AR/EN button into `header.stick` before `.cartlink`.
- `assets/i18n-ui.js` — `window.DVI18N_UI`, generated from `tools-i18n/ui.tsv` (358 entries).
- `assets/style.css` — `.langsw` button rules appended.
- All 960 customer pages (root, `c/`, `p/`) now end with the two script tags; cache tokens bumped.

## Next
1. `assets/i18n-data.js` → `window.DVI18N_NAMES` and `window.DVI18N_SENT`. Sources: `/tmp/names.txt` (896 unique Arabic names, from `assets/products.json`), `/tmp/fem-panel-descriptions.json` (850 Supabase rows; 922 unique descriptions incl. static `p/*.html`). Translate names descriptively; descriptions by sentence (1097 distinct sentences) so repeats stay consistent.
2. Audit: load each page in EN mode in headless Chrome, dump `body.innerText` plus untranslated attributes, list every remaining Arabic run, and add the missing entries to `ui.tsv` (regenerate `i18n-ui.js`).
3. Visual check at 390px in both languages: home, product, cart, checkout, finder, tracking; confirm the switch survives navigation and a fresh visit.
4. Push, verify live, report with screenshots.

## Rules to keep
- Prices stay EGP; no new claims, no invented dimensions.
- Arabic keeps the feminine address.
- No supplier names, no sourcing trace.
