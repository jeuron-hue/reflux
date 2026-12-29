// Static checker for reflux.html
const fs=require('fs'),{execFileSync}=require('child_process'),path=require('path'),crypto=require('crypto');
const FILE=process.argv[2]||'reflux.html';
const s=fs.readFileSync(FILE,'utf8');
let fails=[]; const chk=(c,m)=>{console.log((c?'PASS  ':'FAIL  ')+m); if(!c)fails.push(m);};
const head=s.split('-->')[0];              // build-notes header
const doc=s.slice(head.length);            // everything the browser acts on

// checkout hygiene. Everything below parses the document with LF-anchored
// regexes (the scoped-CSS pulls match "*/\n"), so a CRLF checkout turns them
// into null matches and the checker dies without explaining why. The pin has
// to hold regardless of platform or the clone's core.autocrlf setting.
chk(!/\r\n/.test(s),'source checked out with LF line endings');
const ATTRS=path.join(path.dirname(path.resolve(FILE)),'.gitattributes');
if(fs.existsSync(ATTRS)){
  const attrs=fs.readFileSync(ATTRS,'utf8');
  chk(/^\*\s+text=auto\s+eol=lf\s*$/m.test(attrs),'every text file pinned to LF on checkout');
  chk(!/eol=crlf/.test(attrs),'no attribute rule checks anything out as CRLF');
}else{
  chk(false,'.gitattributes present');
}

// Vendored engine blocks are carved out before any structural scan. They are
// 2.7MB of minified third-party code containing HTML-shaped substrings
// ("<html", "<body", "<script>" inside error-message strings) which would
// otherwise be read as this document's own markup.
const region=(open,tag)=>{const i=doc.indexOf(open); if(i<0)return null;
  const st=i+open.length, en=doc.indexOf('</'+tag+'>',st);
  return {open:i,start:st,end:en,body:doc.slice(st,en)};};
const VEND=[['<script id="chem-lib-raphael">','script'],['<script id="chem-lib-kekule">','script'],
            ['<style id="chem-theme-css">','style']].map(([o,t])=>region(o,t));
chk(VEND.every(Boolean),'all three vendored engine blocks present');
const app=VEND.filter(Boolean).sort((a,b)=>b.open-a.open)
  .reduce((acc,r)=>acc.slice(0,r.start)+acc.slice(r.end),doc);   // markup minus vendored payloads
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');

// 1. residue: no prior-employer or prior-tool strings, header included, in the
// page or in any other file of the repository. The words are kept as fingerprints.
const {bannedIn,count}=require('./reflux_words.cjs');
const REPO=path.dirname(path.resolve(FILE));
const textFiles=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
  const p=path.join(dir,e.name);
  if(e.isDirectory())return ['node_modules','.git'].includes(e.name)?[]:textFiles(p);
  return /\.(html|md|cjs|sh|yml|txt)$|^\.git(ignore|attributes)$/.test(e.name)?[p]:[];});
const residue=[path.resolve(FILE),...textFiles(REPO).filter(p=>p!==path.resolve(FILE))]
  .flatMap(p=>bannedIn(fs.readFileSync(p,'utf8')).map(h=>path.relative(REPO,p)+': '+h));
chk(count===8,'word list complete (got '+count+')');
chk(residue.length===0,'no former-employer or former-tool words in any file ('+residue.slice(0,3)+')');
chk(!/IPCal/.test(s),'no residue: IPCal (lowercase tab key "ipcal" is an internal id and allowed)');
chk(!/[\u200b-\u200f\u202a-\u202e\ufeff]/.test(s),'no invisible/bidi control characters');
chk((app.match(/jeuron@gmail\.com/g)||[]).length===2,'contact address on both bug links');
// Toolbox typefaces: Barlow for words and figures, Overpass Mono for the label
// tape and equations, ligatures off. The earlier faces are gone for good.
chk(/--font-body:"Barlow",/.test(s)&&/--font-mono:"Overpass Mono",/.test(s),'toolbox typefaces set as the font tokens');
chk(!/IBM Plex|'Inter'|Source Sans|JetBrains/.test(app),'dropped typefaces not referenced');
// A colour name that is used but never set renders as nothing, silently.
const undef=[...new Set([...app.matchAll(/var\((--[a-z-]+)\)/g)].map(m=>m[1]))].filter(v=>!app.includes(v+':'));
chk(undef.length===0,'every colour name used is set somewhere ('+undef+')');
chk(/\bbody\{[^}]*font-variant-ligatures:none/.test(app),'ligatures off across the page');
chk(!/service_role|eyJ[A-Za-z0-9_-]{20,}/.test(s),'no key-shaped strings');

// 2. document structure
chk((app.match(/<html/g)||[]).length===0&&/^<html lang="en" data-theme="light">/m.test(s),'one html element, light default');
chk((app.match(/<body/g)||[]).length===1,'one body');
chk((app.match(/<style>/g)||[]).length===1,'one unnamed style block (the shell sheet)');
chk((app.match(/<style id="chem-css">/g)||[]).length===1,'one scoped structure-editor style block');
const scripts=[...app.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
chk(scripts.length===2,'two unnamed inline scripts (got '+scripts.length+')');
const chemApp=(app.match(/<script id="chem-app">([\s\S]*?)<\/script>/)||[])[1];
chk(!!chemApp,'structure-editor app script present');
const tagCount=re=>(app.match(re)||[]).length;
chk(tagCount(/<script src="https:\/\/[^"]+"[^>]*><\/script>/g)===3,'three CDN script tags');
// Each library is pinned to the exact file it was tested with, taken from the CDN
// on 29/12/26. The browser refuses any other content, so moving to a new version
// means a new address and a new fingerprint, here and in the page.
const CDN={
  'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js':
    'sha512-AXreDm/maQt99+BKeuV5VUY8x0xBAZPX6OYenHRlRwG/C35PKcZ7GQXITTR8Zf3cLHeTfwVDLEMBBPf7laKtAA==',
  'https://cdnjs.cloudflare.com/ajax/libs/mathjs/12.4.1/math.min.js':
    'sha512-W5AfHbUHszM62m+dBEoG7SkMXrOW++rJVHqPQlilh2BiXtxjsEB2taHXCV8qW7WnTnX9xBMuyfmFLYCWkOgi2A==',
  'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js':
    'sha512-dlPw+ytv/6JyepmelABrgeYgHI0O+frEwgfnPdXDTOIZz+eDgfW07QXG02/O8COfivBdGNINy+Vex+lYmJ5rxw==',
};
for(const [url,pin] of Object.entries(CDN))
  chk(app.includes('<script src="'+url+'" integrity="'+pin+'" crossorigin="anonymous"></script>'),
      'pinned to its fingerprint: '+url.split('/').pop());
chk(tagCount(/<script id="chem-lib-[a-z]+">/g)===2,'two vendored engine script tags');
chk(tagCount(/<script[ >]/g)===8,'script tag census: 3 CDN + 2 unnamed + 1 chem-app + 2 vendored (got '+tagCount(/<script[ >]/g)+')');

// 3. authored scripts parse as real JS (node, not brace counting)
[...scripts,chemApp].forEach((js,i)=>{
  if(js==null) return;
  // Through stdin, not a temporary file: runs side by side used to share the file
  // name, so one could check another's script and pass on it.
  let ok=true; try{execFileSync(process.execPath,['--check','-'],{input:js,stdio:'pipe'});}catch(e){ok=false;}
  chk(ok,'authored script '+(i+1)+' parses');
});
chk(/^\s*\(function \(\)/.test(scripts[1])&&/\}\)\(\);\s*$/.test(scripts[1]),'profiler script isolated in an IIFE');
chk(/^\s*\(function\(\)/.test(chemApp||'')&&/\}\)\(\);\s*$/.test(chemApp||''),'structure-editor script isolated in an IIFE');
chk(/window\.refluxChem\s*=/.test(chemApp||''),'structure editor exposes window.refluxChem');

// 4. vendored engine integrity. The tool this came from had a build step that
//    fetched and inlined these; the build is gone, so its guarantees live here.
const PIN=Object.fromEntries([...head.matchAll(/sha256 ([0-9a-f]{64})/g)].map((m,i)=>[i,m[1]]));
chk(Object.keys(PIN).length===3,'three payload fingerprints pinned in the header');
const named=[['kekule',/Kekule\.js\s+1\.0\.4\s+sha256 ([0-9a-f]{64})/],['raphael',/Raphael\s+2\.3\.0\s+sha256 ([0-9a-f]{64})/],
             ['theme',/theme CSS\s+sha256 ([0-9a-f]{64})/]];
const pin=Object.fromEntries(named.map(([k,re])=>[k,(head.match(re)||[])[1]]));
chk(!!pin.kekule&&!!pin.raphael&&!!pin.theme,'engine versions and fingerprints readable from the header');
if(VEND.every(Boolean)){
  chk(sha(VEND[0].body)===pin.raphael,'raphael payload matches its pinned fingerprint');
  chk(sha(VEND[1].body)===pin.kekule,'kekule payload matches its pinned fingerprint');
  chk(sha(VEND[2].body)===pin.theme,'engine theme CSS matches its pinned fingerprint');
  chk(!/<\/script/i.test(VEND[0].body)&&!/<\/script/i.test(VEND[1].body),'no </script inside a vendored script block');
  chk(!/<\/style/i.test(VEND[2].body),'no </style inside the vendored style block');
}

// 4b. engine licences. MIT and Apache 2.0 both require the notice and the licence
//     text to travel with the code, and the minified payloads carry neither. Each
//     text is kept twice: as the project's own file in licences/, pinned here by
//     fingerprint, and verbatim in the comment directly above the engine scripts.
const LICENCES=[
  ['Raphael 2.3.0','Raphael-2.3.0.txt','4cafcc8112392ea76caa7e4362c7aa557bcc613b9730a897828b2c858e857f1f',
   'Copyright (c) 2008-2016 Dmitry Baranovskiy (http://raphaeljs.com)\nCopyright (c) 2008-2016 Sencha Labs (http://sencha.com)'],
  ['Eve 0.5.0','Eve-0.5.0.txt','277b9ae7fa1d2acd7f708b859f9f771cf71e785091b6f82caa473cac241853c4',
   'Copyright (c) 2013 Adobe Systems Incorporated. All rights reserved.'],
  ['Kekule.js 1.0.4','Kekule.js-1.0.4.txt','5a1a5fb0974bcaaa89caa272f7044eaa4143212f7103deafa8d8b6dce9d066af',
   'Copyright (c) 2017 Chen Jiang'],
  ['Hammer.js 2.0.8','Hammer.js-2.0.8.txt','4d93df6544df47a49b25add3aff67ff9ff47e4756d85dd0c3e1beba8520ab9f2',
   'Copyright (c) 2016 Jorik Tangelder'],
];
const ROOT=path.dirname(path.resolve(FILE));
const beside=(doc.match(/<!--((?:(?!-->)[\s\S])*)-->\n<script id="chem-lib-raphael">/)||[])[1]||'';
chk(beside!=='','licence comment sits directly above the engine scripts');
for(const [name,file,pinned,notice] of LICENCES){
  const p=path.join(ROOT,'licences',file);
  const text=fs.existsSync(p)?fs.readFileSync(p,'utf8'):null;
  chk(text!==null&&sha(text)===pinned,name+' licence file present in licences/ and unaltered');
  // cut out this library's own section, so one MIT text cannot stand in for another
  const at=beside.indexOf('\n'+name+','), next=beside.indexOf('\n'+'='.repeat(72)+'\n',at+name.length+75);
  const part=at<0?'':beside.slice(at,next<0?undefined:next);
  chk(part.includes(notice),name+' copyright notice beside the engine');
  chk(text!==null&&part.includes(text.trimEnd()),name+' licence text beside the engine, word for word');
}

// 5. header version and the version the page renders agree
const hv=(head.match(/Reflux (v\d+\.\d+\.\d+) - Process Chemistry Toolbox/)||[])[1];
const pv=(app.match(/APP_VER="(v\d+\.\d+\.\d+)"/)||[])[1];
chk(!!hv&&hv===pv,'header version matches the rendered APP_VER ('+hv+' vs '+pv+')');

// 5b. CHANGELOG.md (versioning rule, 30/10/26).
// Every heading is "## <version>, dd/mm/yy HHMM hrs" with an optional ", <label>"; the
// version is vX.Y.Z, a legacy vN, or Brief. Newest first: the top entry is the current
// APP_VER, x.y.z versions strictly fall, times never rise going down, and every entry
// has at least one "- " change line.
function changelogProblems(text, appVersion) {
  const probs = [];
  const heads = [];
  const lines = text.split('\n');
  lines.forEach((l, i) => { if (l.startsWith('## ')) heads.push(i); });
  if (!heads.length) return ['no entries'];
  const cmp = (a, b) => { for (let k = 0; k < 3; k++) if (a[k] !== b[k]) return a[k] - b[k]; return 0; };
  let prevVer = null, prevStamp = null;
  heads.forEach((h, n) => {
    const m = lines[h].match(/^## (v\d+\.\d+\.\d+|v\d+|Brief), (\d\d)\/(\d\d)\/(\d\d) (\d\d)(\d\d) hrs(, .+)?$/);
    if (!m) { probs.push(`heading not "## vX.Y.Z, dd/mm/yy HHMM hrs": ${lines[h]}`); return; }
    const [, label, dd, mo, yy, hh, mi] = m;
    if (+dd < 1 || +dd > 31 || +mo < 1 || +mo > 12 || +hh > 23 || +mi > 59) probs.push(`bad date or time: ${lines[h]}`);
    if (n === 0 && label !== 'v' + appVersion) probs.push(`newest entry ${label} is not the current version v${appVersion}`);
    const stamp = yy + mo + dd + hh + mi;
    if (prevStamp && stamp > prevStamp) probs.push(`${label} is later than the entry above it`);
    prevStamp = stamp;
    const xyz = label.match(/^v(\d+)\.(\d+)\.(\d+)$/);
    if (xyz) {
      const v = xyz.slice(1).map(Number);
      if (prevVer && cmp(v, prevVer) >= 0) probs.push(`${label} is not below the version above it`);
      prevVer = v;
    }
    const body = lines.slice(h + 1, heads[n + 1] ?? lines.length);
    if (!body.some((l) => l.startsWith('- '))) probs.push(`${label} has no "- " change line`);
  });
  return probs;
}
const LOG=path.join(ROOT,'CHANGELOG.md');
const log=fs.existsSync(LOG)?fs.readFileSync(LOG,'utf8'):'';
const logBad=log?changelogProblems(log,(pv||'').slice(1)):['file missing'];
chk(logBad.length===0,'CHANGELOG.md well formed and headed by the current version ('+(logBad.join('; ')||pv)+')');

// the workflow that tags releases may add tags and nothing else
const WF=path.join(ROOT,'.github','workflows','tag-releases.yml');
const wf=fs.existsSync(WF)?fs.readFileSync(WF,'utf8').replace(/(^|\s)#.*$/gm,'$1'):'';   // comments explain the rule
chk(/push:\s+branches: \[main\]\s+paths: \[CHANGELOG\.md\]/.test(wf),'tag workflow runs when CHANGELOG.md changes on main');
const wfGit=wf.split('\n').filter(l=>/git (tag|push)\b/.test(l)).map(l=>l.trim());
chk(JSON.stringify(wfGit)===JSON.stringify(['git tag "$v" "$h"','git push origin "refs/tags/$v"']),
    'tag workflow only ever adds tags: no force, move or delete (got '+JSON.stringify(wfGit)+')');

// 6. tabs wired consistently
const bar=(app.match(/<div class="tab-bar">([\s\S]*?)<\/div>/)||[])[1]||'';
const btns=[...bar.matchAll(/switchTab\('([a-z]+)'\)/g)].map(m=>m[1]);
const arr=app.match(/const TABS=\[(.*?)\];/)[1].split(',').map(x=>x.trim().replace(/"/g,''));
chk(JSON.stringify(btns)===JSON.stringify(arr),'tab button order matches TABS');
const calcs=arr.filter(k=>k!=='ipcal'&&k!=='chem'),keepSrc=(app.match(/const KEEP=\{([\s\S]*?)\n\};/)||['',''])[1];
chk(JSON.stringify([...keepSrc.matchAll(/^  (\w+):\{get:/gm)].map(m=>m[1]))===JSON.stringify(calcs),'every calculator has its entry in KEEP');
chk(calcs.every(k=>app.includes('onclick="clearInputs(\''+k+'\')">Clear inputs</button>')),'every calculator has a Clear inputs button');
chk(arr.length===8,'eight tabs (got '+arr.length+')');
arr.forEach(t=>chk((app.match(new RegExp('id="panel-'+t+'"','g'))||[]).length===1,'panel-'+t+' declared once'));

// deep links: index.html points at individual tools via the URL hash
chk(/window\.addEventListener\("hashchange"/.test(app),'hash routing wired to hashchange');
chk(/TABS\.indexOf\(h\)/.test(app),'hash validated against TABS before it reaches switchTab');
chk(/history\.replaceState/.test(app),'tab switch keeps the URL hash in step');

// splash page links resolve to real tabs. A renamed tab must not silently
// orphan a card on index.html, so the two files are checked against each other.
const SPLASH=path.join(path.dirname(path.resolve(FILE)),'index.html');
if(fs.existsSync(SPLASH)){
  const idxRaw=fs.readFileSync(SPLASH,'utf8');
  const idx=idxRaw.slice(idxRaw.split('-->')[0].length);   // drop its build-notes header, as above
  const links=[...idx.matchAll(/href="reflux\.html#([a-z]+)"/g)].map(m=>m[1]);
  chk(links.length===arr.length,'splash has one deep link per tab (got '+links.length+' for '+arr.length+' tabs)');
  const bad=links.filter(x=>!arr.includes(x));
  chk(bad.length===0,'every splash deep link targets a real tab (bad: '+bad+')');
  chk(JSON.stringify(links)===JSON.stringify(arr),'splash card order matches tab order');
  chk(!/Reflux v\d/.test(idxRaw),'splash page carries no version of its own');
  chk(!/[\u200b-\u200f\u202a-\u202e\ufeff]/.test(idxRaw),'no invisible/bidi characters on the splash page');
  chk((idx.match(/reflux-theme/g)||[]).length===2,'splash shares the single theme key, read and write');
  // Both pages declare the same two theme blocks, so a palette edit in one and
  // not the other shows up here rather than as a colour jump between pages.
  const palette=t=>(t.match(/:root, \[data-theme="dark"\] \{[\s\S]*?\[data-theme="light"\] \{[\s\S]*?\}/)||[''])[0];
  chk(palette(idx)!==''&&palette(idx)===palette(app),'splash palette and typefaces identical to the toolbox');
  // The icon sits inside both pages, as a picture for the browser tab and a sharp
  // drawing for browsers that take one. One edited alone would split the app's face.
  const face=t=>(t.match(/<meta name="theme-color"[^>]*>|<link rel="icon"[^>]*>/g)||[]).join('\n');
  chk(/image\/png/.test(face(app))&&/image\/svg/.test(face(app))&&/theme-color/.test(face(app)),'icon and browser bar colour present');
  chk(face(idx)===face(app),'both pages carry the same icon');
  const badge=t=>(t.match(/<svg class="badge"[\s\S]*?<\/svg>/)||[''])[0];
  chk(badge(app)!==''&&badge(idx)===badge(app),'both pages carry the same toolbox mark in the header');
  chk(/href="reflux\.html"/.test(idx),'splash offers a plain link to the toolbox');
  chk(!/on(?:click|change|input)="/.test(idx),'splash binds no inline handlers');
  chk(/@media\(pointer:coarse\)/.test(idx),'splash carries the same touch-pointer block');
  chk(/@media\(max-width:900px\)/.test(idx),'splash carries the tablet breakpoint');
  chk(idx.indexOf('@media(max-width:900px)')<idx.indexOf('@media(max-width:600px)'),'splash declares the tablet query before the phone query');
}else{
  chk(false,'index.html splash page present');
}

// responsive shell. The page shipped with a single 600px breakpoint, so a
// tablet got the desktop layout verbatim and every control stayed mouse-sized.
// These pin the parts that make it usable on a small or touch screen. jsdom has
// no layout engine, so what can be asserted here is the CSS text, not the boxes
// it produces; the measurements themselves were taken in a real browser.
chk(/@media\(max-width:900px\)/.test(s),'tablet breakpoint present');
chk(s.indexOf('@media(max-width:900px)')<s.indexOf('@media(max-width:600px)'),
    'tablet query declared before the phone query so the narrower one wins');
const touch=(s.match(/@media\(pointer:coarse\)\{([\s\S]*?)\n  \}/)||[])[1]||'';
chk(!!touch,'touch-pointer block present');
chk(/\.tab-btn\{min-height:44px;\}/.test(touch),'tab buttons are 44px targets on touch');
chk(/\.theme-toggle\{min-width:44px;min-height:44px/.test(touch),'theme toggle is a 44px target on touch');
chk(/\.field input,\.field select,\.field \.title-input\{min-height:44px;\}/.test(touch),'inputs are 44px targets on touch');
chk(/\.footer a\{[^}]*min-height:44px/.test(touch),'footer link is a 44px target on touch');
chk(/\.field\{[^}]*max-width:240px/.test(s),'field width capped so numeric inputs stop ballooning');
chk(/\.field:has\(\.eq-input\),\.field:has\(\.title-input\)\{max-width:none;\}/.test(s),'free-text fields opt out of the field cap');
chk(/if\(ab\.scrollIntoView\)try\{ab\.scrollIntoView\(/.test(app),'tab switch scrolls the active tab into view, guarded');

// The structure editor draws a fixed 900x1500 sheet and the engine defaults to
// 1.5x, which rendered it 1350px wide on every screen - wider than even a
// desktop panel. What the size actually comes out as is a runtime question only
// reflux_view.cjs can answer; these just pin the mechanism.
chk(/function fitZoomToClient\(\)/.test(app),'structure editor fits its zoom to the client width');
chk(/function fitZoomWhenSettled\(\)/.test(app) && /new ResizeObserver\(function\(\)\{ fitZoomToClient\(\); \}\)/.test(app),
    'zoom refits when the client actually resizes, not after a guessed delay');
chk(/Math\.abs\(z - editor\.getCurrZoom\(\)\) < 0\.005\) return;/.test(app),
    'zoom fit is a no-op when already correct, so the observer cannot feed back');
chk(/function editorViewportWidth\(\)/.test(app) && /view\.clientWidth/.test(app),
    'zoom fit measures the viewport element, not the engine cached dimension');
chk(/\[0, 60, 200, 500, 900, 1500, 2500\]/.test(app),
    'zoom fit retried across the first seconds, since one measurement is too early');
chk(/Math\.abs\(editor\.getCurrZoom\(\) - lastFitZoom\) > 0\.001\) return;/.test(app),
    'zoom fit stands down once the user has changed the zoom themselves');
chk(/Math\.max\(0\.6,\s*Math\.min\(1\.5,/.test(app),
    'zoom fit clamped between a legible floor and the engine default');
chk(!/#chem-composer-host \.K-Chem-Composer/.test(s),
    'no dead composer rule (the engine puts that class on the host, not a child)');

// 7. profiler CSS fully scoped, no leakage
const css=app.match(/IMPURITY PROFILE \(scoped\) ={4,} \*\/\n([\s\S]*?)\n<\/style>/)[1];
const sels=[...css.matchAll(/^([^{}\n]+)\{/gm)].map(m=>m[1].trim());
chk(sels.length>0&&sels.every(x=>x.includes('#panel-ipcal')),'every profiler selector scoped to #panel-ipcal');
chk(!/:root/.test(css),'profiler declares no :root variables');
for(const v of ['--accent','--accent-dim','--bg-card','--bg-input','--border','--text-muted'])
  chk(new RegExp('#panel-ipcal[^{]*\\{[^}]*'+v+'\\s*:').test(css.replace(/\n/g,'')),'colliding var '+v+' redeclared inside scope');

// 8. structure-editor CSS fully scoped, no leakage
// Selectors are pulled with a brace walker rather than a line regex, because the
// engine sheet is one long line and nests rules inside @supports.
const selectorsOf=t=>{const out=[];let d=0,buf='',i=0;
  while(i<t.length){const c=t[i];
    if(c==='/'&&t[i+1]==='*'){const e=t.indexOf('*/',i+2);i=e<0?t.length:e+2;continue;}
    if(c==='"'||c==="'"){let j=i+1;while(j<t.length&&t[j]!==c){if(t[j]==='\\')j++;j++;}i=j+1;continue;}
    if(c==='{'){const p=buf.trim();if(p&&!p.startsWith('@'))out.push(...p.split(',').map(x=>x.trim()));buf='';d++;i++;continue;}
    if(c==='}'){buf='';d--;i++;continue;}
    buf+=c;i++;}
  return out.filter(Boolean);};
const chemCss=(app.match(/<style id="chem-css">([\s\S]*?)<\/style>/)||[])[1]||'';
const chemCode=chemCss.replace(/\/\*[\s\S]*?\*\//g,'');   // rules only; comments explain the scoping
const chemSels=selectorsOf(chemCss);
chk(chemSels.length>0&&chemSels.every(x=>x.startsWith('#panel-chem')),'every structure-editor selector scoped to #panel-chem');
// Every class the panel's script assigns as a literal must have a rule in the
// panel sheet. A class with no rule renders unstyled and no other check sees it.
const chemAssigned=[...new Set([...(chemApp||'').matchAll(/className\s*=\s*'([^']+)'/g)].flatMap(m=>m[1].split(/\s+/)))];
const chemOrphans=chemAssigned.filter(c=>!new RegExp('\\.'+c+'(?![\\w-])').test(chemCode));
chk(chemAssigned.length>0&&chemOrphans.length===0,'every class the structure-editor script assigns has a panel rule (orphans: '+chemOrphans.join(',')+')');
chk(!/:root/.test(chemCode),'structure-editor declares no :root variables');
const chemVars=[...new Set([...chemCode.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map(m=>m[1]))];
chk(chemVars.length>0&&chemVars.every(v=>v.startsWith('--chem-')),
    'structure-editor custom properties all --chem- prefixed (got '+chemVars.join(',')+')');
for(const v of ['--bg','--border','--text','--accent'])
  chk(!new RegExp('(^|[;{\\s])'+v+'\\s*:').test(chemCode),'colliding var '+v+' not redeclared by the structure editor');
if(VEND[2]){
  const engSels=selectorsOf(VEND[2].body);
  const loose=engSels.filter(x=>!x.startsWith('#panel-chem'));
  // Exactly one selector stays global. The engine detects whether its own
  // stylesheet loaded by injecting this span into document.body and reading its
  // computed z-index; scoping it fails that probe and makes the engine inject an
  // @import for an external theme file, which would break the offline guarantee.
  chk(loose.length===1&&loose[0]==='span.K-StyleSheet-Detector',
      'engine sheet scoped to #panel-chem with exactly one documented exemption (got '+JSON.stringify(loose.slice(0,4))+')');
  chk(engSels.length>900,'engine sheet selectors actually walked ('+engSels.length+')');
  chk(!/K-Res-Icon-Color-NotSet/.test(VEND[2].body),'dead colour-swatch rule removed from the engine sheet');
}

// 9. ids unique, static lookups resolve, dynamic lookups null-guarded
const ids=[...app.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
chk(new Set(ids).size===ids.length,'element ids unique');
const looked=[...app.matchAll(/getElementById\(['"]([A-Za-z][\w-]*)['"]\)/g)].map(m=>m[1]);
const dyn=[...app.matchAll(/\.id\s*=\s*['"]([\w-]+)['"]/g)].map(m=>m[1]);
const missing=[...new Set(looked)].filter(x=>!ids.includes(x)&&!dyn.includes(x));
chk(missing.length===0,'all getElementById targets are declared or built at runtime (missing: '+missing+')');

// 10. one theme engine, one key
chk(!/applyTheme|ipcal-theme|chem-theme"/.test(app),'no second theme engine or storage key');
chk((app.match(/reflux-theme/g)||[]).length===2,'single theme key, read and write');
chk((app.match(/class="theme-toggle"/g)||[]).length===1,'one theme toggle control');

// 11. inline handlers resolve
const h=new Set([...app.matchAll(/on(?:click|change|input|keyup|blur)="([A-Za-z_$][\w$]*)\(/g)].map(m=>m[1]));
const def=new Set([...app.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(m=>m[1]));
chk([...h].every(x=>def.has(x)),'inline handlers all defined');
chk(!/on(?:click|change|input|keyup|blur)="/.test(app.match(/id="panel-chem"[\s\S]*?\n  <\/div>/)?.[0]||''),
    'structure-editor panel binds no inline handlers');

// 12. what a screen reader gets. The label-to-field links are made at run time and
// checked in reflux_behave.cjs; the announced result boxes are plain markup.
for(const id of ['ch-results','sol-results','ymb-summary','unit-results','eq-results'])
  chk(new RegExp('id="'+id+'" class="result-box" aria-live="polite"').test(app),id+' announces its result');

console.log('\n'+(fails.length?fails.length+' FAILURES':'ALL GREEN'));
process.exit(fails.length?1:0);
