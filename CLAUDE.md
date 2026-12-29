# Reflux

Single self-contained static HTML file. Vanilla JS and CSS. No framework, no
build step, no server, no bundler, no npm dependencies at runtime.

## Hard rules

- One file. Everything ships inside reflux.html.
- No build step. The file is hand-maintained and directly deployable. Anything
  merged in from a tool that had a build step must have that step resolved
  away, not adopted.
- Reflux is for general use. No former-employer or former-tool words in any
  current file, tests, code comments, commits and PRs included. The git history
  from before v3.0.2 stays as it is and is not rewritten. reflux_words.cjs scans
  every file against fingerprints of the words; never write the words themselves.
  Contact address is jeuron@gmail.com. Copyright line is "© Gary Chan".
- Version lives in the HTML comment header and is rendered into reflux.html's
  page title from APP_VER. The two must stay in step; reflux_checks.cjs asserts
  they match. index.html carries no version.
- The vendored engine's copyright notices and licence texts stay beside it in
  reflux.html and in licences/, unaltered. reflux_checks.cjs asserts both.
- Each tool's CSS is scoped to its own `#panel-<key>` selector, never `:root`.
  The panels were separate tools originally and share custom property names.
- Any script other than the calculator script is wrapped in an IIFE and binds
  through addEventListener. Only the calculator script sits at global scope,
  because the calculator panels use inline onclick handlers.
- Theme is one `data-theme` attribute on the root element, persisted under
  `reflux-theme`. Light default. One toggle drives every panel.
- The look is a mechanic's toolbox, on both pages. Red is the box and the main
  button only, never a fault: warnings are black on yellow (`--tag`). Text straight
  on the dark liner uses `--on-liner`, not the card colours. The colour tokens, the
  icon links and the header mark are the same in both pages; reflux_checks.cjs
  asserts it. Text contrast is at least 4.5:1; reflux_view.cjs measures it.
- Adding a tab means four edits that must stay in step: the button in
  `.tab-bar`, the `id="panel-<key>"` div, the key in the `TABS` array, and a
  card on index.html linking to `reflux.html#<key>`. reflux_checks.cjs asserts
  all four agree, card order included.
- Dynamic rows in the calculator panels key on `nextId()`, never a timestamp.
  Two rows built in the same millisecond used to share an id, and the update
  helpers then edit the wrong row while the remove helpers delete both.
- Calculator inputs are kept over a refresh in `sessionStorage` under
  `reflux-inputs`, never `localStorage`: they go when the tab closes. A field with
  an id in the page is kept by itself; anything else a calculator holds goes in its
  `KEEP` entry, and rows come back through `keptRow()`, which checks every value.
  Never keep a result, Impurity Profile data or a drawn structure.
- The calculator panels build markup as strings, so every value that came from
  a text field goes through `esc()` on the way in. The Impurity Profile half
  builds its DOM with createElement and textContent; do not mix the two styles
  within a panel.
- Impurity Profile results describe one file set in one order. Anything that
  changes which files are loaded, or their order, invalidates them and must go
  through `renderAll()`, which clears them. Settings that shape the table
  (reference peak, spec limit, blanks, display) clear them too: a listener on
  `#step2` to `#step4` covers every control placed inside those sections.
  Exports read the sample list captured at calculation time, never the live
  one: taking headers from one and data from the other files every number under
  the wrong sample name, silently. Renaming a sample is deliberately exempt —
  it relabels a column, it does not move one.
- Impurity Profile limits: `overLimit()` is the only comparison. It rounds the
  result to the decimals of the limit as typed (`specText`), so keep the text and
  never rebuild it from the number: 0.10 and 0.1 are different limits.
- In the calculator panels one function works out a result and both the screen
  and the Excel export read it (`chargeResults`, `solutionResult`, `ymbSummary`,
  `convertUnits`, `evalOne`, `agiReport`). Do not calculate again inside an export.
- Never put a stand-in for a missing or invalid input. A blank product weight, a
  0 % purity or a missing density is said on screen, not replaced by a default.
- Fields built at run time end with `linkLabels()`, which ties each label to its
  field.
- The agitation power numbers (`AGI_IMP`) are measured values from the thesis
  named in the comment above them. Do not add an impeller, change a value or put
  in a default flow number (Nq) without measured data to name. The tables they
  replaced in v3.0.3 matched CheCalc's, had no source, and were up to 54 % out.

## Versions and changes

- x.y.z. Patch (z): a fix or retuning, nothing new to learn. Minor (y):
  something new Gary can do, a finished phase or module, or a visible redesign;
  patch back to 0. Major (x): only when something old stops working. Reflux
  used single numbers up to v3, so x.y.z starts at v3.0.1.
- One version per release. A release is any change to the app that reaches main.
  Docs-only and test-only work: no bump, listed in the next version's entry.
- Version places, changed in one commit: the first line of the reflux.html
  header comment, APP_VER in the calculator script, the top entry of
  CHANGELOG.md, and the version mutations in reflux_mutate.sh ("header version
  drifts", "newest changelog entry"). The commit subject ends (vX.Y.Z).
- CHANGELOG.md entry in the same commit, at the top:
  `## vX.Y.Z, dd/mm/yy HHMM hrs` (Singapore time the release commit is made),
  then one or more `- ` lines of what changed, in plain words. Change a released
  entry only to correct a fact.
- One branch per release, merged by Gary through a PR, deleted after merge.
  .github/workflows/tag-releases.yml then tags it on main. The workflow only
  adds tags; never make it move or delete one.

## Process

- Scope before building. State the plan and wait for approval before writing
  code. Do not generate a full file unprompted.
- Work from the actual current file, never a reconstruction.
- Never commit a partial build.

## Testing

All five must pass before any commit:

    node reflux_checks.cjs
    node reflux_behave.cjs
    node reflux_e2e.cjs
    node reflux_view.cjs
    ./reflux_mutate.sh

The suites take an optional file path argument. reflux_mutate.sh injects
deliberate defects and confirms each turns a suite red; a mutation that is not
caught is a gap in the tests, not a pass. Mutation results are meaningless
against a red baseline, so confirm the four suites are green first.

They see different things. reflux_behave.cjs drives the page under jsdom, which
does no layout, so every box there measures zero and no size can be asserted.
reflux_checks.cjs reads the file as text and can only confirm a rule was
written, not that it rendered. reflux_view.cjs drives headless Chrome over the
DevTools protocol and measures the boxes the browser produced, which is the
only suite that sees a layout defect leaving every rule intact. It needs a
Chrome or Edge on the machine and honours CHROME_PATH; it adds no dependency.

New functionality needs new assertions in the suites and new mutations in
reflux_mutate.sh. Extending the code without extending the tests is not done.
