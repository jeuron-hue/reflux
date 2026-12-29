# Changelog

Newest first. How versions and entries work is in CLAUDE.md, "Versions and
changes". Releases up to v3 used a single number; their text is moved here from
the header comment of reflux.html, and their times are those of the commits
that set each version.

## v3.2.0, 29/12/26 0953 hrs

- What you type in the six calculators now survives a refresh. It stays in that
  browser tab only and goes when the tab is closed. Impurity Profile files and drawn
  structures are still lost on a refresh; the page says so at the bottom.
- New "Clear inputs" button in each calculator. It asks first.
- Fixed: in the Equation Builder, naming a result and then moving to the equation
  lost the cursor, so the first thing typed went nowhere.

## v3.1.1, 29/12/26 0933 hrs

Two rounding faults in the Impurity Profile. Results that change are marked
"Number changes".

- Flags change: a result is rounded to the decimals of its limit before the two are
  compared, so 0.1004 no longer fails a limit of 0.10, and 0.105 does. Type 0.10,
  not 0.1, to compare at two decimals: a result of 0.149 meets a limit of 0.1. A
  limit of 0 still flags every impurity.
- Rows change: peaks line up by how close their RRTs are. 0.954 and 0.956 used to
  land in two rows because they round to 0.95 and 0.96. Two peaks of one sample now
  always have a row each, beside their matches in the other samples.
- "RRT Group rounding" is now "RRT group width": 0.1, 0.01 or 0.001. The setting is
  the same size as before, and 0.01 is still the default.
- Number changes: Mode 2 blank subtraction had the same fault. A blank peak at 0.956
  is now taken off a sample peak at 0.954.
- Number changes: a figure that ends exactly on a half always rounds up. 0.105 to
  two decimals is 0.11; it could show as 0.10.
- "Show after positives (red)" is now "Show in red", and the peak stays in its row.
- Tests: new checks for each of these.

## v3.1.0, 29/12/26 0921 hrs

A new look: Reflux is now a mechanic's toolbox. Looks only. No calculation, setting
or export changed.

- Red box with a carry handle. The eight tools are drawers with label tape, in the
  same order as before. The open drawer has a yellow label.
- On a computer the drawers sit in two rows of four, so none is hidden. On a phone
  they are one row that slides sideways.
- Charge Amount: answers for each reagent sit side by side, with the amount to
  charge in large figures.
- Warnings are black on yellow. Red now means the box and the main buttons only.
- Larger text and clearer contrast, in both the light and the dark theme.
- The browser tab and a pinned page now show an icon, a white toolbox on red.
- Tests: new checks for text contrast on every tab in both themes, for the drawer
  layout, for the icon, and for anything running off its card on a phone.

## v3.0.3, 29/12/26 0759 hrs

Agitation Scale-up, rebuilt on measured data. The old power and flow number
tables had no source.

- Number changes: power, power per volume, and the speed at equal power per volume.
  Power numbers now come from a University of Dayton thesis (Z. Ma, 2014), named on
  the page and in the export. The old Rushton values were up to 54 % too high in
  thicker liquids, and the pitched blade about 20 to 30 %.
- Power is now right in thick liquids too: below Reynolds number 100 the old page
  could only warn that it was too low.
- Wide Hydrofoil is gone, because no measured data was found for it. Use User
  Defined with the supplier's power number.
- Flow number (Nq) is now yours to enter, for any impeller. Pumping rate, bulk
  velocity and scale of agitation show only when you do.
- D/T can be any value. The page says so when it is away from the one tested.
- User Defined starts empty instead of with example numbers.
- The Excel export has every row the screen has, with the notes and the source.
- Tests: the static checks no longer share a temporary file, so runs side by side
  cannot mix up their scripts.

## v3.0.2, 29/12/26 0706 hrs

Fixes from a review of the code and the calculations. Results that change are
marked "Number changes".

- Equation Builder. Number changes: log(x) is base 10, as the page says; it gave
  the natural log. ln(x) works. M and m are two variables. An undefined name or a
  result that is not a plain number is an error, and results clear when an input
  changes.
- Charge Amount. Number changes: the volume to charge now carries the reagent
  purity, like the weight. Amounts below 1 keep four figures (1.25 g shows as
  0.00125 kg, not 0.0013). A purity of 0 or less is refused; 0 used to count as
  100 %.
- Solution Prep. Number changes: a wt% dilution now takes the densities of the
  stock and the target. 50 to 10 % NaOH, 1000 mL, needs 145 mL of stock, not 200.
  Molarity refuses a decimal comma and stays consistent when Calculate is pressed
  twice. "Solvent Density" is now "Solution Density", which is what it always was.
- Yield. Number changes: a block with no product weight is left out of the
  cumulative figure; the mother liquor used to be counted in its place. Without
  MWs the figure is called a weight recovery. Changing a block to Yield keeps its
  other outputs. Names typed into the page can no longer run as code.
- Unit Converter: refuses temperatures below absolute zero and pressures below
  vacuum.
- Agitation Scale-up. Number changes: equal power per volume now gives equal power
  per volume in thicker liquids too. A warning shows below Reynolds number 100,
  where the tables end.
- Impurity Profile: reads decimal commas and thousands commas; both were cut off
  at the comma. Says when rows were left out, when a file holds a second signal,
  and when a blank is loaded but not used. The table clears when a reference peak,
  spec limit, blank or display setting changes. Applying a blank no longer resets
  the tolerance and the negative handling. The blank colour marks only the sample
  it belongs to. The bug report carries the current version.
- Exports: Charge Amount, Solution Prep, Unit Converter and Yield now hold the
  answers, and the Impurity Profile Excel file holds numbers as numbers. Sample
  names cannot run as formulas in a CSV. An export says so when its library did
  not load.
- The three libraries loaded from the internet are pinned to the exact files they
  were tested with; the browser refuses an altered copy.
- Every calculator field has a label that screen readers can use.
- Tests: the stand-in for the math library now behaves like the real one for log
  and ln. The scan for words that must not appear covers every file.

## v3.0.1, 26/12/26 1736 hrs

- Licences: the copyright notices and full licence texts of the Structure
  Editor's drawing engine are now in reflux.html beside the engine, and in
  `licences/`: Kekule.js 1.0.4 (MIT), Raphael 2.3.0 (MIT), and the two
  libraries inside their bundles, Hammer.js 2.0.8 (MIT) and Eve 0.5.0
  (Apache 2.0). The minified builds had dropped them. The engine itself is
  unchanged.
- Versions are now x.y.z, and the change history lives in this file instead of
  the page headers.
- A GitHub workflow tags each release listed here once it is on main.
- Tests: the check that a deep-linked tab scrolls into view now waits for the
  scroll to stop, instead of allowing it one second, and the check for
  clashing row ids no longer depends on luck. New checks cover the licences,
  this file and the tag workflow.

## v3, 07/10/26 1152 hrs

- Restyled to the Lab Book design system. Stylesheet and fonts
  only; layout, behaviour and logic unchanged.
  - Source Sans 3 for words, JetBrains Mono for numbers and
    data, ligatures off. Buttons, tabs, labels and the footer
    moved to the sans; inputs, results and tables stay mono.
  - Palette: paper and raised card grounds, steel teal-blue
    accent, slate dark theme. Control edges in a stronger
    line. Status colours (pass, watch, fail) only for status.
  - Borders instead of shadows, corners 4 to 6 px, graph
    paper on the title block only.
  - Impurity Profile table colours mapped onto the system:
    blue rows in accent, red rows and spec-exceed cells in
    fail, the reference warning in watch.
  - The vendored engine theme CSS is untouched; its pinned
    fingerprint still holds.
- Fix in the same release: the Structure Editor's atom and
  template chips are built by script, and the v2 rename to
  chem- classes missed those two places. They carried the old
  "chip" and "el" classes, matched no rule, and rendered as bare
  browser buttons. They now carry chem-chip and chem-el:
  template names in the sans, element symbols in the mono.

## v2, 26/08/26 2105 hrs

- Structure Editor added as the eighth tab, merged in from a
  standalone single-file tool that had a build step. The build
  step was resolved away, not adopted: its output is pasted in
  and its three guarantees are now assertions - version pins and
  payload fingerprints in the reflux.html header, and the two injection
  guards (no `</script`, no `</style` inside a vendored block) in
  reflux_checks.cjs.
- Changes made during the merge:
  - All prior-employer strings removed: page title, heading,
    the branded window global (now window.refluxChem) and
    every source comment naming them. The product name it
    shipped under is also gone, being a third-party trademark.
  - Engine theme CSS rescoped to #panel-chem, all 985
    selectors. Exactly one selector stays global:
    span.K-StyleSheet-Detector. The engine probes for its own
    stylesheet by injecting that span into document.body and
    reading its computed z-index; scoping it would fail the
    probe and make the engine inject an @import for an
    external theme file, breaking the offline guarantee.
  - The tool's own CSS rescoped from `:root`, `*`, `html`, `body`,
    header and footer to #panel-chem. Its four colliding
    custom properties (--bg, --border, --text, --accent) were
    dropped rather than renamed: the panel now reads the shell
    palette, and the few values with no shell equivalent are
    declared as --chem-* so a collision cannot recur.
  - Its .card and .btn classes collided with the shell's, so
    every class and id in the panel took a chem- prefix.
  - A dead engine rule carrying a "no colour set" swatch was
    removed. Three characters of its base64 payload happened to
    spell the old employer token, which the residue check
    matches case-insensitively. Removing the rule keeps that
    check strict rather than narrowing it; the tool exposes no
    colour picker, so nothing renders differently.
  - Editor construction is lazy, on first activation of the
    tab, via a MutationObserver on the panel's class. The
    composer needs a canvas, so building it eagerly throws in
    a headless DOM and costs boot time to everyone who never
    opens the tab. If the engine is absent the panel degrades
    to a message instead of throwing.
  - The composer keeps a light surface under the dark theme.
    Its toolbar glyphs are dark bitmaps baked into the engine
    theme, and a light canvas keeps what you draw identical to
    what you paste.
- Calculation logic in every other tab is unchanged.
- Fixed after the merge:
  - Impurity Profile: results and exports are invalidated
    whenever the loaded file set changes. Removing, reordering
    or re-roling a sample left the calculated table standing
    while the exports took their column headers from the live
    file list and their data from the old calculation, so
    every number was filed under the wrong sample name. It was
    silent either way, and on a reorder the column count did
    not even change. renderAll is now the one choke point all
    such changes pass through and it clears the results;
    exports additionally read the sample list captured at
    calculation time rather than the live one, so header and
    data cannot disagree. Renaming a sample deliberately does
    not invalidate: it relabels a column, it does not move one.
  - Equation Builder: variable names are substituted in one
    pass over whole identifiers. Each name used to get its own
    unanchored global regex, so a name matched inside longer
    identifiers - a variable named q turned sqrt(q) into
    `s__v0rt(__v0)`, and every single-letter name collided with
    some function. The token carried a v, so a variable named
    v rewrote the tokens already substituted. Case-insensitive
    lookup is kept, via a lowercased key map rather than a
    regex flag. The substitution is now one function, shared
    with the export path, which held a second copy.
  - Calculator panels escape user text before writing it into
    markup. Reagent names, block titles, variable names, the
    equation expression and the math.js error string all
    reached innerHTML raw, so a quote broke out of the
    attribute it sat in and an angle bracket became live
    markup. The Impurity Profile half builds its DOM through
    createElement and needed no change.
  - Every dynamic row in the calculator panels keys on a
    counter rather than a timestamp. Rows created inside the
    same millisecond shared an id, and a shared id is not
    benign: the update helpers find the first match and edit
    the wrong row, and the remove helpers filter by id and
    delete both. Outputs already carried a random component,
    which only made it unlikely; all five sites now share one
    source that cannot collide.
  - Unit Converter: wt% conversions take a solution density,
    as Solution Prep already did. wt% is grams per 100 g of
    solution and g/L is per litre, so assuming 1 g/mL made
    1 wt% read 10 g/L in every solvent, against 13.3 in
    dichloromethane and 8.7 in toluene. Volume-basis units are
    untouched.

## v1, 26/08/26 2002 hrs

- First release under the Reflux name. Merge of two previously
  separate tools into one self-contained single-file toolbox:
  - the calculator set (Charge Amount, Solution Prep, Yield
    & Mass Balance, Unit Converter, Agitation Scale-up,
    Equation Builder)
  - the Impurity Profile Calculator, now the seventh tab.
- Changes made during the merge:
  - The impurity profile half: CSS rescoped from :root to #panel-ipcal so its six
    colliding custom properties (--accent, --accent-dim,
    --bg-card, --bg-input, --border, --text-muted) no longer
    leak into the calculator panels. All profiler selectors are
    prefixed with #panel-ipcal; its bare element selectors
    (body, h2, label, input, select, button, table) would
    otherwise have bled across every tab.
  - Single theme engine. Its own toggle and its separate
    separate storage key were removed; the shell header
    toggle now drives both halves via the data-theme
    attribute on the root element. Light is the default.
  - Accent normalised to the toolbox blue. The profiler's semantic
    table colours (row-blue, row-red, spec-exceed highlight,
    RRT group border, blank-card tint) are retained, since
    table readability depends on them.
  - Typefaces consolidated to IBM Plex Sans / IBM Plex Mono;
    the two faces previously used by the profiler dropped.
  - .content widens to 1400px while the Impurity Profile tab
    is active, for the wide result table.
  - All prior-employer strings removed: copyright line,
    obfuscated string array, both mailto addresses.
  - Invisible Unicode provenance fingerprint removed from the
    profiler export watermark.
- Calculation logic in both halves is unchanged.

### Before Reflux, when the two halves were separate tools

Calculator set:

- v1 (2025-05): Initial release. Charge Amount, Solution Prep,
  Yield & Mass Balance, Unit Converter, Equation Builder.
- v2 (2026-05): Calculation logic refactored into pure functions.
  Equation Builder: explicit chaining with running scope.
  Pressure converter: three-field live sync.
  Solution Prep: Molarity sub-mode (fill 3 of 4).
  New tab: Agitation Scale-up Calculator.

Impurity profile:

- v4 (2026): Agilent GC CSV supported alongside Shimadzu LabSolutions
  ASCII, vendor auto-detected. XLSX export rebuilt on ExcelJS.
  Editable sample name/ID, per-sample spec limit, reference
  peak dropdown, sample reordering, TSV clipboard copy.
  Area% denominators fixed to use positive-corrected peaks
  only, correcting blank Area% output under Mode 2.
- v3: Contrast raised, export watermark row added.
