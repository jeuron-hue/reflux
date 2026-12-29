const fs=require('fs'), {JSDOM}=require('jsdom');
let fails=[]; const chk=(c,m)=>{console.log((c?'PASS  ':'FAIL  ')+m); if(!c)fails.push(m);};

// Minimal but realistic LabSolutions ASCII export
const mk=(name,id,peaks)=>['[Header]','Application Name\tLabSolutions','','[Sample Information]',
 'Sample Name\t'+name,'Sample ID\t'+id,'','[Peak Table(PDA-Ch1)]','# of Peaks\t'+peaks.length,
 'Peak#\tR.Time\tArea\tHeight\tArea%',
 ...peaks.map((p,i)=>`${i+1}\t${p[0]}\t${p[1]}\t1000\t0.0`),''].join('\n');

const FIX = [
  {n:'SMP-A', i:'A1', p:[[4.80,1000],[10.00,900000],[12.50,4000],[15.00,1000]]},
  {n:'SMP-B', i:'B1', p:[[4.80,1200],[10.00,950000],[12.50,8000]]},
];

let html=fs.readFileSync(process.argv[2]||'reflux.html','utf8').replace(/<script src="https:\/\/[^"]+"[^>]*><\/script>/g,'');
// strip the vendored structure-editor engine: 2.7MB of third-party code this
// suite does not exercise, whose composer needs a canvas jsdom does not have.
html=html.replace(/<script id="chem-lib-[a-z]+">[\s\S]*?<\/script>/g,'');
html=html.replace(/<style id="chem-theme-css">[\s\S]*?<\/style>/g,'');
const errs=[];
// Every delimited export ends in `new Blob([text])`, so replacing Blob is the
// cheapest way to read back exactly what the download would have contained.
// Reassigning window.Blob does not disturb window.File, which keeps its own
// reference to the internal class, so the file-input path still parses.
const exportsSeen=[];
// Just enough of ExcelJS to read back what each cell was given.
const sheets=[];
class FakeWorkbook{
  constructor(){this.xlsx={writeBuffer:()=>Promise.resolve('xlsx')};}
  addWorksheet(){
    const rows=[],cols={},cell=(r,c)=>(r[c]=r[c]||{value:null});
    const ws={rows,addRow:v=>rows.push(v.map(value=>({value}))),getColumn:i=>(cols[i]=cols[i]||{}),
      getRow:n=>({getCell:c=>cell(rows[n-1],c-1),eachCell:(a,b)=>rows[n-1].forEach((x,i)=>(b||a)(x,i+1))})};
    sheets.push(ws);return ws;
  }
}
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',
  beforeParse(w){w.ExcelJS={Workbook:FakeWorkbook};w.XLSX={utils:{},writeFile(){}};w.math={evaluate:e=>0};
    w.Blob=class{constructor(parts){exportsSeen.push(parts.join(''));}};
    w.URL.createObjectURL=()=>'blob:stub'; w.URL.revokeObjectURL=()=>{};
    w.HTMLAnchorElement.prototype.click=function(){};// downloads are not navigations here
    w.onerror=(m)=>errs.push(String(m));
    w.addEventListener('error',e=>errs.push(String(e.message)));}});
const {window}=dom,d=window.document;

// ---- results and exports must not outlive the file set they describe -------
// Removing or reordering a sample after Calculate used to leave lastGroups in
// place while the exports took their column headers from the live file list.
// Header and data then described different samples, so every number was filed
// under the wrong sample name with no error and, on a reorder, no change in
// column count to give it away. renderAll() is now the choke point that
// invalidates, and the exports read the sample list captured at calculation
// time rather than the live one.
function stalenessPhase(){
  d.getElementById('clearAll').click();
  const three=[{n:'STL-A',i:'A',p:[[10.00,900000],[12.50,1111]]},
               {n:'STL-B',i:'B',p:[[10.00,900000],[12.50,2222]]},
               {n:'STL-C',i:'C',p:[[10.00,900000],[12.50,3333]]}]
    .map(f=>new window.File([mk(f.n,f.i,f.p)],f.n+'.txt',{type:'text/plain'}));
  const fi=d.getElementById('fileInput');
  Object.defineProperty(fi,'files',{value:three,configurable:true});
  fi.dispatchEvent(new window.Event('change',{bubbles:true}));
  setTimeout(()=>{
    chk(d.getElementById('resultsSection').hasAttribute('hidden'),'loading files clears the previous results');
    d.getElementById('runBtn').click();
    chk(!d.getElementById('resultsSection').hasAttribute('hidden'),'3-sample calculation ran ("'+d.getElementById('runError').textContent+'")');

    exportsSeen.length=0;
    d.getElementById('exportTsv').click();
    chk(exportsSeen.length===1,'TSV export wrote one file');
    const grid=exportsSeen[0].replace(/^﻿/,'').split('\r\n').map(r=>r.split('\t'));
    const hdrW=grid[0].length;
    // The invariant the defect broke: one header cell above every data cell.
    const ragged=grid.filter(r=>r.length>1&&r.length!==hdrW);
    chk(ragged.length===0,'every export row is the header width ('+hdrW+', '+ragged.length+' ragged)');
    const colA=grid[0].indexOf('STL-A'), colB=grid[0].indexOf('STL-B');
    chk(colA>0&&colB>colA,'export header carries the samples in order');
    const dataRow=grid.find(r=>r.length===hdrW&&/1111/.test(r.join('\t')));
    chk(!!dataRow,'marker area 1111 present in the export');
    chk(!!dataRow&&dataRow.slice(colA,colB).join('|').includes('1111'),
        'STL-A marker area sits under the STL-A header, not a neighbour');

    // Remove the first sample and export again without pressing Calculate.
    d.querySelectorAll('#filesContainer > .sample-card button.danger')[0].click();
    chk(d.getElementById('resultsSection').hasAttribute('hidden'),'removing a sample hides the stale results');
    exportsSeen.length=0;
    d.getElementById('exportTsv').click();
    chk(exportsSeen.length===0,'export after a removal writes nothing until Calculate is pressed again');
    d.getElementById('copyTsv').click();
    chk(exportsSeen.length===0,'clipboard copy after a removal is refused too');

    // Reorder is the same defect with matching column widths, so the output
    // looks perfectly well formed while every label is one column out.
    d.getElementById('runBtn').click();
    chk(!d.getElementById('resultsSection').hasAttribute('hidden'),'recalculated after the removal');
    const navs=[...d.querySelectorAll('#filesContainer > .sample-card')[0].querySelectorAll('button')]
      .filter(b=>b.className!=='danger');
    chk(navs.length>=2,'reorder controls present on the sample card');
    navs[1].click();// move the first sample down
    chk(d.getElementById('resultsSection').hasAttribute('hidden'),'reordering samples hides the stale results');
    exportsSeen.length=0;
    d.getElementById('exportTsv').click();
    chk(exportsSeen.length===0,'export after a reorder writes nothing until Calculate is pressed again');

    // The deliberate exclusion: a rename relabels a column, it does not move
    // one, so the standing results stay valid and must survive.
    d.getElementById('runBtn').click();
    const nameInp=d.querySelector('#filesContainer > .sample-card input[type=text]');
    chk(!!nameInp,'sample name field present');
    nameInp.value='STL-Renamed';
    nameInp.dispatchEvent(new window.Event('change',{bubbles:true}));
    chk(!d.getElementById('resultsSection').hasAttribute('hidden'),
        'renaming a sample keeps the results: it relabels a column, it does not move one');

    settingsPhase().catch(e=>chk(false,'settings phase ran to the end ('+e.message+')')).then(()=>{
      console.log('\n'+(fails.length?fails.length+' FAILURES':'ALL GREEN'));
      process.exit(fails.length?1:0);
    });
  },300);
}

// ---- number formats, several signals, settings and warnings ----------------
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const change=(el,val)=>{if(val!==undefined)el.value=val;el.dispatchEvent(new window.Event('input',{bubbles:true}));el.dispatchEvent(new window.Event('change',{bubbles:true}));};
const load=async(list)=>{
  d.getElementById('clearAll').click();
  const inp=d.getElementById('fileInput');
  Object.defineProperty(inp,'files',{value:list.map(([n,t])=>new window.File([t],n,{type:'text/plain'})),configurable:true});
  inp.dispatchEvent(new window.Event('change',{bubbles:true}));
  await wait(120);
};
const peaksOf=card=>[...d.querySelectorAll('#filesContainer > .sample-card')[card].querySelectorAll('tbody tr')].map(r=>[...r.children].map(c=>c.textContent.replace(/,/g,'')).join('/')).join(' ');
const parseMsg=()=>d.getElementById('parseError').hidden?'':d.getElementById('parseError').textContent;
const shown=()=>!d.getElementById('resultsSection').hidden;
const run=()=>{d.getElementById('runBtn').click();return shown();};
const agilent=(...tables)=>['Data file:,x.D','Sample name:,GC-1','',...tables].join('\n');
async function settingsPhase(){
  // One peak table, four ways of writing the same numbers.
  await load([['comma.txt',mk('DC','1',[['10,250','900000'],['12,500','1.234,5']])]]);
  chk(peaksOf(0)==='1/10.250/900000 2/12.500/1235','decimal commas are read as decimals ("'+peaksOf(0)+'")');
  await load([['thousands.txt',mk('TH','1',[['10.250','900,000'],['12.500','1,234']])]]);
  chk(peaksOf(0)==='1/10.250/900000 2/12.500/1234','thousands commas are read as thousands ("'+peaksOf(0)+'")');
  await load([['bad.txt',mk('BAD','1',[['10.250','900000'],['12.500','12,34'],['13.000','n.a.']])]]);
  chk(peaksOf(0)==='1/10.250/900000'&&/2 rows .*left out/.test(parseMsg()),'a number that cannot be read is left out and said so ("'+parseMsg()+'")');
  await load([['quoted.csv',agilent('RT [min],Area','"10,250","900000"','"12,500","1234,5"',',,Sum')]]);
  chk(peaksOf(0)==='1/10.250/900000 2/12.500/1235','quoted decimal commas in a CSV are read ("'+peaksOf(0)+'")');
  await load([['split.csv',agilent('RT [min],Area','10,250,900000','12,500,1234')]]);
  chk(peaksOf(0)===''&&/2 rows .*left out/.test(parseMsg()),'a CSV row split at its decimal comma is refused, not read one column off');

  // Two signals. The first is used, and the page says there was another.
  await load([['two.csv',agilent('RT [min],Area','10.0,900000','12.0,500',',,Sum','RT [min],Area','20.0,777',',,Sum')]]);
  chk(peaksOf(0)==='1/10.000/900000 2/12.000/500','the first signal is read');
  chk(/2 peak tables \(signals\) found; only the first was used/.test(parseMsg()),'a second signal is reported ("'+parseMsg()+'")');
  await load([['nosum.csv',agilent('RT [min],Area','10.0,900000','RT [min],Area','20.0,777')]]);
  chk(peaksOf(0)==='1/10.000/900000','without a Sum row the second signal is not mixed into the first');

  // Settings that shape the table clear it when they change.
  const smp=(n,extra)=>[n+'.txt',mk(n,'1',[['5.00',60],['10.00',900000],['12.50',4000],...(extra||[])])];
  await load([smp('S1'),smp('S2'),smp('BLK')]);
  const roleOf=i=>d.querySelectorAll('#filesContainer .role-select')[i];
  change(roleOf(2),'blank');
  const refSel=()=>d.querySelector('#refContainer select'),specIn=()=>d.querySelector('#refContainer input');
  for(const [what,go] of [['reference peak',()=>change(refSel(),'12.5')],['spec limit',()=>change(specIn(),'0.1')],
      ['RRT rounding',()=>change(d.getElementById('groupDp'),'3')],['subtraction mode',()=>change(d.getElementById('subMode'),'mode1')]]){
    chk(run(),'calculation ran before changing the '+what);
    go();
    chk(!shown(),'changing the '+what+' clears the old table');
  }
  change(refSel(),'10');change(d.getElementById('groupDp'),'2');change(specIn(),'');

  // A blank that is loaded but not in use.
  const warn=()=>d.getElementById('refWarn').hidden?'':d.getElementById('refWarn').textContent;
  run();chk(/no blank is assigned to S1 \(1\); S2 \(1\)/.test(warn()),'samples without a blank are named ("'+warn()+'")');
  change(d.getElementById('subMode'),'none');run();
  chk(/a blank is loaded but blank subtraction is off/.test(warn()),'a blank that is loaded and not used is reported');
  change(d.getElementById('subMode'),'mode1');
  change(d.getElementById('rtTolerance'),'0.050');change(d.getElementById('negHandling'),'show');
  chk(run(),'calculation ran before applying the blank');
  [...d.querySelectorAll('#subSettingsContainer button')].find(b=>/^Apply/.test(b.textContent)).click();
  chk(!shown(),'applying a blank clears the old table');
  chk(d.getElementById('rtTolerance').value==='0.050'&&d.getElementById('negHandling').value==='show','applying a blank to all samples keeps the tolerance and the negative handling');
  run();chk(!/no blank is assigned|not used/.test(warn()),'no such warning once every sample has its blank');

  // Colours belong to the cell, so an unadjusted sample keeps its own.
  const sel=[...d.querySelectorAll('#subSettingsContainer select')].filter(x=>/^blank-/.test(x.id));
  change(sel[1],'');run();
  const head=[...d.querySelectorAll('#resultTable thead tr')[0].children].map(c=>c.textContent);
  const tds=[...d.querySelectorAll('#resultTable tbody tr')].flatMap(r=>[...r.children].map((c,i)=>[head[i],c.className]));
  chk(tds.some(([h,c])=>h==='S1'&&/cell-/.test(c))&&!tds.some(([h,c])=>h==='S2'&&/cell-/.test(c)),'only the blank-adjusted sample is coloured');
  const loose=[...d.querySelectorAll('#refContainer select, #refContainer input, #subSettingsContainer select, #subSettingsContainer input')].filter(e=>!e.id||!d.querySelector('label[for="'+e.id+'"]'));
  chk(loose.length===0,'reference, spec and blank fields all have labels tied to them');

  await limitsAndRows();

  // Exports: numbers as numbers, and names that cannot run as formulas.
  await load([['f.txt',mk('=1+1','-5',[['5.00',60],['10.00',900000]])]]);
  run();sheets.length=0;d.getElementById('exportXlsx').click();
  const rows=sheets[0].rows,col=rows[2].map(c=>c.value),ref=rows.find(r=>/Ref/.test(r[col.indexOf('RT')]&&r[col.indexOf('RT')].numFmt||''));
  chk(rows.slice(3,-2).flat().every(c=>c.value===''||typeof c.value==='number'),'every data cell in the Excel export is a number');
  chk(!!ref&&ref[col.indexOf('RT')].value===10&&ref[col.indexOf('Area')].value===900000&&ref[0].numFmt==='0.00','the reference peak keeps its mark as a number format');
  exportsSeen.length=0;d.getElementById('exportCsv').click();
  const top=exportsSeen[0].replace(/^\uFEFF/,'').split('\r\n').map(r=>r.split(','));
  chk(top[0][1]==="'=1+1",'a sample name that starts like a formula is written as text');
  chk(top[1][1]==='-5','a negative number is not touched');

  const ver=fs.readFileSync(process.argv[2]||'reflux.html','utf8').match(/APP_VER="([^"]+)"/)[1];
  chk(decodeURIComponent(d.getElementById('bugReport').href).includes('Reflux version: '+ver),'the bug report carries the current version');
  chk(errs.length===0,'no uncaught errors in the settings phase ('+errs.slice(0,2)+')');
}

// ---- limits compared as rounded, and one row per impurity ------------------
const table=()=>{const t=[...d.querySelectorAll('#resultTable tbody tr')];
  return t.map(r=>[...r.children].map(c=>c.textContent));};
const flagged=()=>[...d.querySelectorAll('#resultTable td.spec-exceed')].map(c=>c.textContent);
async function limitsAndRows(){
  change(d.getElementById('subMode'),'none');change(d.getElementById('groupDp'),'2');
  const specs=()=>[...d.querySelectorAll('#refContainer input')];
  // Areas add up to 1,000,000, so an area of 1004 is 0.1004 %.
  const small=[['8.00',1004],['8.50',1049],['9.00',1050],['11.00',1490],['12.00',1500]];
  const big=1000000-small.reduce((a,p)=>a+p[1],0);
  await load([['lim.txt',mk('LIM','1',[...small,['10.00',big]])]]);
  const over=lim=>{change(specs()[0],lim);run();return flagged().join(' ');};
  chk(over('0.10')==='0.105 0.149 0.150','a limit of 0.10 compares at two decimals: 0.1004 and 0.1049 meet it, 0.105 does not (flagged '+flagged()+')');
  chk(over('0.1')==='0.150','a limit of 0.1 compares at one decimal: 0.149 meets it, 0.150 does not (flagged '+flagged()+')');
  chk(over('0.100')==='0.105 0.105 0.149 0.150','a limit of 0.100 compares at three decimals (flagged '+flagged()+')');
  chk(over('0')===['0.100','0.105','0.105','0.149','0.150'].join(' '),'a limit of 0 flags every impurity (flagged '+flagged()+')');
  chk(over('')==='','no limit, no flag');
  change(d.getElementById('areaPctMode'),'ref');
  chk(over('0.10')==='0.106 0.106 0.150 0.151','the limit is rounded the same way against the reference (flagged '+flagged()+')');
  change(d.getElementById('areaPctMode'),'both');
  // The field keeps 0.10 as typed when a rename rebuilds it; 0.1 would loosen it.
  change(specs()[0],'0.10');
  change(d.querySelector('#filesContainer > .sample-card input[type=text]'),'LIM2');
  chk(specs()[0].value==='0.10','a rename keeps the limit as typed (got '+specs()[0].value+')');
  // The shown figure rounds the same way as the compared one: 0.105 is 0.11.
  change(d.getElementById('areaPctDp'),'2');run();
  chk(flagged()[0]==='0.11','a half rounds up on screen too (got '+flagged()[0]+')');
  change(d.getElementById('areaPctDp'),'3');

  const ref=['10.00',900000];
  const labels=()=>table().map(r=>r[0]);
  // Columns: label, then RRT, RT, Area, Area%Total, Area%vsRef per sample.
  const rrts=()=>table().map(r=>r.filter((_,i)=>i%5===1).join('/'));
  const five=async(...sets)=>{await load(sets.map((p,i)=>['g'+i+'.txt',mk('G'+i,'1',[...p,ref])]));run();return rrts().join(' ');};
  let got=await five([['9.54',500]],[['9.56',500]]);
  chk(got==='0.9540/0.9560 1.0000/1.0000','0.954 and 0.956 are one row (got '+got+')');
  got=await five([['9.53',500]],[['9.59',500]]);
  chk(labels().join()==='0.96,1.00','a row is named by the mean of its RRTs, 0.956 here (got '+labels()+')');
  got=await five([['9.51',500]],[['9.61',500]]);
  chk(got==='0.9510/0.9610 1.0000/1.0000','exactly 0.01 apart still counts as one row (got '+got+')');
  got=await five([['9.50',500]],[['9.62',500]]);
  chk(got==='0.9500/ /0.9620 1.0000/1.0000','0.012 apart is two rows (got '+got+')');
  got=await five([['9.50',500]],[['9.56',500]],[['9.62',500]]);
  chk(got==='0.9500/0.9560/ //0.9620 1.0000/1.0000/1.0000','a row never spans more than the width, however many samples (got '+got+')');
  // Two peaks the column separated in one run are two impurities. The other sample
  // holds only the later one, which must not land beside the earlier.
  got=await five([['9.51',500],['9.54',700]],[['9.54',600]]);
  chk(got==='0.9510/ 0.9540/0.9540 1.0000/1.0000','two peaks in one sample stay in two rows, each beside its match (got '+got+')');
  chk(labels().join()==='0.95,,1.00','rows with the same label show it once (got '+labels()+')');
  got=await five([['9.50',500]],[['9.59',500]],[['9.61',500]]);
  chk(got==='0.9500// /0.9590/0.9610 1.0000/1.0000/1.0000','the closest peaks join first (got '+got+')');
  got=await five([['9.541',500]],[['9.549',500]]);
  change(d.getElementById('groupDp'),'3');run();
  chk(rrts().join(' ')==='0.9541/0.9549 1.0000/1.0000','0.0008 apart is one row at a width of 0.001 (got '+rrts()+')');
  change(d.getElementById('groupDp'),'2');

  // Mode 2 matches the blank by RRT and had the same fault at the edges.
  await load([['s.txt',mk('S','1',[['9.54',5000],ref])],['b.txt',mk('B','1',[['9.56',1000],['9.80',10]])]]);
  change(d.querySelectorAll('#filesContainer .role-select')[1],'blank');
  change(d.getElementById('subMode'),'mode2');
  change(d.querySelector('#subSettingsContainer input[type=text]'),'10');
  [...d.querySelectorAll('#subSettingsContainer button')].find(b=>/^Apply/.test(b.textContent)).click();
  run();
  chk(table()[0][3]==='4000','a blank peak at 0.956 is taken off the sample peak at 0.954 (area '+table()[0][3]+')');
  await load([['s.txt',mk('S','1',[['9.54',5000],ref])],['b.txt',mk('B','1',[['9.66',1000]])]]);
  change(d.querySelectorAll('#filesContainer .role-select')[1],'blank');
  change(d.querySelector('#subSettingsContainer input[type=text]'),'10');
  [...d.querySelectorAll('#subSettingsContainer button')].find(b=>/^Apply/.test(b.textContent)).click();
  run();
  chk(table()[0][3]==='5000','a blank peak further off than the width is not (area '+table()[0][3]+')');
  change(d.getElementById('subMode'),'none');
}

// drive the real file-input path
const files=FIX.map(f=>new window.File([mk(f.n,f.i,f.p)],f.n+'.txt',{type:'text/plain'}));
const inp=d.getElementById('fileInput');
Object.defineProperty(inp,'files',{value:files,configurable:true});
inp.dispatchEvent(new window.Event('change',{bubbles:true}));

setTimeout(()=>{
  chk(/2 file/.test(d.getElementById('fileCount').textContent),'2 files parsed ("'+d.getElementById('fileCount').textContent.trim()+'")');
  chk(d.getElementById('parseError').hasAttribute('hidden'),'no parse error');
  chk(d.querySelectorAll('#filesContainer > .sample-card').length===2,'2 file cards rendered');chk(d.getElementById('refContainer').children.length===2,'2 reference-peak selectors rendered');

  d.getElementById('runBtn').click();
  chk(d.getElementById('runError').hasAttribute('hidden'),'no run error');
  chk(!d.getElementById('resultsSection').hasAttribute('hidden'),'results shown');

  const tbl=d.getElementById('resultTable');
  const rows=[...tbl.querySelectorAll('tbody tr')].map(r=>[...r.children].map(c=>c.textContent.trim()));
  chk(rows.length>=4,'result rows produced ('+rows.length+')');

  const flat=rows.map(r=>r.join('|'));
  // reference peak defaults to largest area (10.00 min) -> RRT 1.0000 must exist
  chk(flat.some(r=>/\b1\.0000\b/.test(r)),'RRT 1.0000 present (reference peak resolved)');
  // 12.50/10.00 = 1.25
  chk(flat.some(r=>/\b1\.2500\b/.test(r)),'RRT 1.2500 computed correctly');
  // 4.80/10.00 = 0.48
  chk(flat.some(r=>/\b0\.4800\b/.test(r)),'RRT 0.4800 computed correctly');
  // Area% vs ref for SMP-B 12.50 peak = 8000/800000 = 1.000
  chk(flat.some(r=>/\b0\.444\b/.test(r)),'Area% vs Ref arithmetic correct (4000/900000 = 0.444)');
  chk(flat.some(r=>/\b100\.000\b/.test(r)),'reference peak reads 100.000 vs Ref');
  chk(!flat.some(r=>/NaN|undefined/.test(r)),'no NaN/undefined in table');

  // TSV export path (pure string, no CDN lib needed)
  d.getElementById('copyTsv').click();
  chk(true,'copy TSV did not throw');


  // ---- Mode 2 (RRT matching) blank subtraction: the v4 Area% defect path ----
  const roles=[...d.querySelectorAll('#filesContainer .role-select')];
  chk(roles.length===2,'role selectors present');
  roles[1].value='blank'; roles[1].dispatchEvent(new window.Event('change',{bubbles:true}));
  const sub=d.getElementById('subMode');
  sub.value='mode2'; sub.dispatchEvent(new window.Event('change',{bubbles:true}));
  setTimeout(()=>{
    const bsel=[...d.querySelectorAll('#subSettingsContainer select')]
      .find(x=>[...x.options].some(o=>/SMP-B/.test(o.textContent)));
    chk(!!bsel,'blank-assignment selector located');
    bsel.value=[...bsel.options].find(o=>/SMP-B/.test(o.textContent)).value;
    bsel.dispatchEvent(new window.Event('change',{bubbles:true}));
    chk(bsel.value!=='','blank actually assigned');
    // Mode 2 requires the blank's own reference RT
    const rtIn=[...d.querySelectorAll('#subSettingsContainer input[type=text], #subSettingsContainer input:not([type])')][0];
    chk(!!rtIn,'blank reference-RT input present');
    rtIn.value='10'; rtIn.dispatchEvent(new window.Event('input',{bubbles:true}));
    rtIn.dispatchEvent(new window.Event('change',{bubbles:true}));
    d.getElementById('runBtn').click();
    chk(d.getElementById('runError').hidden,'mode 2 ran without error ("'+d.getElementById('runError').textContent+'")');
    const r2=[...d.getElementById('resultTable').querySelectorAll('tbody tr')].map(x=>[...x.children].map(c=>c.textContent.trim()).join('|'));
    chk(r2.length>0,'mode 2 produced rows');
    // v4 defect: with the blank over-subtracting the reference peak, both Area%
    // denominators went <=0, every Area% cell returned NaN and formatted blank.
    const cells=[...d.getElementById('resultTable').querySelectorAll('tbody td')].map(c=>c.textContent.trim());
    const pctCells=cells.filter(c=>/^-?\d+\.\d{3}$/.test(c));
    chk(pctCells.length>0,'Area% populated under blank over-subtraction (v4 fix intact, '+pctCells.length+' cells)');
    chk(!d.getElementById('refWarn').hasAttribute('hidden'),'over-subtraction warning surfaced');
    chk(!/NaN|undefined/.test(r2.join(' ')),'no NaN under blank subtraction');

    // ---- structure editor: the empty-canvas guard ----------------------
    // Rendering and image export need a real canvas, so they are verified in a
    // browser, not here. What is testable in jsdom is the guard in front of
    // them: every export path must refuse an empty drawing with a warning
    // rather than reaching the engine.
    window.switchTab('chem');
    setTimeout(()=>{
      const st=d.getElementById('chem-status');
      let threw=false;
      try{ ['chem-btn-copy','chem-btn-png','chem-btn-svg','chem-btn-clean']
             .forEach(id=>d.getElementById(id).click()); }catch(e){ threw=true; }
      chk(!threw,'export buttons guard the empty canvas instead of throwing');
      // A handler that throws inside jsdom event dispatch never reaches the
      // try/catch above, so the guard is only really proven by the error log.
      chk(errs.length===0,'no uncaught errors from the export guards ('+errs.slice(0,2)+')');
      chk(st.className==='warn','empty-canvas guard raises a warning status');
      chk(d.getElementById('chem-export-area').children.length===0,'no orphan render host left behind');
      stalenessPhase();
    },0);
  },200);
},400);
