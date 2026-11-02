# Muhammad Najmi — Portfolio

A responsive software engineering portfolio built with HTML, CSS, and JavaScript. No build step or installed dependencies are required.

Open `index.html`, or serve this directory with `python -m http.server 4173` and visit `http://localhost:4173`.

## Content and assets

- `index.html`: résumé-based content, project descriptions, and contact links.
- `style.css`: responsive layouts, project illustrations, and reduced-motion styles.
- `script.js`: scroll reveals, desktop project stacking, and portrait tilt.
- `assets/najmi-portrait.png`: the supplied original portrait.
- `assets/MuhammadNajmi_Resume.pdf`: downloadable résumé, with the references section removed. The original source PDF is unchanged.

Project visuals are explicitly labelled interface concepts; they are not screenshots of the actual applications. DuitDiary's illustration uses sample figures. Replace these concepts with real screenshots when available. The GitHub link leads to Najmi's profile; individual project/demo URLs have not been verified.

Kanit loads from Google Fonts, with an Arial/sans-serif fallback. The site works without JavaScript; motion is disabled for visitors who prefer reduced motion. Update internship dates and in-development status as they change.

## Checks

Run `python tests/check_site.py` (requires `pypdf`) for local asset/link, semantic markup, content, and résumé privacy checks. Run `node tests/check_browser.cjs` with Playwright available and Microsoft Edge installed for six viewport sizes, keyboard disclosures, portrait interaction, reduced motion, and the no-JavaScript fallback. These are test-only dependencies; the website needs none.
