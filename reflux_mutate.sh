#!/bin/bash
# Injects deliberate defects and confirms each one turns a suite red.
# A mutation that is not caught is a gap in the tests, not a pass. A mutation
# whose target string no longer exists is also a gap: it has silently stopped
# testing anything, so it counts as a failure rather than being skipped.
SRC="${1:-reflux.html}"
pass=0; fail=0; stale=0
# The whole run takes about three minutes. To split it, copy the repository once
# per part and give each copy SHARDS=4 and its own SHARD=0 to 3: the companion-file
# mutations edit files in place, so two parts must never share a folder.
turn=0
mine(){ turn=$((turn+1)); [ $((turn % ${SHARDS:-1})) -eq "${SHARD:-0}" ]; }
run(){ # name, old, new, suite
  mine || return 0
  cp "$SRC" mut.html
  python3 -c "
import sys,io
s=open('mut.html',encoding='utf-8').read()
old,new='''$2''','''$3'''
assert old in s, 'MUTATION TARGET NOT FOUND: $1'
open('mut.html','w',encoding='utf-8',newline='').write(s.replace(old,new,1))"
  if [ $? -ne 0 ]; then echo "STALE       $1  <-- target missing, mutation tests nothing"; stale=$((stale+1)); return; fi
  if node "$4" mut.html >/dev/null 2>&1; then echo "NOT CAUGHT  $1  <-- checker gap"; fail=$((fail+1));
  else echo "caught      $1"; pass=$((pass+1)); fi
}
runsplash(){ # name, old, new, [suite] -- mutates index.html, checks against the real SRC
  mine || return 0
  suite="${4:-reflux_checks.cjs}"
  [ -f index.html ] || { echo "STALE       $1  <-- index.html missing"; stale=$((stale+1)); return; }
  cp index.html .idx.bak
  python3 -c "
import sys,io
s=open('index.html',encoding='utf-8').read()
old,new='''$2''','''$3'''
assert old in s, 'MUTATION TARGET NOT FOUND: $1'
open('index.html','w',encoding='utf-8',newline='').write(s.replace(old,new,1))"
  if [ $? -ne 0 ]; then mv .idx.bak index.html; echo "STALE       $1  <-- target missing, mutation tests nothing"; stale=$((stale+1)); return; fi
  if node "$suite" "$SRC" >/dev/null 2>&1; then echo "NOT CAUGHT  $1  <-- checker gap"; fail=$((fail+1));
  else echo "caught      $1"; pass=$((pass+1)); fi
  mv .idx.bak index.html
}
runattrs(){ # name, old, new -- mutates .gitattributes, checks against the real SRC
  mine || return 0
  [ -f .gitattributes ] || { echo "STALE       $1  <-- .gitattributes missing"; stale=$((stale+1)); return; }
  cp .gitattributes .attrs.bak
  python3 -c "
import sys,io
s=open('.gitattributes',encoding='utf-8').read()
old,new='''$2''','''$3'''
assert old in s, 'MUTATION TARGET NOT FOUND: $1'
open('.gitattributes','w',encoding='utf-8',newline='').write(s.replace(old,new,1))"
  if [ $? -ne 0 ]; then mv .attrs.bak .gitattributes; echo "STALE       $1  <-- target missing, mutation tests nothing"; stale=$((stale+1)); return; fi
  if node reflux_checks.cjs "$SRC" >/dev/null 2>&1; then echo "NOT CAUGHT  $1  <-- checker gap"; fail=$((fail+1));
  else echo "caught      $1"; pass=$((pass+1)); fi
  mv .attrs.bak .gitattributes
}
runcrlf(){ # name -- rewrites SRC with CRLF endings, which must be rejected
  mine || return 0
  python3 -c "
s=open('$SRC',encoding='utf-8',newline='').read()
assert '\r\n' not in s, 'SOURCE ALREADY CRLF: $1'
open('mut.html','w',encoding='utf-8',newline='').write(s.replace('\n','\r\n'))"
  if [ $? -ne 0 ]; then echo "STALE       $1  <-- could not build a CRLF copy"; stale=$((stale+1)); return; fi
  if node reflux_checks.cjs mut.html >/dev/null 2>&1; then echo "NOT CAUGHT  $1  <-- checker gap"; fail=$((fail+1));
  else echo "caught      $1"; pass=$((pass+1)); fi
}
runfile(){ # name, file, old, new -- mutates a companion file, checks against the real SRC
  mine || return 0
  # An empty old string takes the whole file away instead.
  [ -f "$2" ] || { echo "STALE       $1  <-- $2 missing"; stale=$((stale+1)); return; }
  cp "$2" .file.bak
  if [ -z "$3" ]; then rm "$2"; else
    F="$2" OLD="$3" NEW="$4" python3 -c "
import os
f,old,new=(os.environ[k] for k in ('F','OLD','NEW'))
s=open(f,encoding='utf-8',newline='').read()
assert old in s, 'MUTATION TARGET NOT FOUND'
open(f,'w',encoding='utf-8',newline='').write(s.replace(old,new,1))"
    if [ $? -ne 0 ]; then mv .file.bak "$2"; echo "STALE       $1  <-- target missing, mutation tests nothing"; stale=$((stale+1)); return; fi
  fi
  if node reflux_checks.cjs "$SRC" >/dev/null 2>&1; then echo "NOT CAUGHT  $1  <-- checker gap"; fail=$((fail+1));
  else echo "caught      $1"; pass=$((pass+1)); fi
  mv .file.bak "$2"
}
# --- static checker mutations ---
# The planted word is made up, and written in two halves so that this file does not
# trip the scan itself. See reflux_words.cjs.
BANNED="former-employer""-canary"
run "former-employer word reintroduced" "Gary Chan" "Gary Chan, $BANNED" reflux_checks.cjs
runfile "former-employer word in another file" README.md "# Reflux" "# Reflux $BANNED"
run "profiler CSS unscoped" "#panel-ipcal .sample-card {" ".sample-card {" reflux_checks.cjs
run "colliding var leaks to root" "#panel-ipcal {\n      --bg:" ":root {\n      --bg:" reflux_checks.cjs
run "tab added to bar but not TABS" "Impurity Profile</span></button>" "Impurity Profile</span></button><button class=\"tab-btn\" onclick=\"switchTab('bogus')\">X</button>" reflux_checks.cjs
run "second theme key reintroduced" "reflux-theme\",next" "ipcal-theme\",next" reflux_checks.cjs
run "IIFE opened around profiler removed" "(function () {
  'use strict';" "'use strict';" reflux_checks.cjs
run "syntax error injected" "function switchTab(id){" "function switchTab(id){{" reflux_checks.cjs
run "duplicate element id" "id=\"runBtn\"" "id=\"fileInput\"" reflux_checks.cjs
run "contact address changed" "CONTACT=\"jeuron@gmail.com\"" "CONTACT=\"someone@example.com\"" reflux_checks.cjs
echo "--- structure editor: static ---"
run "structure-editor CSS unscoped" "#panel-chem .chem-bar {" ".chem-bar {" reflux_checks.cjs
run "structure-editor var collides with shell" "--chem-chip: var(--bg-input);" "--bg: var(--bg-input);" reflux_checks.cjs
run "former-employer word in the rendered page" "<span class=\"tape\">Structure Editor" "<span class=\"tape\">$BANNED Structure Editor" reflux_behave.cjs
run "structure-editor IIFE signature broken" "<script id=\"chem-app\">\n(function(){" "<script id=\"chem-app\">\n(async function(){" reflux_checks.cjs
run "header version drifts from the rendered version" "APP_VER=\"v3.2.0\"" "APP_VER=\"v3.1.1\"" reflux_checks.cjs
run "structure-editor global renamed" "window.refluxChem = {" "window.otherChem = {" reflux_checks.cjs
run "vendored engine payload altered" "<style id=\"chem-theme-css\">" "<style id=\"chem-theme-css\">/*x*/" reflux_checks.cjs
run "dead colour-swatch rule reintroduced" "span.K-StyleSheet-Detector{" ".K-Res-Icon-Color-NotSet{color:red}span.K-StyleSheet-Detector{" reflux_checks.cjs
run "engine sheet scope exemption widened" "#panel-chem .K-Chem-Composer{" ".K-Chem-Composer{" reflux_checks.cjs
echo "--- engine licences ---"
# Once per library and per place: the file in licences/, and the notice and the
# text beside the engine in the page.
for f in Raphael-2.3.0 Eve-0.5.0 Kekule.js-1.0.4 Hammer.js-2.0.8; do
  runfile "$f licence file missing" "licences/$f.txt" "" ""
done
run "Raphael licence missing beside the engine" "Copyright (c) 2008-2010 Dmitry Baranovskiy" "" reflux_checks.cjs
run "Raphael copyright notice missing beside the engine" "Copyright (c) 2008-2016 Sencha Labs (http://sencha.com)" "" reflux_checks.cjs
run "Eve licence missing beside the engine" "Copyright 2013 Adobe Systems Incorporated" "" reflux_checks.cjs
run "Eve copyright notice missing beside the engine" "Copyright (c) 2013 Adobe Systems Incorporated. All rights reserved." "" reflux_checks.cjs
run "Kekule.js copyright notice missing beside the engine" "Copyright (c) 2017 Chen Jiang" "" reflux_checks.cjs
run "Hammer.js licence missing beside the engine" "Copyright (C) 2011-2014 by Jorik Tangelder (Eight Media)" "" reflux_checks.cjs
run "Hammer.js copyright notice missing beside the engine" "Copyright (c) 2016 Jorik Tangelder" "" reflux_checks.cjs
runfile "licence wording altered in licences/" "licences/Kekule.js-1.0.4.txt" "free of charge" "for a fee"
echo "--- versions and tags ---"
runfile "CHANGELOG.md missing" CHANGELOG.md "" ""
runfile "newest changelog entry is not the current version" CHANGELOG.md "## v3.2.0," "## v3.2.1,"
runfile "changelog heading loses its time" CHANGELOG.md " hrs" ""
runfile "tag workflow missing" .github/workflows/tag-releases.yml "" ""
runfile "tag workflow told to move tags" .github/workflows/tag-releases.yml "git tag \"" "git tag -f \""
runfile "tag workflow told to force its push" .github/workflows/tag-releases.yml "git push origin" "git push --force origin"
runsplash "splash page grows a version of its own" "Reflux - Splash page" "Reflux v3 - Splash page"
echo "--- behavioural ---"
run "wide-layout toggle dropped" "document.body.classList.toggle(\"wide\",id===\"ipcal\"||id===\"chem\");" "" reflux_behave.cjs
run "panel not registered active" "document.getElementById(\"panel-\"+id).classList.add(\"active\");" "" reflux_behave.cjs
run "theme default flipped to dark" "data-theme=\"light\">" "data-theme=\"dark\">" reflux_behave.cjs
run "structure-editor tab dropped from the bar" "<button class=\"tab-btn\" onclick=\"switchTab('chem')\"><span class=\"tape\">Structure Editor</span></button>" "" reflux_behave.cjs
run "missing-engine guard removed" "if (typeof Kekule === 'undefined' ||" "if (false && typeof Kekule === 'undefined' ||" reflux_behave.cjs
run "static UI no longer built at load" "    buildElementPicker();\n    buildTemplateButtons();" "    buildElementPicker();" reflux_behave.cjs
run "activation no longer boots the editor" "if (panel.classList.contains('active')){ obs.disconnect(); bootEditor(); }" "if (false){ obs.disconnect(); bootEditor(); }" reflux_behave.cjs
echo "--- deep links and splash page ---"
run "hash no longer validated against TABS" "TABS.indexOf(h)>=0?h:null" "h||null" reflux_behave.cjs
run "hashchange listener dropped" "window.addEventListener(\"hashchange\",applyHashTab);" "" reflux_behave.cjs
run "tab switch stops updating the hash" "try{history.replaceState(null,\"\",\"#\"+id);}catch(e){}" "" reflux_behave.cjs
runsplash "splash link points at a tab that does not exist" "href=\"reflux.html#chem\">" "href=\"reflux.html#chemistry\">"
runsplash "splash card loses its deep link" "href=\"reflux.html#ipcal\">" "href=\"reflux.html\">"
echo "--- checkout hygiene ---"
runattrs "LF pin dropped from .gitattributes" "* text=auto eol=lf" ""
runattrs "checkout pinned back to CRLF" "eol=lf" "eol=crlf"
runcrlf  "source checked out with CRLF endings"
echo "--- responsive layout ---"
run "tab buttons drop below a 44px touch target" ".tab-btn{min-height:44px;}" ".tab-btn{min-height:24px;}" reflux_checks.cjs
run "theme toggle reverts to a 18x32 target" ".theme-toggle{min-width:44px;min-height:44px;" ".theme-toggle{min-width:18px;min-height:32px;" reflux_checks.cjs
run "inputs lose their touch sizing" ".field input,.field select,.field .title-input{min-height:44px;}" "" reflux_checks.cjs
run "footer link loses its touch sizing" ".footer a{display:inline-flex;align-items:center;min-height:44px;padding:0 4px;}" ".footer a{display:inline-flex;align-items:center;padding:0 4px;}" reflux_checks.cjs
run "tablet breakpoint removed" "@media(max-width:900px){.content{padding:22px 14px 20px;}" "@media(max-width:60px){.content{padding:22px 14px 20px;}" reflux_checks.cjs
run "field cap lifted so inputs balloon again" "max-width:240px" "max-width:none" reflux_checks.cjs
run "free-text fields lose their opt-out from the cap" ".field:has(.eq-input),.field:has(.title-input){max-width:none;}" "" reflux_checks.cjs
run "active tab no longer scrolled into view" "if(ab.scrollIntoView)try{ab.scrollIntoView({block:\"nearest\",inline:\"center\"});}catch(e){}" "" reflux_checks.cjs
runsplash "splash loses its touch-pointer block" "@media(pointer:coarse)" "@media(pointer:fine)"
echo "--- toolbox look ---"
run "body typeface reverts to IBM Plex" "--font-body:\"Barlow\"," "--font-body:\"IBM Plex Sans\"," reflux_checks.cjs
run "mono ligatures switched back on" "font-variant-ligatures:none;" "" reflux_checks.cjs
runsplash "splash palette drifts from the toolbox" "--red:#C5141B;" "--red:#3a6aee;"
runsplash "splash icon drifts from the toolbox" "content=\"#C5141B\"" "content=\"#1F6F8B\""
runsplash "splash toolbox mark drifts from the toolbox" "<svg class=\"badge\"" "<svg class=\"badge\" opacity=\"0.5\""
run "icon missing" "<link rel=\"icon\"" "<link rel=\"other\"" reflux_checks.cjs
run "a colour name that is never set" "background:var(--red-lo)" "background:var(--red-low)" reflux_checks.cjs
run "a drawer loses its label tape" "<span class=\"tape\">Unit Converter</span>" "Unit Converter" reflux_behave.cjs
run "copyright missing from the footer" "<span id=\"footer-copy\"" "<span id=\"footer-none\"" reflux_behave.cjs
echo "--- structure editor chips ---"
run "element chips lose their panel classes" "b.className = 'chem-chip chem-el';" "b.className = 'chip el';" reflux_checks.cjs
run "template chips lose their panel class" "b.className = 'chem-chip';" "b.className = 'chip';" reflux_behave.cjs
runsplash "splash loses its tablet breakpoint" "@media(max-width:900px){.tool{padding:34px 14px 18px;}}" ""
# The point of reflux_view.cjs: reflux_checks.cjs asserts that a rule was written, so a
# defect that leaves every rule intact and breaks only the rendered result is
# invisible to it. Neither of these two turns the static checker red.
echo "--- rendered layout (browser) ---"
run "content forced wider than a phone viewport" ".content{padding:28px 20px 24px;" ".content{min-width:1200px;padding:28px 20px 24px;" reflux_view.cjs
run "drawers fall out of their two rows of four" "grid-template-columns:repeat(4,minmax(0,1fr));gap:6px" "grid-template-columns:repeat(8,minmax(0,1fr));gap:6px" reflux_view.cjs
run "reagent answers go back to one long column" "#ch-results{display:grid;" "#ch-results{display:block;" reflux_view.cjs
run "amount to charge no longer set large" ".result-value.key{font-size:26px;" ".result-value.key{" reflux_view.cjs
run "warnings turn red" ".warn-tag{padding:4px 10px;border-radius:3px;background:var(--tag)" ".warn-tag{padding:4px 10px;border-radius:3px;background:var(--red)" reflux_view.cjs
run "open drawer loses its yellow label" ".tab-btn.active .tape{background:var(--tag);color:var(--on-tag);" ".tab-btn.active .tape{" reflux_view.cjs
run "light text too pale to read" "--text-muted:#4C545A;" "--text-muted:#8C949A;" reflux_view.cjs
run "dark text too dim to read" "--text-muted:#B4BCC1;" "--text-muted:#6C747A;" reflux_view.cjs
run "text on the dark liner takes the card colour" ".panel-title{font-size:28px;line-height:1.15;font-weight:700;color:var(--on-liner);}" ".panel-title{font-size:28px;line-height:1.15;font-weight:700;color:var(--text-primary);}" reflux_view.cjs
run "impurity setting pokes out of its tray on a phone" "      flex-wrap: wrap;
      align-items: center;
      gap: 0.35rem;" "      align-items: center;
      gap: 0.35rem;
      min-width: 24rem;" reflux_view.cjs
runsplash "splash drawer text unreadable" "var(--red) 6px);color:#fff;text-decoration:none;" "var(--red) 6px);color:#C9804A;text-decoration:none;" reflux_view.cjs
runsplash "splash footer link loses its touch sizing" ".footer a{display:inline-flex;align-items:center;min-height:44px;padding:0 4px;}" ".footer a{padding:0 4px;}" reflux_view.cjs
# The bar must really scroll: the wait in this suite ends on a settled tab in
# view, so a tab left off-screen has to run it out and fail.
run "tab bar scrolls to its start, not to the active tab" "ab.scrollIntoView({block:\"nearest\",inline:\"center\"})" "ab.scrollIntoView({block:\"nearest\",inline:\"center\"});ab.parentNode.scrollTo(0,0)" reflux_view.cjs
# Dropping the call leaves every definition in place, so the static checker sees
# nothing wrong: only a rendered zoom shows it never ran.
run "editor zoom fit never invoked" "      fitZoomWhenSettled();" "" reflux_view.cjs
run "editor zoom clamp pinned to the engine default" "Math.max(0.6, Math.min(1.5," "Math.max(1.5, Math.min(1.5," reflux_checks.cjs
echo "--- end-to-end arithmetic ---"
run "RRT inverted" "var rrt = cp.rt / refPeak.rt;" "var rrt = refPeak.rt / cp.rt;" reflux_e2e.cjs
run "v4 Area% fix reverted (negatives back in denominator)" "cp.corrected > 0 ? cp.corrected : 0" "cp.corrected" reflux_e2e.cjs
run "empty-canvas export guard removed" "  function emptyGuard(){\n    if (engineGuard()) return true;" "  function emptyGuard(){\n    if (false) return true;" reflux_e2e.cjs
# Results describe one file set in one order. Removing or reordering a sample
# used to leave them standing while the exports read their headers from the
# live list, filing every number under the wrong sample name.
echo "--- results outliving their file set ---"
run "file-set change no longer invalidates results" "    invalidateResults();\n    renderFileCards();" "    renderFileCards();" reflux_e2e.cjs
# Hiding the panel without dropping the state leaves the export buttons live,
# so this checks the state clear and not merely the DOM change.
run "invalidation hides the panel but keeps the stale state" "    lastGroups = null; lastSettings = null; lastRefWarnings = []; lastSampleList = null;" "    lastRefWarnings = [];" reflux_e2e.cjs
# The exports read the sample list captured at calculation time. Reverting them
# to the live list is invisible while the invalidation above holds, so what is
# testable is that the capture is real and load-bearing.
run "calculation stops capturing its sample list" "    lastSampleList = sampleList;" "    lastSampleList = null;" reflux_e2e.cjs
# Variable names are substituted in one pass over whole identifiers. Matching
# anything narrower puts a name back inside sqrt, min, abs and exp.
echo "--- equation builder substitution ---"
run "substitution stops matching whole identifiers" "/[A-Za-z_][A-Za-z_0-9]*/g" "/[A-Za-z_]/g" reflux_behave.cjs
run "variable lookup becomes case-sensitive" "byLower[id.toLowerCase()]||[]" "byLower[id]||[]" reflux_behave.cjs
run "bare x stops meaning multiply" "'*'),scope:safeScope}" "'+'),scope:safeScope}" reflux_behave.cjs
echo "--- user text escaped, not interpolated ---"
run "escape helper stops escaping angle brackets and quotes" ".replace(/[&<>\"']/g,c=>(" ".replace(/[&]/g,c=>(" reflux_behave.cjs
run "reagent name written unescaped into its field" "value=\"'+esc(r.name)+'\"" "value=\"'+r.name+'\"" reflux_behave.cjs
# wt% is a mass basis and g/L a volume basis; density is the bridge between
# them. Dropping it silently assumes every solvent weighs 1 g/mL.
echo "--- dynamic row ids ---"
# Reverting to a timestamp reproduces the original collision exactly: two rows
# built in one tick share an id, so edits land on the wrong row and a single
# remove deletes both.
run "row ids revert to a timestamp and collide" "function nextId(){return ++rowSeq;}" "function nextId(){return Date.now();}" reflux_behave.cjs
run "row ids revert to the timestamp-plus-random scheme" "function nextId(){return ++rowSeq;}" "function nextId(){return Date.now()+Math.round(Math.random());}" reflux_behave.cjs
echo "--- wt% carries the solution density ---"
run "wt% to g/L drops the density" "case'wt%':g=val*10*dens;break;}" "case'wt%':g=val*10;break;}" reflux_behave.cjs
run "g/L to wt% drops the density" "case'wt%':result=g/(10*dens);break;}" "case'wt%':result=g/10;break;}" reflux_behave.cjs
echo "--- v3.0.2: calculations ---"
run "small numbers lose their figures again" "if(dp>1&&Math.abs(n)<1)return" "if(false)return" reflux_behave.cjs
run "volume to charge ignores purity" "volML!==null?(volML/(reagentPurity/100)):null" "volML" reflux_behave.cjs
run "zero reagent purity accepted" "if(!(pur>0))return{...row,err:PURITY_MSG};" "" reflux_behave.cjs
run "zero basis purity accepted" "if(!(bp>0))return{err:'Basis: '+PURITY_MSG,warn:true};" "" reflux_behave.cjs
run "negative ratio accepted" "if(ratio<=0)return{...row,err:'Ratio must be above 0.'};" "" reflux_behave.cjs
run "zero solute purity accepted" "if(!(pur>0))return{err:PURITY_MSG,warn:true};" "" reflux_behave.cjs
run "wt% dilution ignores the densities" "wt?calcDilutionPure(sc,tc,tv,d1,d2):calcDilutionPure(sc,tc,tv)" "calcDilutionPure(sc,tc,tv)" reflux_behave.cjs
run "molarity answer written back rounded" "String(parseFloat(res.result.toPrecision(12)))" "fmt(res.result)" reflux_behave.cjs
run "decimal comma cut off in the molarity fields" "raw===''?null:Number(raw)" "raw===''?null:parseFloat(raw)" reflux_behave.cjs
run "mother liquor counted as the yield" "const productNet=product?product.net:null" "const productNet=product&&product.net!==null?product.net:filled.length?filled[0].net:null" reflux_behave.cjs
run "weight recovery called a yield" "b.kind='weight recovery';" "b.kind='yield';" reflux_behave.cjs
run "one MW alone gives a yield" "else if(bm!=='massbal'&&(inMW>0||outMW>0))b.why='molar yield needs both MWs';" "" reflux_behave.cjs
run "yield mode throws the other outputs away" "s.blockMode=mode;renderYmb();}}" "s.blockMode=mode;if(mode==='yield')s.outputs=[newOutput(true)];renderYmb();}}" reflux_behave.cjs
run "temperature below absolute zero accepted" "if(c<-273.15-1e-9)return{err:'That is below absolute zero.',warn:true};" "" reflux_behave.cjs
run "pressure below vacuum accepted" "if(!r||r.hpa<0){" "if(!r){" reflux_behave.cjs
run "log goes back to the natural log" "b===undefined?Math.log10(x)" "b===undefined?Math.log(x)" reflux_behave.cjs
run "ln goes missing" ",ln:x=>Math.log(x)};" "};" reflux_behave.cjs
run "capitals in variable names ignored" "const real=near.includes(id)?id:near[0];" "const real=near[near.length-1];" reflux_behave.cjs
run "an ambiguous name is guessed" "if(near.length>1&&!near.includes(id))throw" "if(false)throw" reflux_behave.cjs
run "a unit is accepted as a number" "if(typeof r!=='number'||!Number.isFinite(r))throw" "if(false)throw" reflux_behave.cjs
run "bad variable names not explained" "eqVars.filter(v=>v.name&&!EQ_NAME.test(v.name))" "[]" reflux_behave.cjs
run "equation result outlives its variable" "if(v)v[key]=val;eqStale();}" "if(v)v[key]=val;}" reflux_behave.cjs
echo "--- v3.0.3: agitation ---"
run "Rushton Np goes back to a flat 5.5" "np:[7.13,5.32,4.07,3.73,3.58,3.86," "np:[7.13,5.32,4.07,5.5,5.5,5.5," reflux_behave.cjs
run "P-4 takes the misprinted value at Re 500" "1.63,1.38,1.21,1.09" "1.63,1.38,1.24,1.09" reflux_behave.cjs
run "a laminar constant changes" "kl:43.2" "kl:65" reflux_behave.cjs
run "laminar range lost" "if(Re<=AGI_LAMINAR)return kl/Re;" "if(Re<=AGI_LAMINAR)return kl/AGI_LAMINAR;" reflux_behave.cjs
run "Np read off by one row" "ys[hi-1]*Math.pow(ys[hi]/ys[hi-1],f)" "ys[hi]" reflux_behave.cjs
run "Np not held above the last value" "if(hi<0)return ys[ys.length-1];" "if(hi<0)return kl/Re;" reflux_behave.cjs
run "equal power per volume assumes a constant Np" "  if(critID===3){" "  if(false){" reflux_behave.cjs
run "equal power per volume search stops short" "while(pv(D2,hi)<goal)hi*=2;" "hi*=4;" reflux_behave.cjs
run "D/T typed in is ignored" "D1=dt*T1" "D1=0.4*T1" reflux_behave.cjs
run "a stand-in flow number is used" "nqTyped?nqIn:null" "nqTyped?nqIn:0.68" reflux_behave.cjs
run "flow rows shown with no flow number" "if(s.Q!==null)rows.push(" "if(true)rows.push(" reflux_behave.cjs
run "a flow number of 0 accepted" "if(nqTyped&&!(nqIn>0))" "if(false)" reflux_behave.cjs
run "a flow number is filled in for the user" "id=\"agi-Nq\" min=\"0\"" "id=\"agi-Nq\" value=\"0.53\" min=\"0\"" reflux_behave.cjs
run "an untested D/T is not flagged" "Math.abs(dt-AGI_IMP[imp].dt)>0.05" "false" reflux_behave.cjs
run "an impeller wider than the tank accepted" "if(dt>=1)" "if(false)" reflux_behave.cjs
run "User Defined runs with no Np" "if(imp==='user'&&!(userNp>0))" "if(false)" reflux_behave.cjs
run "an impeller with no measured data comes back" "<option value=\"user\">User Defined</option>" "<option value=\"WH\">Wide Hydrofoil</option><option value=\"user\">User Defined</option>" reflux_behave.cjs
run "source of the power numbers missing from the page" "sv('agi-type')==='user'?'':AGI_SOURCE;" "'';" reflux_behave.cjs
run "source missing from the agitation export" "data.push(['Source',AGI_SOURCE])" "data.push([])" reflux_behave.cjs
run "agitation export loses its figures" "...a.rows.map((" "...a.rows.slice(0,8).map((" reflux_behave.cjs
run "agitation export runs with no result" "if(a.err){alert('There is no result to export. '+a.err);return;}" "" reflux_behave.cjs
echo "--- v3.0.2: exports, labels, escaping ---"
run "charge export loses its answers" "cell(x.grossG,mDF),cell(vol,vDF)" "'',''" reflux_behave.cjs
run "solution export loses its answers" "data.push(['Net mass (g)',res.netMassG],['Gross mass (g)',res.grossG])" "data.push([])" reflux_behave.cjs
run "unit export loses its answer" "['To',r.result,r.to]" "['To','',r.to]" reflux_behave.cjs
run "yield export loses the cumulative figure" "if(S.cumulative!==null)data.push(" "if(false)data.push(" reflux_behave.cjs
run "missing Excel library not reported" "if(typeof XLSX!=='undefined')return true;" "return true;" reflux_behave.cjs
run "missing math library not explained" "if(typeof math==='undefined')throw" "if(false)throw" reflux_behave.cjs
run "yield input name unescaped" "inLabel=esc(b.s.inName||'Input')" "inLabel=(b.s.inName||'Input')" reflux_behave.cjs
run "yield output name unescaped" "resLine(esc(o.name)+' net'," "resLine(o.name+' net'," reflux_behave.cjs
run "yield summary name unescaped" "?resLine(esc(b.label)+" "?resLine(b.label+" reflux_behave.cjs
run "field labels not tied to their fields" "l.htmlFor=c.id;" "" reflux_behave.cjs
run "results no longer announced" "id=\"ch-results\" class=\"result-box\" aria-live=\"polite\"" "id=\"ch-results\" class=\"result-box\"" reflux_checks.cjs
run "library loaded without its fingerprint" " integrity=\"sha512-AXreDm/maQt99+BKeuV5VUY8x0xBAZPX6OYenHRlRwG/C35PKcZ7GQXITTR8Zf3cLHeTfwVDLEMBBPf7laKtAA==\"" "" reflux_checks.cjs
run "library address changed without its fingerprint" "mathjs/12.4.1/" "mathjs/12.4.2/" reflux_checks.cjs
echo "--- v3.0.2: impurity profile ---"
run "decimal commas cut off in peak tables" "return /^[-+]?(\\\\d+\\\\.?\\\\d*|\\\\.\\\\d+)(e[-+]?\\\\d+)?\$/i.test(s) ? Number(s) : NaN;" "return parseFloat(cell);" reflux_e2e.cjs
run "decimal comma never recognised" "rtCells.some(function (c) { return /" "rtCells.some(function (c) { return false && /" reflux_e2e.cjs
run "unreadable rows dropped in silence" "    if (unread) warnings.push(unreadWarning(unread));" "" reflux_e2e.cjs
run "split CSV rows read one column off" "if (r.slice(width).some(function (c) { return c !== ''; })) { unread++; return; }" "" reflux_e2e.cjs
run "second signal not reported" "if (tables > 1) warnings.push(" "if (false) warnings.push(" reflux_e2e.cjs
run "second signal mixed into the first" "|| headerCols(lines[i])) break;" ") break;" reflux_e2e.cjs
run "settings no longer clear the table" "document.getElementById(id).addEventListener('change', invalidateResults);" "" reflux_e2e.cjs
run "applying a blank leaves the table up" "sf.blankId = b.id; });
            invalidateResults();" "sf.blankId = b.id; });" reflux_e2e.cjs
run "tolerance resets when the section is rebuilt" "tolInp.value = subPrefs.rtTolerance;" "tolInp.value = '0.010';" reflux_e2e.cjs
run "negative handling resets when the section is rebuilt" "negSel.value = subPrefs.negHandling;" "" reflux_e2e.cjs
run "unused blank not reported" "if (blankCount) notes.push(" "if (false) notes.push(" reflux_e2e.cjs
run "sample without a blank not reported" "if (bare.length) notes.push(" "if (false) notes.push(" reflux_e2e.cjs
run "blank colour spreads to the whole row" "if (clrs[c] === 'red' || clrs[c] === 'blue') td" "if (clrs.indexOf('blue') >= 0) td" reflux_e2e.cjs
run "Excel export writes numbers as text" "cell.value = num;" "" reflux_e2e.cjs
run "sample name exported as a formula" "s = \"'\" + s;" "" reflux_e2e.cjs
run "bug report carries an old version" " 'Reflux version: ' + APP_VER +" " 'Reflux version: v1' +" reflux_e2e.cjs
echo "--- v3.1.1: limits and rows ---"
run "limit compared before rounding" "(smp.specLimit === 0 ? pct : roundTo(pct, smp.specDp)) > smp.specLimit" "pct > smp.specLimit" reflux_e2e.cjs
run "decimals of the limit ignored" "s.specDp = (s.specText.match(/\\\\.(\\\\d+)\$/) || ['', ''])[1].length;" "s.specDp = 2;" reflux_e2e.cjs
run "a limit of 0 lets small peaks through" "smp.specLimit === 0 ? pct : roundTo" "false ? pct : roundTo" reflux_e2e.cjs
run "limit shown without its last zero" "s.specLimit != null ? s.specText : " "s.specLimit != null ? String(s.specLimit) : " reflux_e2e.cjs
run "a half held just below itself rounds down" "Math.round(Number((Math.abs(v) * f).toPrecision(14))) / f" "Number(Math.abs(v).toFixed(places))" reflux_e2e.cjs
run "two peaks of one sample share a row" "if (rows[i].bySample.has(id)) clash = true;" "" reflux_e2e.cjs
run "row spans more than the width" "if (span > width ||" "if (rows[i + 1].lo - rows[i].hi > width ||" reflux_e2e.cjs
run "first neighbours join, not the closest" "|| span >= bestSpan - 1e-12) continue;" "|| best >= 0) continue;" reflux_e2e.cjs
run "exact width falls outside" "Math.pow(10, -places) + 1e-9" "Math.pow(10, -places) - 1e-9" reflux_e2e.cjs
run "row named by its lowest RRT" "sum / row.bySample.size, settings.groupDp" "row.lo, settings.groupDp" reflux_e2e.cjs
run "Mode 2 subtracts any blank peak" "if (dist <= width) pairs.push" "pairs.push" reflux_e2e.cjs
run "Mode 2 misses across a rounding edge" "if (dist <= width) pairs.push" "if (roundTo(sample.peaks[si].rt / sRef.rt, settings.groupDp) === roundTo(blank.peaks[bi].rt / blank.blankRefRt, settings.groupDp)) pairs.push" reflux_e2e.cjs
echo "--- v3.2.0: kept inputs ---"
run "inputs not put back" "
restoreInputs();
" "
" reflux_behave.cjs
run "inputs outlive the tab" "sessionStorage.setItem(KEEP_KEY" "localStorage.setItem(KEEP_KEY,'x');sessionStorage.setItem(KEEP_KEY" reflux_behave.cjs
run "a click is not saved" "'input','change','click'].forEach(t=>document" "'input','change'].forEach(t=>document" reflux_behave.cjs
run "typing is not saved until the field is left" "['input','change','click'].forEach(t=>document" "['change','click'].forEach(t=>document" reflux_behave.cjs
run "a name being typed is lost on a refresh" "if(e&&e.matches('.dynamic-row input,.eq-step input'))" "if(false)" reflux_view.cjs
run "a solved answer is kept as an input" "e.classList.contains('mc-solved')?'':e.value" "e.value" reflux_behave.cjs
run "a value typed over the answer is lost" "el.classList.remove('mc-solved');document" "document" reflux_behave.cjs
run "pressure not worked out again" "else if(presSource)syncPressure(presSource);" "" reflux_behave.cjs
run "pressure forgets which field was typed" "let presSource='';// the field typed in last; the other two are worked out from it
function syncPressure(source){
  presSource=source;" "let presSource='';
function syncPressure(source){
  presSource='hpa';" reflux_behave.cjs
run "from and to units lost on a refresh" "updateUnitOptions();fill();presSource" "updateUnitOptions();presSource" reflux_behave.cjs
run "kept text reaches the page as markup" "!Number.isFinite(Number(x))?" "false?" reflux_behave.cjs
run "unknown choice accepted" "if(ROW_CHOICE[k].includes(x))row[k]=x;" "row[k]=x;" reflux_behave.cjs
run "unknown unit accepted" "(e.tagName!=='SELECT'||[...e.options].some(o=>o.value===x))" "true" reflux_behave.cjs
run "one bad calculator stops the rest" "catch(e){resetInputs(key);}" "catch(e){return resetInputs('charge')||all.x.y;}" reflux_behave.cjs
run "bad calculator left half filled" "catch(e){resetInputs(key);}" "catch(e){}" reflux_behave.cjs
run "product mark lost on a refresh" "row[k]=x===true;" "row[k]=false;" reflux_behave.cjs
run "clear does not ask" "if(!confirm('Clear everything typed in this calculator?'))return;" "" reflux_behave.cjs
run "clear comes back after a refresh" "const s=all[key];if(!s||!s.fields)return;" "const s=all[key];if(!s||!s.fields)return;if(!s.fields['ch-basis-wt'])s.fields['ch-basis-wt']='1';" reflux_behave.cjs
run "clear leaves the fields" "else e.value=e.defaultValue;" "" reflux_behave.cjs
run "clear leaves a unit as it was" "e.selectedIndex=Math.max(0," "Math.max(0," reflux_behave.cjs
run "clear changes the category" "if(e.id==='unit-cat')return;" "" reflux_behave.cjs
run "clear changes the solution mode" "eqs:[{}],mode:solMode}" "eqs:[{}]}" reflux_behave.cjs
run "clear button missing on one tab" "<button class=\"btn\" onclick=\"clearInputs('units')\">Clear inputs</button>" "" reflux_checks.cjs
run "calculator left out of KEEP" "  agiscale:{get:()=>({}),set:()=>calcAgi()}," "" reflux_checks.cjs
run "page promises to keep what it cannot" "return true;}catch(e){return false;}" "return true;}catch(e){return true;}" reflux_behave.cjs
run "naming a result takes the next field away" "document.querySelectorAll('#eq-equations .scope-bar').forEach((b,i)=>{b.outerHTML=scopes[i];});" "renderEqEqs();" reflux_behave.cjs
run "new result name not offered further down" "forEach((b,i)=>{b.outerHTML=scopes[i];})" "forEach(()=>{})" reflux_behave.cjs
echo
echo "caught $pass, missed $fail, stale $stale"
rm -f mut.html
[ $fail -eq 0 ] && [ $stale -eq 0 ]
