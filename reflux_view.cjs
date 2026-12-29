// Layout checks, run in a real browser.
//
// reflux_behave.cjs drives the page under jsdom, which parses and scripts but does no
// layout: every getBoundingClientRect there is zero, so nothing it asserts can
// see a box. reflux_checks.cjs can only read the CSS text and confirm a rule was
// written, not that it produced the size it was written for. This file closes
// that gap by driving headless Chrome over the DevTools protocol and measuring
// the boxes the browser actually produced.
//
// No dependency is added for it. Node's global WebSocket speaks CDP directly and
// the browser is one already installed on the machine, so this stays inside the
// project's no-runtime-dependency rule the same way jsdom does for the others.
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');

const FILE = process.argv[2] || 'reflux.html';
const DIR = path.dirname(path.resolve(FILE));
const url = f => 'file:///' + path.resolve(DIR, f).replace(/\\/g, '/');

let fails = [];
const chk = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fails.push(m); };

// Chrome and Edge are the same engine here; either will do. CHROME_PATH wins so
// a machine that keeps its browser somewhere else can still run this.
function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find(p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } }) || null;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Port 0 lets the browser pick, and it writes the one it took to DevToolsActivePort
// inside the profile directory. Reading that back beats guessing a free port.
async function readEndpoint(profile, timeoutMs) {
  const f = path.join(profile, 'DevToolsActivePort');
  for (const deadline = Date.now() + timeoutMs; Date.now() < deadline;) {
    try {
      const [port, wsPath] = fs.readFileSync(f, 'utf8').split('\n');
      if (port && wsPath) return 'ws://127.0.0.1:' + port.trim() + wsPath.trim();
    } catch (e) { /* not written yet */ }
    await sleep(60);
  }
  throw new Error('browser never reported a debugging port');
}

// Minimal CDP client: one socket, one id counter, one map of pending replies.
function connect(endpoint) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(endpoint);
    const pending = new Map();
    let nextId = 0;
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      const p = pending.get(msg.id);
      if (!p) return;                       // an event, not a reply we asked for
      pending.delete(msg.id);
      msg.error ? p.reject(new Error(msg.method + ': ' + msg.error.message)) : p.resolve(msg.result);
    };
    ws.onerror = () => reject(new Error('could not reach the browser on ' + endpoint));
    ws.onopen = () => resolve({
      send(method, params, sessionId) {
        const id = ++nextId;
        return new Promise((res, rej) => {
          pending.set(id, { resolve: res, reject: rej });
          ws.send(JSON.stringify({ id, method, params: params || {}, sessionId }));
        });
      },
      close() { try { ws.close(); } catch (e) {} },
    });
  });
}

// A page, sized and pointed at one file. width/height drive the layout viewport;
// `touch` flips the pointer media feature so the pointer:coarse rules apply, which
// is the whole point of checking them - they are invisible to a desktop pointer.
async function open(cdp, target, { width, height, touch }) {
  await cdp.send('Emulation.setDeviceMetricsOverride',
    { width, height, deviceScaleFactor: 1, mobile: !!touch }, target);
  // pointer:coarse follows from the input devices the page believes it has, not
  // from setEmulatedMedia - that one only covers features like prefers-color-scheme.
  // Turning on touch emulation is what actually makes the coarse rules apply.
  await cdp.send('Emulation.setTouchEmulationEnabled',
    { enabled: !!touch, maxTouchPoints: 5 }, target);   // must be 1-16 even when disabling
  return async function goto(href) {
    await cdp.send('Page.navigate', { url: href }, target);
    // Rather than wait on the load event, poll for the document to be complete.
    // reflux.html pulls three CDN scripts that simply fail when the machine is
    // offline, and waiting on load would then hang until the timeout.
    for (let i = 0; i < 200; i++) {
      const r = await evaluate(cdp, target, 'document.readyState');
      if (r === 'complete' || r === 'interactive') break;
      await sleep(50);
    }
    await sleep(250);                       // let the tab's own boot script settle
  };
}

async function evaluate(cdp, target, expression) {
  const r = await cdp.send('Runtime.evaluate',
    { expression, returnByValue: true, awaitPromise: true }, target);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' :: ' + expression.slice(0, 80));
  return r.result.value;
}

// Reads a box until it is in view and has held still for three readings, then
// returns it. The deadline is only how long a genuinely broken page takes to
// fail; a working page leaves as soon as the movement stops.
async function settledInView(read, deadlineMs = 10000) {
  let last = null, stable = 0, box = null;
  for (const end = Date.now() + deadlineMs; Date.now() < end && stable < 3;) {
    box = await read();
    const left = box && box.visible ? box.left : null;
    stable = left !== null && left === last ? stable + 1 : 0;
    last = left;
    await sleep(50);
  }
  return box;
}

// The editor boots lazily on first activation and fits its zoom a frame later, so
// this waits for the tab to report itself ready rather than guessing at a delay.
async function measureChem(cdp, target, goto) {
  await goto(url(path.basename(FILE)) + '#chem');
  for (let i = 0; i < 60; i++) {
    if (await evaluate(cdp, target,
      '!!(window.refluxChem && window.refluxChem.isReady && window.refluxChem.isReady())')) break;
    await sleep(100);
  }
  // The engine settles its client width on its own schedule - headless took well
  // over a second - and the refit follows it. So wait for the drawn size to stop
  // moving rather than for a delay picked out of the air.
  const read = () => evaluate(cdp, target, `(() => {
    const c = document.querySelector('.K-Chem-Editor-Client');
    const ed = window.refluxChem && window.refluxChem.getEditor && window.refluxChem.getEditor();
    if (!c || !ed) return null;
    return {canvas: Math.round(c.getBoundingClientRect().width),
            client: ed.getClientDimension().width,
            zoom: +ed.getCurrZoom().toFixed(3)};
  })()`);
  let last = -1, stable = 0, m = null;
  for (let i = 0; i < 80 && stable < 3; i++) {
    m = await read();
    const w = m ? m.canvas : -1;
    stable = (w > 0 && w === last) ? stable + 1 : 0;
    last = w;
    await sleep(100);
  }
  return m;
}

// Fills the page enough to show every kind of text: answers, the large figure, a
// warning, and the parts of the impurity tab that only exist once a mode is set.
const FILL = `(() => {
  const set=(id,v)=>{const e=document.getElementById(id);e.value=v;
    for(const t of ['input','change'])e.dispatchEvent(new Event(t,{bubbles:true}));};
  set('ch-basis-wt','100');set('ch-basis-pur','98');
  while(chReagents.length<3)addChReagent();
  Object.assign(chReagents[0],{name:'Reagent A',ratioType:'wt/wt',ratio:'0.5',purity:'99'});
  Object.assign(chReagents[1],{name:'Reagent B',ratioType:'wt/wt',ratio:'1.25',purity:'100'});
  Object.assign(chReagents[2],{name:'Reagent C',ratioType:'mol/mol',ratio:'1.1',purity:'100'});
  renderChReagents();calcCharge();
  set('subMode','mode1');
})()`;

// Text against what is behind it, as rendered. A gradient counts at its worst
// colour. The editor's own controls are the engine's and are left out.
const CONTRAST = `(() => {
  const rgb=s=>[...s.matchAll(/rgba?\\(([^)]+)\\)/g)].map(m=>m[1].split(',').map(Number)).filter(c=>c.length<4||c[3]>=0.99);
  const lum=c=>{const f=c.slice(0,3).map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);});
    return 0.2126*f[0]+0.7152*f[1]+0.0722*f[2];};
  const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
  const behind=e=>{for(;e;e=e.parentElement){const s=getComputedStyle(e),g=rgb(s.backgroundImage);
    if(g.length)return g;const c=rgb(s.backgroundColor);if(c.length)return c;}return [[255,255,255]];};
  const low=[];let seen=0;
  for(const e of document.querySelectorAll('body *')){
    if(e.closest('#chem-composer-host,script,style,svg'))continue;
    const r=e.getBoundingClientRect(),s=getComputedStyle(e);
    if(!r.width||!r.height||s.visibility==='hidden')continue;
    const field=e.matches('select,input:not([type=radio],[type=checkbox],[type=file])');
    if(!field&&![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;
    const c=rgb(s.color)[0];if(!c)continue;seen++;
    const w=Math.min(...behind(e).map(b=>ratio(c,b)));
    if(w<4.5)low.push((e.id||e.className||e.tagName)+' '+w.toFixed(2));
  }
  return {seen,low:[...new Set(low)].slice(0,4)};
})()`;

// Anything drawn past the right-hand edge of the tray it lies in.
const ESCAPED = `(() => [...document.querySelectorAll('.calc-panel.active :is(input,select,button,table,.result-value)')]
  .filter(e=>{const t=e.closest('.card,.step,.chem-card'),r=e.getBoundingClientRect();
    return t&&r.width&&!e.closest('.scroll-x,#chem-composer-host')&&r.right>t.getBoundingClientRect().right;})
  .map(e=>e.id||e.className||e.tagName).slice(0,4))()`;

(async () => {
  const bin = findBrowser();
  if (!bin) {
    console.log('FAIL  a Chrome or Edge build to measure in');
    console.log('\nNo browser found. Set CHROME_PATH to one, or install Chrome/Edge.');
    process.exit(1);
  }

  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'reflux-view-'));
  const proc = spawn(bin, [
    '--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-background-networking',    '--allow-file-access-from-files',
  ], { stdio: 'ignore' });

  let cdp;
  try {
    cdp = await connect(await readEndpoint(profile, 15000));
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);

    const TABS = ['charge', 'solution', 'ymb', 'units', 'agiscale', 'equation', 'ipcal', 'chem'];

    // ---- phone, touch pointer -------------------------------------------------
    let goto = await open(cdp, sessionId, { width: 375, height: 812, touch: true });
    await goto(url(path.basename(FILE)));

    const sizes = await evaluate(cdp, sessionId, `(() => {
      const box = s => { const e=document.querySelector(s); if(!e) return null;
        const r=e.getBoundingClientRect(); return {w:Math.round(r.width), h:Math.round(r.height)}; };
      return {coarse: matchMedia('(pointer:coarse)').matches,
              toggle: box('.theme-toggle'), tab: box('.tab-btn'),
              input: box('.field input'), footer: box('.footer a')};
    })()`);

    chk(sizes.coarse, 'browser reports a coarse pointer, so the touch rules are live');
    const big = (b, n) => chk(!!b && b.h >= 44 && b.w >= 44, n + ' is at least 44x44 (got ' +
      (b ? b.w + 'x' + b.h : 'missing') + ')');
    big(sizes.toggle, 'theme toggle');
    big(sizes.tab, 'tab button');
    big(sizes.input, 'field input');
    big(sizes.footer, 'footer link');

    // Every tab laid out at phone width without pushing the document sideways.
    // A single overflowing element makes the whole page pan, which is the most
    // common way a layout breaks on a phone and the one jsdom can never see.
    for (const t of TABS) {
      const over = await evaluate(cdp, sessionId,
        `(location.hash='#${t}', document.documentElement.scrollWidth - document.documentElement.clientWidth)`);
      chk(over <= 0, 'no sideways scroll on #' + t + ' at 375px (overflow ' + over + 'px)');
    }

    // The same for the trays inside the page: a wide control can poke out of its
    // tray and still not widen the document.
    await evaluate(cdp, sessionId, FILL);
    const out = [];
    for (const t of TABS) {
      await evaluate(cdp, sessionId, `switchTab('${t}')`);
      out.push(...await evaluate(cdp, sessionId, ESCAPED));
    }
    chk(out.length === 0, 'nothing pokes out of its tray at 375px (' + out + ')');

    // Deep-linking to a late tab has to bring it into the scrolling bar, or the
    // page opens with no visible active state at all.
    // The bar scrolls smoothly, so the tab glides in over some 300ms, later on a
    // busy machine. A reading taken on a clock races that, so wait for the glide
    // itself to end.
    await goto(url(path.basename(FILE)) + '#ipcal');
    const deep = await settledInView(() => evaluate(cdp, sessionId, `(() => {
      const a=document.querySelector('.tab-btn.active'); if(!a) return null;
      const r=a.getBoundingClientRect();
      return {text:a.textContent.trim(), left:Math.round(r.left), right:Math.round(r.right),
              visible: r.left >= -1 && r.right <= document.documentElement.clientWidth + 1};
    })()`));
    chk(deep && deep.text === 'Impurity Profile', 'deep link activates the right tab');
    chk(deep && deep.visible, 'active tab is scrolled into view on a deep link (left ' +
      (deep ? deep.left : '?') + 'px)');

    // The editor draws a fixed 900x1500 sheet, and at the engine's default 1.5x
    // that rendered 1350px wide on every screen - a phone saw a fifth of it. The
    // size is computed by the engine at runtime, so this is the one layer that
    // can confirm the fit actually happened rather than that we asked for it.
    const chemPhone = await measureChem(cdp, sessionId, goto);
    chk(chemPhone && chemPhone.zoom < 1.5,
      'editor zoom fitted down from the 1.5x default at 375px (got ' +
      (chemPhone ? chemPhone.zoom : 'no editor') + ')');
    chk(chemPhone && chemPhone.canvas < 1350,
      'editor sheet is no longer 1350px wide on a phone (got ' +
      (chemPhone ? chemPhone.canvas + 'px' : '?') + ')');

    // A real refresh, with the focus still in a name field. Browsers put form
    // values back by themselves too, so this is the layer that sees the two meet.
    await goto(url(path.basename(FILE)) + '#equation');
    const TYPED = `[document.querySelector('#ch-basis-wt').value, document.querySelector('#ch-results').textContent,
      document.querySelector('#eq-variables input').value].join('|')`;
    const sum = await evaluate(cdp, sessionId, `(() => { const e=document.querySelector('#ch-basis-wt'); e.value='12.34';
      e.dispatchEvent(new Event('input',{bubbles:true}));
      if (!chReagents.length) addChReagent(); updCR(chReagents[0].id,'ratio','1'); document.querySelector('#eq-variables input').select();
      return document.querySelector('#ch-results').textContent; })()`);
    await cdp.send('Input.insertText', { text: 'half' }, sessionId);
    await cdp.send('Page.reload', {}, sessionId);
    await sleep(1200);
    const back = await evaluate(cdp, sessionId, TYPED);
    chk(/Net target wt/.test(sum) && back === '12.34|' + sum + '|half', 'inputs are back after a real refresh, with their result (got ' + back + ')');

    // ---- desktop --------------------------------------------------------------
    goto = await open(cdp, sessionId, { width: 1440, height: 900, touch: false });
    await goto(url(path.basename(FILE)) + '#charge');

    const fields = await evaluate(cdp, sessionId,
      `[...document.querySelectorAll('#panel-charge .field')].map(f=>Math.round(f.getBoundingClientRect().width))`);
    chk(fields.length > 0 && Math.max(...fields) <= 240,
      'no field is wider than its 240px cap at 1440px (widest ' + Math.max(...fields) + 'px)');

    // The toolbox itself: two rows of four drawers, the open one marked in yellow,
    // answers side by side, and the figure to charge the largest thing among them.
    await evaluate(cdp, sessionId, FILL);
    const look = await evaluate(cdp, sessionId, `(() => {
      const at=(s,k)=>[...document.querySelectorAll(s)].map(e=>Math.round(e.getBoundingClientRect()[k]));
      const paint=s=>{const e=document.querySelector(s);return e?getComputedStyle(e).backgroundColor:'missing';};
      const size=s=>parseFloat(getComputedStyle(document.querySelector(s)).fontSize);
      return {rows:new Set([...document.querySelectorAll('.tab-btn')].map(e=>e.offsetTop)).size,
              cols:new Set(at('.tab-btn','left')).size,
              res:at('#ch-results .res:not(.res-basis)','top'),
              open:paint('.tab-btn.active .tape'),shut:paint('.tab-btn:not(.active) .tape'),
              warn:paint('#ch-results .warn-tag'),
              key:size('#ch-results .result-value.key'),plain:size('#ch-results .result-value:not(.key)')};
    })()`);
    chk(look.rows === 2 && look.cols === 4, 'eight drawers in two rows of four (got ' + look.rows + ' rows, ' + look.cols + ' across)');
    chk(look.res.length === 3 && look.res[0] === look.res[1], 'reagent answers sit side by side (tops ' + look.res + ')');
    chk(look.key >= look.plain * 1.5, 'amount to charge is set large (' + look.key + ' vs ' + look.plain + 'px)');
    const yellow = 'rgb(255, 210, 26)';
    chk(look.open === yellow && look.shut !== yellow, 'the open drawer, and only that, has the yellow label');
    chk(look.warn === yellow, 'a warning is a yellow tag, never red (got ' + look.warn + ')');

    // Text must be readable on whatever it lies on, on every tab in both themes.
    for (const theme of ['light', 'dark']) {
      await evaluate(cdp, sessionId, `document.documentElement.setAttribute('data-theme','${theme}')`);
      await sleep(250);                     // colours that fade settle first
      const low = [];
      let seen = 0;
      for (const t of TABS) {
        await evaluate(cdp, sessionId, `switchTab('${t}')`);
        const r = await evaluate(cdp, sessionId, CONTRAST);
        seen += r.seen;
        low.push(...r.low.map(x => t + ': ' + x));
      }
      chk(seen > 200 && low.length === 0, theme + ' text stands out from its background at 4.5:1 or better (' +
        seen + ' pieces; ' + low.slice(0, 4) + ')');
    }

    // The equation field opts out of that cap through :has(). If :has() ever stops
    // matching, this is what notices - the cap would silently shrink the editor.
    await goto(url(path.basename(FILE)) + '#equation');
    const eq = await evaluate(cdp, sessionId, `(() => {
      const f=document.querySelector('#panel-equation .field:has(.eq-input)');
      return f ? Math.round(f.getBoundingClientRect().width) : null;
    })()`);
    chk(eq !== null && eq > 240, 'equation field stays exempt from the cap (got ' + eq + 'px)');

    // Even a desktop panel is narrower than the 1350px the default zoom produced,
    // so the sheet used to pan sideways here too. Fitted, it should sit flush.
    const chemDesk = await measureChem(cdp, sessionId, goto);
    // Flush, not merely "not wider": a sheet left zoomed out to phone scale would
    // satisfy a one-sided bound while wasting most of a desktop panel.
    chk(chemDesk && Math.abs(chemDesk.canvas - chemDesk.client) <= 2,
      'editor sheet fills the panel width at 1440px (' +
      (chemDesk ? chemDesk.canvas + ' vs ' + chemDesk.client : 'no editor') + ')');

    // ---- splash page ----------------------------------------------------------
    goto = await open(cdp, sessionId, { width: 375, height: 812, touch: true });
    await goto(url('index.html'));
    const splash = await evaluate(cdp, sessionId, `(() => {
      const box = s => { const e=document.querySelector(s); if(!e) return null;
        const r=e.getBoundingClientRect(); return {w:Math.round(r.width), h:Math.round(r.height)}; };
      return {overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              toggle: box('.theme-toggle'), open: box('.lede .open-all'), footer: box('.footer a'),
              cards: document.querySelectorAll('.tool').length,
              columns: getComputedStyle(document.querySelector('.grid')).gridTemplateColumns.split(' ').length};
    })()`);
    chk(splash.overflow <= 0, 'splash does not scroll sideways at 375px (overflow ' + splash.overflow + 'px)');
    big(splash.toggle, 'splash theme toggle');
    big(splash.open, 'splash open-toolbox button');
    big(splash.footer, 'splash footer link');
    chk(splash.columns === 1, 'splash cards collapse to one column at 375px (got ' + splash.columns + ')');
    for (const theme of ['light', 'dark']) {
      await evaluate(cdp, sessionId, `document.documentElement.setAttribute('data-theme','${theme}')`);
      await sleep(250);
      const r = await evaluate(cdp, sessionId, CONTRAST);
      chk(r.seen > 15 && r.low.length === 0, 'splash ' + theme + ' text stands out from its background (' + r.low + ')');
    }
    chk(splash.cards === TABS.length, 'splash still shows one card per tab (got ' + splash.cards + ')');

    cdp.close();
  } catch (err) {
    console.log('FAIL  the browser run completed');
    console.log('      ' + err.message);
    fails.push('browser run');
    if (cdp) cdp.close();
  } finally {
    try { proc.kill(); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }

  console.log('\n' + (fails.length ? fails.length + ' FAILURES' : 'ALL GREEN'));
  process.exit(fails.length ? 1 : 0);
})();
