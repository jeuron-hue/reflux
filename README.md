# Reflux

Process chemistry toolbox. A single self-contained HTML file: six calculators,
an LC/GC impurity profile parser and an offline 2D structure editor. No build
step, no server, no install.

Open `reflux.html` in any modern browser, locally or from a share. There is
nothing to run and nothing to configure.

`index.html` is a splash page listing the eight tools, each linking straight to
its tab. It is the landing page when the repository is served over GitHub Pages;
opened from disk it works the same way, as long as it sits next to
`reflux.html`.

---

## Tools

| Tab | What it does |
|---|---|
| Charge Amount | Charge quantities from a ratio basis. wt/wt, mol/mol, vol/wt, wt/vol, vol/vol. Weight and volume to charge both carry the reagent purity. |
| Solution Prep | Prepare from solid, dilute from stock (wt% dilutions take both densities), or solve a molarity relation with any three of four terms. |
| Yield & Mass Balance | Molar yield, mass balance across splits, or both. Per-block mode selection. |
| Unit Converter | Common chemistry and engineering units. Pressure converter live-syncs kgf/cm2 gauge, mmHg absolute and hPa absolute. Concentration takes a solution density, used for wt%. |
| Agitation Scale-up | Geometric scale-up of agitated vessels. Method adapted from CheCalc, power numbers from measured data. |
| Equation Builder | User-defined variables and equations. Results chain forward, so each equation's result is available to later ones. Variable names may be any length, single letters included, and capitals count. |
| Impurity Profile | Chromatography peak table parser and impurity profile calculator. Detail below. |
| Structure Editor | Offline 2D chemical structure editor. Draw, then copy the structure into Word or PowerPoint as an image. Detail below. |

### Kept inputs

What is typed in the six calculators survives a refresh and a visit to the front
page. It is held in the browser's `sessionStorage` under `reflux-inputs`, which
belongs to one tab and goes when that tab is closed, so nothing stays behind on a
shared computer and yesterday's figures do not turn up in today's work. Two tabs
do not affect each other. A browser that reopens a closed tab brings its inputs back
with it. Only inputs are held; every result is worked out again.
**Clear inputs** empties one calculator, after asking. Results that wait for a
button (molarity, Equation Builder) wait for it again.

Impurity Profile files, its results and drawn structures are not kept.

### Impurity Profile

Reads exported peak tables and produces a grouped, cross-sample impurity table.

- **Input:** Shimadzu LabSolutions ASCII (`.txt`, `.asc`) and Agilent GC CSV.
  Vendor is auto-detected: LabSolutions exports open with `[Header]`, Agilent
  exports with `Data file:`. Multiple files load at once.
- **Peak table selection:** where a method emits several peak table sections
  (Detector A, PDA-Ch1, PDA-Ch2), the populated one is chosen by its
  `# of Peaks` count rather than by section name, because an empty section can
  precede the populated channel. An Agilent file with several signals uses the
  first one. In both cases the page says that other tables were left out.
- **Number formats:** decimal points or decimal commas, with or without
  thousands separators. A comma in the retention time column settles which one a
  file uses, since no run lasts 1,000 minutes. A row that cannot be read clearly
  is left out, and the page says how many.
- **Reference peak:** chosen per sample from a dropdown listing every peak by
  number, retention time and area. Defaults to the largest-area peak.
- **RRT grouping:** one row per impurity. The closest peaks of different samples
  join first, and a row never spans more than the chosen width (0.1, 0.01 or
  0.001). Two peaks of one sample never share a row, since the column separated
  them. A row is named by the mean RRT of its peaks. A peak that drifts by more
  than the width between samples still gets a second row; choose a wider width.
- **Blank subtraction:** off, Mode 1 (RT matching, with a tolerance), or Mode 2
  (RRT matching, which needs the blank's own reference RT). Negative or zero
  corrected areas are either eliminated or shown in red. Mode 2 matches within the
  same RRT group width.
  A blank that is loaded but not used, or a sample with no blank assigned, gives
  a warning above the table.
- **Spec flagging:** an optional Area% limit per sample highlights peaks that
  exceed it, on screen and in the XLSX export. The result is first rounded, half
  up, to the decimals the limit was typed with: 0.104 meets 0.10 and 0.105 does
  not, while 0.149 meets 0.1. A limit of 0 flags every impurity.
- **Output:** CSV, TSV, XLSX, or the whole table to clipboard as TSV for direct
  paste into a sheet.
- **Results are tied to their files and settings:** adding, removing, reordering
  or re-roling a file, or changing a reference peak, spec limit, blank or display
  setting, clears the results, and the export buttons write nothing
  until Calculate is pressed again. An export always describes the file set
  that was loaded when Calculate was pressed, so a column heading cannot end up
  above another sample's numbers.

Sample name and sample ID are editable in the app and flow through to every
export without recalculating: a rename relabels a column, it does not move one.
Column order is editable too, but reordering changes which file set the results
describe, so it clears them and Calculate has to be pressed again. The
originally parsed values are retained internally.

### Deep links

Every tab has a URL. Append the tab key as a hash and the toolbox opens on that
tool:

| Link | Opens |
|---|---|
| `reflux.html` | Charge Amount, the default tab |
| `reflux.html#charge` `#solution` `#ymb` `#units` | those calculators |
| `reflux.html#agiscale` `#equation` | those calculators |
| `reflux.html#ipcal` | Impurity Profile |
| `reflux.html#chem` | Structure Editor |

The hash is honoured on load and on `hashchange`, and switching tabs in the app
keeps the URL in step (via `replaceState`, so the back button is not flooded).
A hash is only acted on when it names a key in `TABS`, so a stale or mistyped
link opens the default tab rather than failing on a missing panel. That is what
the cards on `index.html` use, and `reflux_checks.cjs` asserts every one of
those links names a tab that still exists.

### Structure Editor

Draw a 2D structure and get it into a document. The drawing engine is built
into `reflux.html`, so this tab works with the network disconnected.

- **Atoms:** a quick **Set atom** row (C N O S P F Cl Br I) plus a custom label
  box, applied to whatever is selected. Arbitrary text becomes a labelled
  pseudo-atom, so `R`, `Ph` and `OMe` all work.
- **Bonds:** single, double, triple, wedge and hash, from the editor's bond
  tool. Rings, charges and the eraser are on the same left rail.
- **Templates:** benzene, cyclohexane, cyclopentane, cyclobutane,
  cyclopropane, naphthalene, pyridine, piperidine, furan, thiophene. Repeated
  inserts cascade rather than stacking on one another.
- **Clean up:** runs the engine's `standardize()` on each structure. This is
  not full 2D coordinate auto-layout, which the engine only does through an
  optional WebAssembly module that fetches external data files. Bundling it
  would break the offline guarantee, so it is deliberately left out.
- **Export:** **Copy image** puts a PNG on the clipboard; **PNG** and **SVG**
  download. PNG output is transparent, cropped tight to the structure and
  rendered at roughly 3x the on-screen bond length so it stays sharp when
  pasted. Select part of a drawing to export just that part; with nothing
  selected the whole drawing is used.
- If the browser refuses a clipboard write from a local file, **Copy image**
  falls back to downloading the PNG and says so.

The editor is built the first time you open the tab, not at page load. Two
consequences worth knowing: the first switch to this tab takes about half a
second, and every other tab loads at its usual speed regardless.

The drawing canvas stays light under the dark theme. Its toolbar glyphs are
dark bitmaps baked into the engine's own stylesheet and would be unreadable on
a dark ground, and a light canvas keeps what you draw identical to what you
paste.

---

## Notes on the calculations

- Area% denominators use positive corrected peaks only. Including negatives
  drives the denominator to zero or below whenever a blank over-subtracts, and
  every percentage then returns as blank.
- When a sample's corrected reference area comes out zero or negative, Area%
  vs Ref is suppressed for that sample and a warning appears under the results.
  In practice this means the blank was over-subtracted on the reference peak,
  which is what happens when a pure-solvent blank is run through Mode 2. Try
  Mode 1 instead.
- Pressure conversions treat production units (kgf/cm2) as gauge and lab units
  (mmHg, hPa) as absolute. The three fields stay in sync as any one is edited.
- wt% is a mass basis, g/L a volume basis, so converting between them needs the
  solution density. The concentration converter takes one, defaulting to
  1.0 g/mL; Solution Prep asks for the same number. It matters: 1 wt% is
  13.3 g/L in dichloromethane and 8.7 g/L in toluene, not 10 g/L. ppm and ppb
  are treated as volume-basis synonyms of mg/L and ug/L and are unaffected.
- Equation Builder substitutes variable names in one pass over whole
  identifiers, so a name can never match inside a longer identifier or inside a
  function name. Single-letter names are safe: q does not collide with sqrt,
  nor n with min. M and m are two variables. A name typed in the wrong case is
  still found, so MW finds mw, unless it could mean two variables: that is an
  error. log is base 10, ln is natural, and log(x, b) takes a base. A bare x
  between operands means multiply, unless x is itself a defined variable, in
  which case it is the variable.
- Agitation scale-up is geometric. It assumes similar vessel geometry between
  scales and will mislead if that does not hold.
- Equal power per volume solves for the speed that gives it, with the power number
  each scale really has. In turbulent flow that is close to the usual 2/3
  exponent; in thicker liquids it can be well away from it. A user-defined power
  number is taken as constant.
- Power numbers (Np) are measured values: Z. Ma, "Impeller Power Draw Across the
  Full Reynolds Number Spectrum", MS thesis, University of Dayton, 2014 (OhioLINK
  dayton1406766474), Tables 3-1 and 3-10. One impeller, baffled 0.60 m tank, liquid
  level equal to the tank diameter, Newtonian liquids. Between tabulated Reynolds
  numbers Np is read off a straight line on log axes; below Re 5 it is the laminar
  constant over Re; above Re 200,000 it is held. Against the thesis's own readings
  this is typically within 3 %, and 9 % at the worst point.
- Each impeller was tested at one D/T: HE-3 0.405, P-4 0.404, D-6 0.340, CD-6 0.374.
  The page warns when the D/T entered is more than 0.05 away.
- There is no built-in flow number (Nq): no measured set was found. Pumping rate,
  bulk velocity and scale of agitation appear only when the user enters an Nq.
- A wt% dilution goes by mass: C1 V1 d1 = C2 V2 d2. It needs the density of the
  stock and of the target solution. g/L and mol/L dilutions use C1 V1 = C2 V2 and
  give the diluent as a volume difference, which ignores any contraction on mixing.
- Yield is molar when both MWs are entered. With none it is shown as a weight
  recovery, which is a yield only where the molecule does not change. A block with
  no product weight is left out of the cumulative figure, and the summary says so.

---

## Dependencies

### Built in

The Structure Editor's engine is vendored directly into `reflux.html`:
Kekule.js 1.0.4 (the `Kekule.Editor.Composer` widget) and Raphael 2.3.0, which
enables the engine's SVG export bridge. Both are MIT-licensed, and both are
pasted in verbatim rather than fetched or built. Together with the engine's
theme stylesheet they account for roughly 2.8 MB of the file.

Each bundle carries one library of its own, so four licences apply:

| Library | Licence | Text |
|---|---|---|
| Kekule.js 1.0.4 | MIT | `licences/Kekule.js-1.0.4.txt` |
| Hammer.js 2.0.8, inside Kekule.js | MIT | `licences/Hammer.js-2.0.8.txt` |
| Raphael 2.3.0 | MIT | `licences/Raphael-2.3.0.txt` |
| Eve 0.5.0, inside Raphael | Apache 2.0 | `licences/Eve-0.5.0.txt` |

The texts are the projects' own files at those versions, unaltered. The
minified builds drop their copyright notices, so the notices and the same
texts also sit in `reflux.html`, in the comment directly above the engine.
`reflux_checks.cjs` fails if any notice or text is missing from either place.

This tool arrived with a build script that fetched both libraries from npm and
inlined them. That step has been resolved away, not adopted. What it used to
guarantee is now asserted instead: the version pins and a SHA-256 for each
payload live in the HTML comment header, and `reflux_checks.cjs` recomputes and
compares them, so the payloads cannot drift unnoticed. The two injection guards
the build script applied (no `</script` inside an inlined script, no `</style`
inside an inlined stylesheet) are assertions in the same place.

To move to a newer engine version, fetch the replacement, paste it in, and
update the version and fingerprint in the header, and the licence texts in both
places. There is no build to run.

### From CDN

Three libraries load from CDN at page open:

| Library | Used for |
|---|---|
| ExcelJS 4.4.0 | Impurity Profile XLSX export (wrapped header rows, sensible column widths) |
| SheetJS 0.20.3 | Calculator Excel exports |
| math.js 12.4.1 | Equation Builder expression evaluation |

Each is pinned to the exact file by a SHA-512 fingerprint in its script tag, so the
browser refuses a copy that has been altered. To change a version, change the
address and the fingerprint together, in the page and in `reflux_checks.cjs`.

Everything else runs offline, the Structure Editor included. Losing CDN access disables the exports and the Equation Builder, and both say so
when used; all other calculation, and all of the Structure Editor, continues to
work. If the tool needs to run on a network that blocks CDNs, these three
libraries have to be inlined the way the structure engine already is, which is a
separate job.

---

## Structure

Two pages. `index.html` is the splash page: one stylesheet, one script in an
IIFE, no inline handlers, and no dependency on `reflux.html` beyond the links.
It shares the toolbox palette, typefaces, icon and theme key deliberately, so a
theme chosen on either page is the one the other opens with.

Both pages are drawn as a mechanic's toolbox: a red box, one drawer per tool with
its name on label tape, and a dark liner inside that the cards lie on. Red is the
box and the main buttons only. A warning is black on yellow, and yellow also marks
the open drawer and the chosen mode. The icon is a PNG and an SVG written into the
head of each page, so there is no image file to go missing.

`reflux.html` is the toolbox itself: three authored scripts, plus two vendored
engine blocks.

- The calculator script runs at global scope, because the calculator panels use
  inline `onclick` handlers that need to resolve there.
- The Impurity Profile script is fully enclosed in an IIFE and binds through
  `addEventListener`, so its internals never reach the global namespace.
- The Structure Editor script is likewise an IIFE binding through
  `addEventListener`. It exposes exactly one global, `window.refluxChem`, as a
  scripting and test hook.
- The two vendored blocks (`chem-lib-raphael`, `chem-lib-kekule`) are
  third-party UMD bundles and necessarily run at global scope, as the three CDN
  libraries already do.

The panels were separate tools before being merged and their CSS was written
independently. The profiler's variables and selectors are therefore scoped to
`#panel-ipcal` rather than `:root`. Six custom property names are shared
between the halves (`--accent`, `--accent-dim`, `--bg-card`, `--bg-input`,
`--border`, `--text-muted`) and the profiler also styles bare element selectors
(`body`, `h2`, `label`, `input`, `select`, `button`, `table`), all of which
would otherwise bleed across every tab. Keep that scoping in place when editing.

The Structure Editor's CSS is scoped the same way, to `#panel-chem`. It styled
`:root`, `*`, `html`, `body`, `header` and `footer` as a standalone page, and
its `.card` and `.btn` classes collided with the shell's, so every class and id
in that panel carries a `chem-` prefix. Its four colliding custom properties
were dropped rather than renamed: the panel reads the shell palette, and the
few values with no shell equivalent are declared as `--chem-*`.

The vendored engine stylesheet is scoped to `#panel-chem` too, across all 985
of its selectors, with exactly one deliberate exception:
`span.K-StyleSheet-Detector` stays global. The engine checks whether its own
stylesheet loaded by injecting that span into `document.body` and reading its
computed `z-index`. Scoping it would fail that check and make the engine inject
an `@import` for an external theme file, which would break the offline
guarantee. `reflux_checks.cjs` asserts that this is the only unscoped selector.

Theme is a single `data-theme` attribute on the root element, persisted in
`localStorage` under `reflux-theme`. Light is the default. One toggle drives
every panel.

The version is in the HTML comment header and, from `APP_VER`, in the title at
the top of the page. `CHANGELOG.md` holds the change history. When a change to
it reaches `main`, `.github/workflows/tag-releases.yml` adds a `vX.Y.Z` tag for
each release listed there that has none. It only adds tags, never moves or
deletes one. The older v1, v2 and v3 are not tagged.

---

## Tests

Four suites. All must pass before the file is considered shippable.

```
npm install jsdom
node reflux_checks.cjs  # static: residue, structure, scoping, syntax, wiring
node reflux_behave.cjs  # behavioural: tabs, panels, theme, exposed handlers
node reflux_e2e.cjs     # end to end: parses fixtures, checks computed values
node reflux_view.cjs    # rendered: measures real boxes in headless Chrome
./reflux_mutate.sh      # mutation: confirms the suites actually bite
```

The first three run on Node with jsdom. `reflux_view.cjs` does not: it drives a
headless Chrome or Edge over the DevTools protocol and measures the boxes the
browser actually produced. It needs a Chrome or Edge on the machine and honours
`CHROME_PATH`, but adds no dependency.

The three see different things, and the difference is the point.
`reflux_checks.cjs` reads the file as text, so it can confirm a rule was
written but not that it rendered. `reflux_behave.cjs` drives the page under
jsdom, which does no layout, so every box there measures zero and no size can
be asserted. `reflux_view.cjs` is the only one that catches a layout defect
that leaves every rule intact. It also measures the contrast of the text on every
tab, in both themes, against what is really behind it.

`reflux_e2e.cjs` builds LabSolutions-shaped fixtures in memory, drives the real
file input, and checks computed RRT and Area% values against hand arithmetic.
It also runs the Mode 2 over-subtraction case, where a blank larger than the
sample drives the corrected reference area negative, since that is the
condition under which Area% output previously came back blank.

`reflux_e2e.cjs` also holds the file-set staleness case: it calculates over
three samples, exports, and then removes and reorders a sample to confirm the
results and every export path go quiet until Calculate is pressed again. It
asserts the invariant the old defect broke, that every exported row is the
width of its header row, and that a rename still leaves the results standing.

`reflux_mutate.sh` injects two hundred and fifteen deliberate defects and
confirms each one turns a suite red. Some of them mutate the files around
`reflux.html` instead (`index.html`, `.gitattributes`, `licences/`,
`CHANGELOG.md` and the tag workflow), so the cross-file assertions are proven
rather than assumed. A mutation that is not caught is a gap in the tests, not a
pass. A mutation whose target string no longer exists is also a gap, because it
has silently stopped testing anything, so it is reported as `STALE` and fails
the run. Note that mutation results only mean anything against a green baseline;
run the four suites first.

`reflux_behave.cjs` and `reflux_e2e.cjs` strip the two vendored engine blocks
before loading the file, exactly as they already strip the CDN script tags. The
engine is 2.7 MB of third-party code they do not test, and its editor needs a
real canvas that jsdom does not provide. Stripping it also exercises the
Structure Editor's engine-absent path, which must degrade to a message rather
than throw.

`reflux_behave.cjs` stands in for math.js and SheetJS, and `reflux_e2e.cjs` for
ExcelJS, so neither needs the network. The math.js stand-in keeps the two traits
that matter here: its log is the natural log, and it has no ln.

`reflux_words.cjs` is not a suite. It holds the scan for words that must not
appear in the repository, and two of the suites use it.

What this does not cover: structure rendering and PNG/SVG export cannot run
under jsdom, so they are not asserted here. Those paths were verified in
Chromium by hand. If they need locking down, that means a browser-driven suite,
not another jsdom assertion.

---

## Editing

- Work from the current file, never a reconstruction.
- Keep the profiler and structure-editor CSS scoped, and both scripts inside
  their IIFEs.
- The vendored engine blocks are not hand-edited. To change them, replace the
  payload and update its fingerprint in the header comment.
- Adding a tab means four edits that must stay in step: the button in
  `.tab-bar`, the `id="panel-<key>"` div, the key in the `TABS` array, and a
  card on `index.html` linking to `reflux.html#<key>`. The static checker
  verifies all four agree, including the card order.
- Impurity Profile results describe one file set in one order. Anything that
  changes which files are loaded, or their order, must invalidate them through
  `renderAll()`, settings through the listener on Steps 2 to 4, and the exports
  must keep reading the sample list captured at calculation time.
- Run all four suites plus the mutation script before committing.

---

© Gary Chan

Bug reports: jeuron@gmail.com. Attach screenshots of inputs and output, and for
Impurity Profile issues attach the input files and the exported output so the
result can be reproduced.
