# 0018. Dashboard design, Times New Roman, 3D views and the evidence page

- Status: accepted
- Date: 2026-12-17

## Context
After the first release on GitHub Pages, Bekzod asked for a different look: a white design with
blue buttons, set in Times New Roman, laid out like an admin dashboard he had seen on
bootstrapmade.com; 3D animations or graphs where they suit the results, a 3D map of Uzbekistan
in different colours and a 3D model of the crop (a cotton boll, ADR 0019); a page that says what information is still needed to
show that the research matters; better Uzbek names for technical terms. He also reported that
choosing another model on the Model comparison page seemed to do nothing, and that the Style
guide said some files could not be loaded.

The app may become commercial (ADR 0007), so the dashboard could be a style reference only: no
template code, markup, icons or images are copied.

## Decision
- **Look.** White cards on a very light blue page (`--bg`), navy headings, one blue accent for
  buttons, links, the active menu item and focus (`web/src/styles/tokens.css`). Cards use a
  "Title | qualifier" heading; stat cards have a round tinted icon disc; navigation is a sidebar
  grouped into Analysis and Reference. Everything is our own React and Tailwind code with our own
  line icons (`web/src/components/ui/Icon.tsx`). The crop colour (`--crop`) is decoration only
  (logo, 3D cotton boll); ADR 0012's model colours are unchanged.
- **Typeface.** Times New Roman for all text, with Liberation Serif and Tinos (same metrics) as
  fallbacks; IBM Plex Mono for code. These serif faces draw the Uzbek marks U+02BB and U+02BC at
  a normal width, so ADR 0013's apostrophe font was removed. The type scale is one step larger
  than before because a serif with a small x-height reads smaller.
- **3D views.** three.js (WebGL 2) draws: a decorative cotton boll on the Overview (labelled as an
  illustration, not data); Uzbekistan's regions as blocks on the Overview (height = production in
  the latest year, colour = region identity only, with a ranked list as the legend) and in the
  Data explorer (height and colour both show the selected value; a flat 2D map is one click away);
  on the Model comparison page the held-out errors by region and year as bars (the 2D heatmap
  stays the default) and the skill of every model under the three schemes as a bar landscape
  with a table toggle. Rules for every view:
  - each has a 2D twin that is shown when WebGL 2 is missing, when only a software renderer is
    available (SwiftShader, llvmpipe, WARP and the like) or when the scene fails, and the values
    are always available as text, a list or a table; the canvas is an image with a description;
    where 3D cannot run, the 2D/3D switches are hidden and the texts describe the flat view;
  - the camera fits the content to the canvas at any size, leaving room for the HTML labels and
    the buttons; labels that would overlap are hidden (the tooltip and table still name them);
  - rendering is on demand and pauses off screen; the mouse wheel scrolls the page (no zoom); on
    touch screens a drag scrolls the page and the Rotate button turns the view; with reduced
    motion nothing animates;
  - (added 2026-12-21) each view has exactly one frame loop (`web/src/three/frameloop.ts`, with
    unit tests); decoration and auto-rotation draw at 30 frames a second, drags and tweens at
    the display rate; drawing is capped at 1.5 device pixels per CSS pixel and drops a quarter
    step at a time, down to 1, when the browser delivers fewer than 25 frames a second; the map's
    shadows are redrawn only when blocks move; auto-rotation between azimuth limits swings back
    and forth;
  - figures, colours and heights come from the artifacts, as everywhere else (ADR 0013).
- **Region colours.** Fourteen distinct hues (`regionColors` in `web/src/design/tokens.ts`) are
  used only to tell regions apart in the 3D map, always next to name labels and a ranked list,
  never to encode a value.
- **Size.** three.js is its own `three` chunk, downloaded only by pages with a 3D view.
  `npm run size` gives it a 160 kB gzip budget and fails if it ever enters the first-load
  JavaScript (ADR 0016).
- **Evidence page** (`/evidence`). The case for relevance is split into three claims (cotton
  matters to Uzbekistan, the weather hazard is real, its effect on yields can be measured); each
  piece of evidence has a status (available, partly, missing), a priority, why it matters, what it
  would show, who holds it and what the project has now. Figures in these sentences come from
  `overview.json`. The list mirrors `docs/DATA_GAPS.md`.
- **Model comparison.** The chosen model is kept in the URL (`?m=`), shown in a summary card,
  highlighted in every chart on the page, and can be picked from the list or by clicking its row
  in the 3D landscape; the pre-registered one-SE choice keeps its "rule's pick" badge.
- **Style guide.** The "could not be loaded" text was the error-state sample, not a failure. The
  samples now sit in frames tagged "Sample" with a note that nothing on the page failed.
- **Uzbek terms.** Chosen as recorded in `docs/GLOSSARY_UZ.md` (for example qism for a fold,
  EKKU for OLS, standart chetlanish for standard deviation).

## Consequences
The first visit downloads the same JavaScript as before; a page with a 3D view downloads about
145 kB gzip more, once, and only when that page opens. Browsers without WebGL 2, browsers that
only have a software renderer, and the automated tests in jsdom get the 2D views. Software
rendering was ruled out after the first CI run on PR #3: in headless Chrome the scenes compiled
and drew on SwiftShader and blocked the main thread for 1.3 to 1.6 s per page, enough for a page
heading to miss its 5 s test window on a busy runner; with the 2D views the longest task was
about 85 ms. To look at the 3D views in such a browser (screenshots, checks), set
`localStorage["acl.webgl"] = "force"` before the page loads (`web/src/three/support.ts`). Fonts
are no longer bundled for text, so the look depends on Times New Roman or a metric twin being
installed, which is the case on Windows, macOS and most Linux desktops. A new 3D view must ship
with its 2D twin and pass the same rules.

Before the frame-loop fix of 2026-12-21, a redraw requested from inside a frame (the camera
controls do this on every move) started a second loop. The loops then doubled every frame, so
pressing Rotate on the map, or dragging the cotton boll, froze the browser within seconds
(headless Chrome: 236 draws per frame and 2.9 s per frame six seconds after Rotate; now 1 draw
per frame).
