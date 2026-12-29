const fs=require('fs'), {JSDOM}=require('jsdom');
let fails=[];
const chk=(c,m)=>{console.log((c?'PASS  ':'FAIL  ')+m); if(!c)fails.push(m);};

let html=fs.readFileSync(process.argv[2]||'reflux.html','utf8');
// strip CDN tags; stub the three libs so the page can boot offline
html=html.replace(/<script src="https:\/\/[^"]+"[^>]*><\/script>/g,'');
// strip the vendored structure-editor engine for the same reason: it is 2.7MB
// of third-party code this suite does not test, and its composer needs a real
// canvas. Removing it also exercises the panel's engine-absent path.
html=html.replace(/<script id="chem-lib-[a-z]+">[\s\S]*?<\/script>/g,'');
html=html.replace(/<style id="chem-theme-css">[\s\S]*?<\/style>/g,'');
const errs=[],alerts=[],books=[];
const {bannedIn}=require('./reflux_words.cjs');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',
  beforeParse(w){
    w.ExcelJS={}; w.alert=m=>alerts.push(String(m));
    // Keeps the rows of every workbook, so what an export holds can be read back.
    w.XLSX={utils:{book_new:()=>({}),aoa_to_sheet:rows=>rows,book_append_sheet:(wb,rows)=>{wb.rows=rows;}},writeFile:wb=>books.push(wb.rows)};
    // Math is layered under the scope so the stub answers to sqrt/min/abs/log
    // /exp. The substitution defect showed up only against real function names:
    // a variable named q used to be rewritten inside sqrt. As in math.js itself,
    // log here is the natural log and ln does not exist.
    w.math={evaluate:(e,s)=>Function('s','with(Math){with(s){return '+e+'}}')(s||{})};
    w.onerror=(m)=>errs.push(String(m));
    w.addEventListener('error',e=>errs.push(String(e.message)));
  }});
const {window}=dom, d=window.document;

chk(errs.length===0,'no uncaught errors on load ('+errs.slice(0,2)+')');

// panels
const panels=[...d.querySelectorAll('.calc-panel')].map(p=>p.id);
chk(panels.length===8,'8 panels present (got '+panels.length+')');
chk(panels.includes('panel-ipcal'),'impurity profile panel present');
chk(panels.includes('panel-chem'),'structure editor panel present');
chk(d.querySelectorAll('.calc-panel.active').length===1,'exactly one panel active on load');
chk(d.getElementById('panel-charge').classList.contains('active'),'charge tab active on load');

// header / footer strings
chk(d.getElementById('app-title').textContent.includes('Reflux'),'title renders Reflux');
chk(/ v\d+\.\d+\.\d+$/.test(d.getElementById('app-title').textContent),'title carries the version');
chk(d.getElementById('footer-copy').textContent.trim()==='\u00a9 Gary Chan','footer carries the bare copyright');
const tapes=[...d.querySelectorAll('.tab-btn')].map(b=>b.querySelector('.tape')?b.querySelector('.tape').textContent:'');
chk(tapes.length===8&&tapes.every(Boolean),'every drawer has its label tape ('+tapes+')');
chk(d.getElementById('footer-bug').href.includes('jeuron@gmail.com'),'footer bug link retargeted');
chk(d.getElementById('bugReport').href.includes('jeuron@gmail.com'),'profiler bug link retargeted');
chk(bannedIn(d.body.innerHTML).length===0,'no former-employer or former-tool word in the rendered body');

// tab switching, both directions
window.switchTab('ipcal');
chk(d.getElementById('panel-ipcal').classList.contains('active'),'switch to ipcal activates panel');
chk(d.querySelectorAll('.calc-panel.active').length===1,'still exactly one active after switch');
chk(d.body.classList.contains('wide'),'wide layout applied on ipcal tab');
chk([...d.querySelectorAll('.tab-btn')].filter(b=>b.classList.contains('active')).length===1,'one tab button active');
chk(d.querySelectorAll('.tab-btn')[6].classList.contains('active'),'7th tab button is the active one');
window.switchTab('units');
chk(!d.body.classList.contains('wide'),'wide layout removed leaving ipcal tab');
chk(d.getElementById('panel-units').classList.contains('active'),'switch back works');

// profiler booted: renderAll() populated its containers
chk(d.getElementById('fileCount').textContent.length>0,'profiler renderAll ran (file count rendered)');
chk(d.getElementById('resultsSection').hasAttribute('hidden'),'results hidden before any run');

// theme engine: one toggle drives every panel
const root=d.documentElement;
chk(root.getAttribute('data-theme')==='light','light default');
window.toggleTheme();
chk(root.getAttribute('data-theme')==='dark','toggle -> dark');
chk(window.localStorage.getItem('reflux-theme')==='dark','persisted under reflux-theme');
chk(window.localStorage.getItem('ipcal-theme')===null,'no second theme key written');
chk(window.localStorage.getItem('chem-theme')===null,'no third theme key written');
window.toggleTheme();
chk(root.getAttribute('data-theme')==='light','toggle -> light');

// calculator still computes (charge amount, wt/wt)
const set=(id,v)=>{const e=d.getElementById(id); if(e){e.value=v; e.dispatchEvent(new window.Event('input',{bubbles:true}));} return !!e;};
chk(typeof window.calcCharge==='function','calcCharge exposed');
chk(typeof window.evalEquations==='function','evalEquations exposed');
chk(typeof window.calcUnits==='function','calcUnits exposed');

// The calculator panels keep their state in let-scoped globals, which are not
// window properties, so reach them the way the page itself would.
const ev=(code)=>window.eval(code);

// ---- equation builder: whole-identifier substitution ----------------------
// Names used to be substituted with one unanchored global regex each, so a name
// matched inside longer identifiers and inside the tokens the pass had already
// written. Single-letter names are the natural case in a chemistry tool and
// every one of them collided with some function.
const runEq=(vars,expr)=>{
  ev('eqVars.length=0;eqEqs.length=0;');
  ev('eqVars.push.apply(eqVars,'+JSON.stringify(vars.map(([n,val],i)=>({id:i+1,name:n,value:String(val)})))+');'
    +'eqEqs.push('+JSON.stringify({id:99,name:'',expr})+');');
  window.evalEquations();
  return d.querySelector('#eq-results .result-value').textContent.trim();
};
chk(runEq([['q',16]],'sqrt(q)')==='4','variable q survives sqrt(q) (got "'+runEq([['q',16]],'sqrt(q)')+'")');
chk(runEq([['t',9]],'sqrt(t)')==='3','variable t survives sqrt(t)');
chk(runEq([['n',2]],'min(n, 5)')==='2','variable n survives min(n, 5)');
chk(runEq([['a',-3]],'abs(a)')==='3','variable a survives abs(a)');
chk(runEq([['e',0]],'exp(e)')==='1','variable e survives exp(e)');
// __v0 contains a v, so a variable named v used to rewrite its own tokens.
chk(runEq([['mass',10],['v',2]],'mass / v')==='5','a variable named v does not corrupt the substitution tokens');
chk(runEq([['area',3],['v',4]],'area * v')==='12','v still resolves alongside a longer name');
// Behaviour that must survive the rewrite.
chk(runEq([['mw',100]],'MW * 2')==='200','lookup stays case-insensitive');
chk(runEq([['mass',4]],'mass x 2')==='8','an undefined x still means multiply');
chk(runEq([['x',5]],'x + 1')==='6','a defined x is a variable, not multiplication');
chk(runEq([['mass',2]],'1e3 * mass')==='2000','scientific notation is left alone');

// ---- user text is escaped, never interpolated ----------------------------
// These panels build markup as strings, so a quote or an angle bracket in any
// name field used to break out of the attribute it was written into.
const inject='"><img src=x onerror=alert(1)>';
ev('chReagents.length=0;');window.addChReagent();
const rid=ev('chReagents[0].id');
window.updCR(rid,'name',inject);
window.updCR(rid,'ratioType','wt/wt');
chk(d.querySelectorAll('#ch-reagents img').length===0,'reagent name escaped in the form');
chk(d.querySelector('#ch-reagents input[type=text]').value===inject,'reagent name round-trips through the escape unchanged');
set('ch-basis-wt','100');window.updCR(rid,'ratio','1');window.calcCharge();
chk(d.querySelectorAll('#ch-results img').length===0,'reagent name escaped in the results');
chk(d.getElementById('ch-results').textContent.includes('<img'),'the results show the name as text');

ev('ymbSteps.length=0;');window.addYmbStep();
window.updYmb(ev('ymbSteps[0].id'),'title',inject);window.renderYmb();
chk(d.querySelectorAll('#ymb-steps img').length===0,'block title escaped');
chk(d.querySelector('#ymb-steps .title-input').value===inject,'block title round-trips unchanged');

runEq([['<img src=y onerror=alert(2)>',1]],'1+1');
chk(d.querySelectorAll('#eq-variables img, #eq-equations img, #eq-results img').length===0,'variable name escaped in the scope pill and results');
const exprInject='<img src=z onerror=alert(3)>';
runEq([['mass',1]],exprInject);
chk(d.querySelectorAll('#eq-equations img, #eq-results img').length===0,'equation expression escaped');
chk(d.querySelector('#eq-equations .eq-input').value===exprInject,'equation expression round-trips unchanged');

// ---- unit converter: wt% is a mass basis, so it needs the density --------
// wt% is grams per 100 g of solution; g/L is per litre. One litre weighs
// 1000*density grams, so density is the bridge. Assuming 1 g/mL silently
// understated every non-aqueous solvent, and Solution Prep already asks for it.
const conv=(from,to,val,dens)=>{
  d.getElementById('unit-cat').value='concentration';
  window.updateUnitOptions();
  d.getElementById('unit-value').value=String(val);
  d.getElementById('unit-density').value=String(dens);
  d.getElementById('unit-from').value=from;
  d.getElementById('unit-to').value=to;
  window.calcUnits();
  return d.querySelector('#unit-results .result-value').textContent.trim();
};
chk(!!d.getElementById('unit-density'),'unit converter exposes a solution density field');
chk(conv('wt%','g/L',1,1.0)==='10 g/L','1 wt% at 1.00 g/mL is 10 g/L (got "'+conv('wt%','g/L',1,1.0)+'")');
chk(conv('wt%','g/L',1,1.33)==='13.3 g/L','1 wt% in DCM at 1.33 g/mL is 13.3 g/L, not 10');
chk(conv('wt%','g/L',1,0.87)==='8.7 g/L','1 wt% in toluene at 0.87 g/mL is 8.7 g/L');
chk(conv('g/L','wt%',13.3,1.33)==='1 wt%','g/L back to wt% divides by the density');
chk(conv('g/L','mg/L',1,1.33)==='1000 mg/L','density does not touch the volume-basis units');

// ---- numbers keep their figures -------------------------------------------
const near=(a,b,rel)=>Math.abs(a-b)<=Math.abs(b)*(rel||1e-9);
const val=(box,label)=>{const l=[...d.querySelectorAll(box+' .result-line')].find(x=>x.querySelector('.result-label').textContent===label);return l?l.querySelector('.result-value').textContent.trim():null;};
const text=id=>d.getElementById(id).textContent;
const lastBook=()=>books[books.length-1];
const cellOf=(rows,label,col)=>{const r=rows.find(x=>x[0]===label);return r?r[col===undefined?1:col]:undefined;};
chk(window.fmt(0.00125)==='0.00125','a small number keeps its figures (got '+window.fmt(0.00125)+')');
chk(window.fmt(0.012345)==='0.01235'&&window.fmt(12.34567)==='12.3457'&&window.fmt(0.5,1)==='0.5','other sizes format as before');

// ---- charge amount --------------------------------------------------------
const charge=(basis,reagent)=>{
  ev('chReagents.length=0;');window.addChReagent();
  const id=ev('chReagents[0].id');
  Object.entries({'ch-basis-wt':'','ch-basis-pur':'100','ch-basis-mw':'','ch-basis-dens':'',...basis}).forEach(([k,x])=>{d.getElementById(k).value=x;});
  Object.entries(reagent).forEach(([k,x])=>window.updCR(id,k,x));
  window.calcCharge();
};
charge({'ch-basis-wt':'100'},{ratioType:'vol/wt',ratio:'1',purity:'50',density:'1'});
chk(val('#ch-results','Volume to charge (50% purity)')==='200 mL','volume to charge carries the purity (100 g x 1 mL/g / 50 % = 200 mL)');
chk(val('#ch-results','Net target volume')==='100 mL','the net volume is still shown, under its own name');
chk(val('#ch-results','Gross wt (50% purity)')==='200 g','weight and volume to charge agree at 1 g/mL');
books.length=0;window.exportCharge();
let chRow=lastBook().find(r=>r[1]==='vol/wt'),chHead=lastBook().find(r=>r[0]==='Reagent');
chk(chRow[chHead.indexOf('Weight to charge (g)')]===200&&chRow[chHead.indexOf('Volume to charge (mL)')]===200,'charge export holds the answers, not only the inputs');
charge({'ch-basis-wt':'100'},{ratioType:'wt/wt',ratio:'1',purity:'0'});
chk(/Purity must be above 0/.test(text('ch-results'))&&!/Gross wt/.test(text('ch-results')),'0 % reagent purity is refused, not read as 100 %');
charge({'ch-basis-wt':'100'},{ratioType:'wt/wt',ratio:'1',purity:'-50'});
chk(/Purity must be above 0/.test(text('ch-results')),'negative reagent purity is refused');
charge({'ch-basis-wt':'100','ch-basis-pur':'0'},{ratioType:'wt/wt',ratio:'1'});
chk(/Basis: Purity must be above 0/.test(text('ch-results')),'0 % basis purity is refused');
charge({'ch-basis-wt':'100'},{ratioType:'wt/wt',ratio:'-2'});
chk(/Ratio must be above 0/.test(text('ch-results')),'a negative ratio is refused');

// ---- solution prep --------------------------------------------------------
const mode=(m,i)=>window.setSolMode(m,d.querySelectorAll('#panel-solution .mode-btn')[i]);
mode('dilution',1);
set('sol-stock-conc','50');set('sol-target-conc','10');set('sol-target-vol','1000');
chk(val('#sol-results','Stock volume')==='200 mL','g/L dilution: 1000 x 10 / 50 = 200 mL');
d.getElementById('sol-dil-unit').value='wt%';window.calcSolution();
chk(/density/.test(text('sol-results'))&&d.getElementById('sol-dil-dens').style.display==='flex','wt% dilution asks for the densities');
set('sol-stock-dens','1.525');set('sol-target-dens','1.109');
// 1000 mL x 1.109 = 1109 g holding 110.9 g; that is 221.8 g of 50 % stock, 145.443 mL
chk(val('#sol-results','Stock volume')==='145.4426 mL','wt% dilution carries both densities (got '+val('#sol-results','Stock volume')+')');
chk(val('#sol-results','Stock mass')==='221.8 g'&&val('#sol-results','Diluent mass')==='887.2 g','wt% dilution gives both masses');
books.length=0;window.exportSolution();
chk(near(cellOf(lastBook(),'Stock Vol (mL)'),1109*10/50/1.525),'dilution export uses the same calculation as the screen');
mode('solid',0);
set('sol-conc','10');set('sol-vol','100');set('sol-purity','50');
books.length=0;window.exportSolution();
chk(cellOf(lastBook(),'Net mass (g)')===1&&cellOf(lastBook(),'Gross mass (g)')===2,'solid export holds the answers');
set('sol-purity','0');
chk(/Purity must be above 0/.test(text('sol-results')),'0 % solute purity is refused');
mode('molarity',2);
const mol=o=>['mc-mass','mc-conc','mc-vol','mc-mw'].forEach((k,i)=>{d.getElementById(k).value=o[i];});
mol(['','0.0001','0.123','131.17']);window.molCalcSolve();window.molCalcSolve();
chk(/consistent/.test(text('sol-results'))&&!/Inconsistent/.test(text('sol-results')),'pressing Calculate twice on a small mass stays consistent');
chk(near(+d.getElementById('mc-mass').value,0.0001*0.123*131.17),'the solved field holds the full figure, not the rounded one shown');
mol(['','5,5','1','100']);window.molCalcSolve();
chk(/point for decimals/.test(text('sol-results'))&&d.getElementById('mc-mass').value==='','a decimal comma is refused, not read as 5');

// ---- yield ----------------------------------------------------------------
const yieldBlock=(o,outs)=>{
  ev('ymbSteps.length=0;');window.addYmbStep();
  const id=ev('ymbSteps[0].id');
  window.setBlockMode(id,o.blockMode||'yield');
  Object.entries({inMode:'net',...o}).forEach(([k,x])=>{if(k!=='blockMode')window.updYmb(id,k,x);});
  outs.forEach((x,i)=>{if(i)window.addOutput(id);const oid=ev('ymbSteps[0].outputs['+i+'].id');window.updOutput(id,oid,'mode','net');Object.entries(x).forEach(([k,y])=>window.updOutput(id,oid,k,y));});
  return id;
};
yieldBlock({blockMode:'mixed',inNet:'100',inMW:'100',outMW:'200'},[{name:'Product',net:''},{name:'Mother liquor',net:'97'}]);
chk(/not counted: enter the product amount/.test(text('ymb-summary'))&&!/97/.test(text('ymb-summary')),'a blank product is not replaced by the mother liquor ("'+text('ymb-summary')+'")');
yieldBlock({inNet:'100'},[{net:'90'}]);
chk(/weight recovery/.test(text('ymb-summary'))&&/no MW was entered/.test(text('ymb-summary')),'without MW the figure is called a weight recovery and says why');
yieldBlock({inNet:'100',inMW:'100'},[{net:'90'}]);
chk(/molar yield needs both MWs/.test(text('ymb-summary'))&&!/Cumulative/.test(text('ymb-summary')),'one MW alone gives no yield');
let yid=yieldBlock({inNet:'100',inMW:'100',outMW:'200',inName:inject},[{net:'150',name:inject}]);
chk(val('#ymb-summary','Cumulative')==='75%','molar yield: (150/200)/(100/100) = 75 %');
chk(d.querySelectorAll('#panel-ymb img').length===0&&text('ymb-summary').includes('<img'),'input and output names are escaped in the yield results');
window.setBlockMode(yid,'mixed');
chk(d.querySelectorAll('#panel-ymb img').length===0,'names are escaped in mixed mode too');
window.addOutput(yid);window.updOutput(yid,ev('ymbSteps[0].outputs[1].id'),'name','Cake');
window.setBlockMode(yid,'yield');
chk(d.querySelectorAll('#ymb-steps .output-block').length===1,'yield mode shows the product alone');
window.setBlockMode(yid,'mixed');
chk(d.querySelectorAll('#ymb-steps .output-block').length===2&&ev('ymbSteps[0].outputs[1].name')==='Cake','switching to yield and back keeps the other outputs');
books.length=0;window.exportYmb();
chk(near(cellOf(lastBook(),'Molar yield (%)'),75)&&near(cellOf(lastBook(),'Cumulative (%)'),75),'yield export holds the yields');

// ---- unit converter -------------------------------------------------------
d.getElementById('unit-cat').value='temperature';window.updateUnitOptions();
set('unit-value','-400');
chk(/below absolute zero/.test(text('unit-results')),'-400 degrees C is refused');
set('unit-value','-273.15');
chk(!/below absolute zero/.test(text('unit-results')),'absolute zero itself is allowed');
d.getElementById('unit-cat').value='mass';window.updateUnitOptions();
d.getElementById('unit-from').value='kg';d.getElementById('unit-to').value='g';set('unit-value','2.5');
books.length=0;window.exportUnits();
chk(cellOf(lastBook(),'To')===2500&&cellOf(lastBook(),'To',2)==='g','unit export holds the answer');
d.getElementById('unit-cat').value='pressure';window.updateUnitOptions();
set('pres-kgf','1');
chk(near(+d.getElementById('pres-hpa').value,1013.25+980.665,1e-5),'1 kgf/cm2 gauge is 1993.9 hPa absolute');
set('pres-kgf','-5');
chk(/below absolute vacuum/.test(text('unit-results'))&&d.getElementById('pres-hpa').value==='','a pressure below vacuum is refused and the other fields cleared');

// ---- agitation ------------------------------------------------------------
const agi=(visc,imp,crit,o={})=>window.calcAgiPure(300,300,300,imp,o.dt||0.4,crit===undefined?3:crit,1000,visc,o.up||1000,o.nq===undefined?null:o.nq,1.5);
// Read off the thesis by hand, not off the page: Table 3-10, one per impeller.
chk(near(window.agiNp('D6',200),3.58)&&near(window.agiNp('P4',1000),1.09)&&near(window.agiNp('CD6',10000),2.80)&&near(window.agiNp('HE3',100),0.738),'Np equals the measured table at a tabulated Reynolds number');
chk(near(window.agiNp('P4',500),1.21),'Np for P-4 at Re 500 is the value the raw readings support, 1.21');
// Single raw readings from the appendix, worked from torque: Np = 2 pi M/(rho N^2 D^5).
const fromTorque=(imp,dInch,rpm,inLbf,sg,cP)=>{const D=dInch*0.0254,n=rpm/60,Np=2*Math.PI*inLbf*0.1129848/(sg*1000*n*n*D**5);return window.agiNp(imp,sg*1000*n*D*D/(cP/1000))/Np-1;};
[['D6',7.99,199,26.7,1.32,386],['P4',9.50,190,18.85,1.34,505],['HE3',9.51,511.5,48.1,1.37,1434],['CD6',8.78,169.5,22.4,1.25,52.4]].forEach(x=>{
  const e=100*fromTorque(...x);chk(Math.abs(e)<3,x[0]+': a raw torque reading at '+x[2]+' rpm is matched within 3 % ('+e.toFixed(1)+' %)');
});
chk(near(window.agiNp('P4',1),43.2)&&near(window.agiNp('HE3',2),13.6)&&near(window.agiNp('D6',0.5),121.4),'laminar Np is the measured constant over Re');
['HE3','P4','D6','CD6'].forEach(k=>{let ok=true,prev=null;for(let x=-1;x<6;x+=0.01){const re=10**x,y=window.agiNp(k,re)*re;if(prev!==null&&!(y>=prev*(1-1e-12)&&y<prev*1.1))ok=false;prev=y;}chk(ok,k+': Np is continuous and never falls faster than 1/Re, so equal P/V has one answer');});
chk(near(window.agiNp('D6',5e6),5.74),'above Re 200,000 Np is held at its last value');
let ag=agi(500,'P4');
chk(ag.small.Re<1000&&ag.small.Np!==ag.large.Np,'the viscous case really has a different Np at each scale');
chk(near(ag.large.PV,ag.small.PV,1e-6),'equal power per volume gives equal power per volume at 500 cP ('+ag.small.PV.toFixed(3)+' and '+ag.large.PV.toFixed(3)+' kW/m3)');
// Re 200 to about 3,900: Np 3.58 to 4.70, so the speed is (3.58/4.70)^(1/3) = 0.913 of the 2/3 rule.
ag=agi(360,'D6');
chk(near(ag.small.Re,200)&&near(ag.large.N/(300*Math.pow(1/10,2/3)),0.913,2e-3),'a Rushton from Re 200 needs 8.7 % less speed than the 2/3 rule says');
// Laminar at both scales: P/V goes with N^2 alone, so the speed does not change.
ag=agi(1e9,'P4',3,{up:1e6});
chk(near(ag.large.N,300,1e-6)&&ag.nLabel==='0.000'&&near(ag.large.PV,ag.small.PV,1e-6),'laminar at both scales, equal P/V keeps the same speed (got '+ag.large.N.toFixed(1)+' rpm, exponent '+ag.nLabel+')');
chk(near(agi(500,'user').large.N,300*Math.pow(1/10,2/3))&&agi(500,'user').nLabel==='2/3','a user-defined Np keeps the plain 2/3 exponent');
chk(near(agi(500,'P4',2).large.N,30),'the other criteria are untouched: equal tip speed at R = 10 is 300/10 rpm');
chk(near(agi(1,'P4',3,{dt:0.33}).small.D,99),'the impeller diameter follows the D/T typed in');
chk(agi(1,'P4').small.Q===null&&agi(1,'P4').large.SoA===null,'no flow number, no flow figures');
chk(near(agi(1,'P4',3,{nq:0.5}).small.Q,0.00432)&&near(agi(1,'P4',3,{nq:0.5}).small.Vc,0.0611155,1e-5),'0.5 x 5 /s x 0.12^3 is 0.00432 m3/s, 0.0611 m/s over a 0.3 m tank');
// on the page
const agiPick=k=>{d.getElementById('agi-type').value=k;window.calcAgi();};
chk([...d.querySelectorAll('#agi-type option')].map(o=>o.value).join()==='HE3,P4,D6,CD6,user','only impellers with measured data are offered, and User Defined');
chk(d.getElementById('agi-Nq').value===''&&d.getElementById('agi-Np').value==='','no Nq or Np is filled in for the user');
chk(/Enter the Nq/.test(text('agi-results'))&&!/Pumping Rate|Bulk Velocity|Scale of Agitation/.test(text('agi-results')),'without an Nq the flow rows are left out and the page says why');
chk(/University of Dayton, 2014/.test(text('agi-source')),'the source of the power numbers is on the page');
set('agi-Nq','0.5');
chk(/Pumping Rate/.test(text('agi-results'))&&/same Nq is used/.test(text('agi-results')),'with an Nq the flow rows appear, with their limit');
set('agi-Nq','0');
chk(/Nq\) must be above 0/.test(text('agi-results')),'an Nq of 0 is refused');
set('agi-Nq','');
chk(!/measured at D\/T/.test(text('agi-results')),'no D/T warning for the pitched blade at 0.4');
set('agi-dt','0.5');
chk(/measured at D\/T 0\.40 only/.test(text('agi-results')),'a D/T away from the tested one is flagged');
set('agi-dt','1.2');
chk(/must be below 1/.test(text('agi-results')),'an impeller wider than the tank is refused');
set('agi-dt','0.4');agiPick('D6');
chk(/measured at D\/T 0\.34 only/.test(text('agi-results')),'the Rushton warning names its own tested D/T');
agiPick('user');
chk(/Enter the power number/.test(text('agi-results'))&&text('agi-source')===''&&d.getElementById('agi-np-field').style.display==='','User Defined asks for an Np and claims no source');
set('agi-Np','1.27');
chk(/1\.27/.test(text('agi-results'))&&/same Np is used/.test(text('agi-results')),'User Defined works with an Np alone');
agiPick('P4');set('agi-visc','2000');set('agi-Nq','0.5');
const shown=[...d.querySelectorAll('#agi-results tbody tr')].map(t=>t.cells[0].textContent);
books.length=0;alerts.length=0;window.exportAgi();
const agiRow=n=>books[0].find(x=>x[0]===n);
chk(shown.length===17&&shown.every(agiRow),'the export has every row the screen has');
chk(near(agiRow('Power/Volume')[2],agiRow('Power/Volume')[3],1e-6)&&/Dayton/.test(agiRow('Source')[1])&&!!agiRow('Note'),'the export carries the same figures, the notes and the source');
set('agi-Nq','');set('agi-visc','');books.length=0;alerts.length=0;window.exportAgi();
chk(books.length===0&&alerts.length===1,'agitation export refuses when there is no result');
set('agi-visc','1');

// ---- equation builder: functions, capitals, staleness ---------------------
chk(runEq([],'log(100)')==='2','log is base 10, as the panel says (got '+runEq([],'log(100)')+')');
chk(runEq([],'ln(exp(1))')==='1','ln is the natural log');
chk(runEq([],'log(8, 2)')==='3','log(x, base) still works');
chk(runEq([['log',7]],'log + 1')==='8','a variable named log is still a variable');
chk(runEq([['M',2],['m',50]],'M * 10')==='20'&&runEq([['M',2],['m',50]],'m * 10')==='500','M and m are two variables');
chk(/could be/.test(runEq([['Mw',2],['mW',50]],'mw * 10')),'a name that fits two variables is an error, not a guess');
chk(/Not a plain number/.test(runEq([],'1/0')),'division by zero is an error');
runEq([['mass in',2]],'1 + 1');
chk(/Not usable as a name/.test(text('eq-results')),'a variable name with a space is explained');
runEq([['a',2]],'a * 3');
window.updEqVar(1,'value','5');
chk(/Click Evaluate/.test(text('eq-results')),'changing a variable clears the old result');
const realMath=window.math;
window.math={evaluate:()=>({mathjs:'Unit'})};
chk(/Not a plain number/.test(runEq([],'m * 2')),'a unit is refused: an undefined m is a metre to math.js');
window.math=undefined;
chk(/did not load/.test(runEq([],'1 + 1')),'a missing math library is said in plain words');
window.math=realMath;

// ---- a library that did not load ------------------------------------------
const realXlsx=window.XLSX;window.eval('delete window.XLSX');books.length=0;
['exportCharge','exportSolution','exportYmb','exportUnits','exportAgi','exportEquation'].forEach(f=>{
  alerts.length=0;let threw=false;try{window[f]();}catch(e){threw=true;}
  chk(!threw&&alerts.length===1&&/did not load/.test(alerts[0]),f+' says so when the Excel library is missing');
});
window.XLSX=realXlsx;

// ---- every field has a label tied to it -----------------------------------
const unlabelled=()=>[...d.querySelectorAll('.field input, .field select')].filter(e=>!e.id||!d.querySelector('label[for="'+e.id+'"]'));
charge({'ch-basis-wt':'100'},{ratioType:'mol/mol'});runEq([['a',1]],'a');window.renderEqVars();window.renderEqEqs();window.renderYmb();
const fieldCount=d.querySelectorAll('.field input, .field select').length;
chk(fieldCount>=46&&unlabelled().length===0,'every calculator field has a label tied to it ('+unlabelled().length+' of '+fieldCount+' without)');
const allIds=[...d.querySelectorAll('[id]')].map(e=>e.id);
chk(new Set(allIds).size===allIds.length,'no id is used twice once the rows are built');

// ---- dynamic row ids survive same-tick creation --------------------------
// Rows were keyed on Date.now(), which collides whenever two are created inside
// one millisecond. The collision is not benign: the update helpers find the
// first match and so edit the wrong row, and the remove helpers filter by id
// and delete both. Every add below runs in a single tick, which is exactly the
// case the old scheme could not survive. The clock and Math.random are frozen
// for the length of it: left running, ids built on them miss each other by luck
// about one run in twelve, and the defect passes.
ev('window.__now=Date.now;window.__rnd=Math.random;Date.now=()=>1e12;Math.random=()=>0.25;');
const idsOf=(arr)=>ev(arr+'.map(x=>x.id)');
ev('eqVars.length=0;');window.addEqVariable();window.addEqVariable();window.addEqVariable();
const vids=idsOf('eqVars');
chk(new Set(vids).size===3,'three variables added in one tick get distinct ids (got '+vids+')');
window.updEqVar(vids[1],'name','SECOND');
chk(ev('eqVars.map(v=>v.name).join(",")')===',SECOND,','naming the second variable edits only the second');
window.removeEqVar(vids[1]);
chk(ev('eqVars.length')===2,'removing one variable removes exactly one');

ev('chReagents.length=0;');window.addChReagent();window.addChReagent();
const cids=idsOf('chReagents');
chk(new Set(cids).size===2,'two reagents added in one tick get distinct ids');
window.updCR(cids[1],'name','SECOND');
chk(ev('chReagents.map(r=>r.name).join(",")')===',SECOND','naming the second reagent edits only the second');
window.removeChReagent(cids[0]);
chk(ev('chReagents.length')===1,'removing one reagent removes exactly one');

ev('ymbSteps.length=0;');window.addYmbStep();window.addYmbStep();
const sids=idsOf('ymbSteps');
chk(new Set(sids).size===2,'two blocks added in one tick get distinct ids');
ev('eqEqs.length=0;');window.addEqEquation();window.addEqEquation();
chk(new Set(idsOf('eqEqs')).size===2,'two equations added in one tick get distinct ids');
// Outputs draw on the same source, so their ids cannot collide with each other
// or be confused with the block ids they sit beside.
window.addOutput(sids[0]);window.addOutput(sids[0]);
const oids=ev('ymbSteps[0].outputs.map(o=>o.id)');
chk(new Set(oids).size===3,'three outputs on one block get distinct ids (got '+oids+')');
chk(oids.every(o=>!sids.includes(o)),'output ids do not collide with block ids');
ev('Date.now=window.__now;Math.random=window.__rnd;');

// ---- structure editor -------------------------------------------------
// Its panel initialises on the load event, so everything below runs after a
// tick. The engine is stripped above, so this also proves the panel degrades
// to a message instead of throwing when the drawing engine is unavailable.
const tick=()=>new Promise(r=>setTimeout(r,0));
(async()=>{
  await new Promise(r=>{ if(d.readyState==='complete') r(); else window.addEventListener('load',r); });
  await tick();

  chk(typeof window.refluxChem==='object','refluxChem hook exposed');
  chk(window.refluxChem.isReady()===false,'editor not constructed before the tab is opened');
  chk(d.querySelectorAll('#chem-elpick button').length===9,'9 element chips built without the engine');
  chk(d.querySelectorAll('#chem-templates button').length===10,'10 template buttons built without the engine');
  // Script-built chips must carry the panel's prefixed classes, or they match
  // no rule and render as bare browser buttons (the v2 rename missed them).
  chk([...d.querySelectorAll('#chem-elpick button')].every(b=>b.classList.contains('chem-chip')&&b.classList.contains('chem-el')),'element chips carry chem-chip and chem-el');
  chk([...d.querySelectorAll('#chem-templates button')].every(b=>b.classList.contains('chem-chip')),'template chips carry chem-chip');
  chk(d.getElementById('chem-composer-host').children.length===0,'composer host still empty before activation');
  chk(d.querySelectorAll('#panel-chem [onclick]').length===0,'structure editor binds no inline handlers');

  window.switchTab('chem');
  chk(d.getElementById('panel-chem').classList.contains('active'),'switch to chem activates panel');
  chk(d.body.classList.contains('wide'),'wide layout applied on chem tab');
  chk(d.querySelectorAll('.tab-btn')[7].classList.contains('active'),'8th tab button is the active one');

  await tick();   // MutationObserver -> bootEditor
  const st=d.getElementById('chem-status');
  chk(/did not load/i.test(st.textContent),'engine absent -> panel degrades to a message ("'+st.textContent.slice(0,44)+'")');
  chk(st.className==='warn','degraded status carries the warn class');
  chk(window.refluxChem.isReady()===false,'editor still reports not ready without the engine');
  let threw=false;
  try{ d.querySelectorAll('#chem-templates button')[0].click();
       d.getElementById('chem-btn-png').click();
       d.getElementById('chem-btn-copy').click(); }catch(e){ threw=true; }
  chk(!threw,'template and export buttons are inert, not throwing, without the engine');
  chk(errs.length===0,'still no uncaught errors after driving the degraded panel ('+errs.slice(0,2)+')');

  window.switchTab('units');
  chk(!d.body.classList.contains('wide'),'wide layout removed leaving the chem tab');

  // ---- deep links -------------------------------------------------------
  // index.html points at one tool with reflux.html#<tab>. Both the live
  // hashchange path and the load-time path have to resolve, and an unknown
  // hash has to fall back rather than reach getElementById("panel-<junk>").
  chk(window.location.hash==='#units','switching a tab writes the hash (got "'+window.location.hash+'")');
  window.location.hash='#ipcal';
  window.dispatchEvent(new window.HashChangeEvent('hashchange'));
  chk(d.getElementById('panel-ipcal').classList.contains('active'),'hashchange to #ipcal switches tab');
  window.location.hash='#nosuchtab';
  let hashThrew=false;
  try{ window.dispatchEvent(new window.HashChangeEvent('hashchange')); }catch(e){ hashThrew=true; }
  chk(!hashThrew,'unknown hash does not throw');
  chk(d.getElementById('panel-ipcal').classList.contains('active'),'unknown hash leaves the current tab alone');

  const boot=(hash)=>{
    const dd=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/'+hash,
      beforeParse(w){w.ExcelJS={};w.XLSX={utils:{},writeFile(){}};w.math={evaluate:()=>0};}});
    return dd.window.document;
  };
  chk(boot('#ipcal').getElementById('panel-ipcal').classList.contains('active'),'deep link #ipcal opens that tab on load');
  chk(boot('#chem').getElementById('panel-chem').classList.contains('active'),'deep link #chem opens that tab on load');
  chk(boot('#nosuchtab').getElementById('panel-charge').classList.contains('active'),'unknown hash on load falls back to the default tab');
  chk(boot('').getElementById('panel-charge').classList.contains('active'),'no hash on load opens the default tab');

  // ---- kept inputs ------------------------------------------------------
  // open() is a refresh: a new page given what the last one left in the tab's
  // store. A string that is not passed in is a new tab.
  const open=(kept,blocked)=>{
    const p=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',
      beforeParse(w){
        w.ExcelJS={};w.XLSX={utils:{},writeFile(){}};w.confirm=()=>w.sayYes!==false;
        w.math={evaluate:(e,s)=>Function('s','with(Math){with(s){return '+e+'}}')(s||{})};
        w.bad=[];w.addEventListener('error',e=>w.bad.push(e.message));
        if(blocked)w.Storage.prototype.setItem=()=>{throw new Error('blocked');};
        else if(kept)w.sessionStorage.setItem('reflux-inputs',kept);
      }}).window;
    const D=p.document,q=x=>typeof x==='string'?D.querySelector(x):x;
    const put=(x,val,type)=>{const e=q(x);e.value=val;e.dispatchEvent(new p.Event('input',{bubbles:true}));if(type!=='input')e.dispatchEvent(new p.Event('change',{bubbles:true}));};
    const press=(panel,text)=>[...D.querySelectorAll('#panel-'+panel+' button')].find(b=>b.textContent===text).click();
    const all=s=>[...D.querySelectorAll(s)];
    // Every field and result of one calculator, in order.
    const see=k=>JSON.stringify([all('#panel-'+k+' input,#panel-'+k+' select').map(e=>e.type==='radio'?e.checked:e.value),
      all('#panel-'+k+' .mode-btn.active,#panel-'+k+' .block-mode-btn.active').map(b=>b.textContent),
      all('#panel-'+k+' .result-box,#panel-'+k+' #agi-results').map(e=>e.innerHTML.replace(/data-id="\d+"/g,''))]);
    return{p,D,q,put,press,all,see,kept:()=>p.sessionStorage.getItem('reflux-inputs')};
  };
  const same=(a,b,m)=>{chk(a===b,m);if(a!==b)console.log('      got  '+a+'\n      want '+b);};
  const CALC=['charge','solution','ymb','units','agiscale','equation'];
  const one=open(),fresh={};
  CALC.forEach(k=>{fresh[k]=one.see(k);});
  one.put('#ch-basis-name','A "wet" <b>');one.put('#ch-basis-wt','12.50');one.put('#ch-mass-unit','kg');one.put('#ch-basis-mw','200');
  one.press('charge','+ Add Reagent');
  one.put(one.all('#ch-reagents select')[0],'mol/mol');
  one.all('#ch-reagents .dynamic-row')[0].querySelectorAll('input').forEach((e,i,row)=>one.put(one.all('#ch-reagents .dynamic-row')[0].querySelectorAll('input')[i],['Et3N','1.2','99','101.19','0.726'][i]));
  one.press('solution','Dilution');
  [['#sol-stock-conc','50'],['#sol-target-conc','10'],['#sol-dil-unit','wt%'],['#sol-target-vol','1000'],['#sol-stock-dens','1.525'],['#sol-target-dens','1.109']].forEach(a=>one.put(...a));
  one.put('#ymb-mass-unit','kg');one.press('ymb','Mixed');one.press('ymb','+ Add Output');one.press('ymb','Net Mass');
  one.all('#ymb-steps input[type=number]').forEach((e,i)=>one.put(one.all('#ymb-steps input[type=number]')[i],String(90-i)));
  one.all('#ymb-steps input[type=radio]')[1].click();
  one.put('#unit-cat','concentration');one.put('#unit-value','3');one.put('#unit-from','mol/L');one.put('#unit-to','wt%');one.put('#unit-mw','58.44');
  one.put('#agi-type','D6');one.put('#agi-den','');
  one.press('equation','+ Add Variable');
  ['m','4','k','5'].forEach((x,i)=>one.put(one.all('#eq-variables input')[i],x));
  one.put(one.all('#eq-equations input')[1],'m*k');
  const two=open(one.kept());
  CALC.forEach(k=>{
    chk(one.see(k)!==fresh[k],k+': the test really filled it in');
    chk(two.see(k)===one.see(k),k+': inputs, modes and results are the same after a refresh');
  });
  chk(two.p.bad.length===0,'a refresh with kept inputs throws nothing ('+two.p.bad+')');
  chk(open().see('charge')===fresh.charge,'a new tab opens empty');
  chk(one.p.localStorage.length===0,'typed values never reach localStorage, which outlives the tab');
  chk(new Set(two.all('#ch-reagents .btn-danger').map(b=>b.getAttribute('onclick'))).size===2,'restored rows have an id each');
  two.all('#ch-reagents .btn-danger')[0].click();
  chk(two.all('#ch-reagents .dynamic-row').length===1&&open(two.kept()).all('#ch-reagents .dynamic-row').length===1,'a removed row stays removed');

  // Pressure: the field typed in is the input, the others are rounded from it.
  one.put('#unit-cat','pressure');one.put('#pres-kgf','0.12','input');one.put('#pres-mmhg','37.123','input');
  const pr=open(one.kept());
  const pres=w=>['kgf','mmhg','hpa'].map(k=>w.q('#pres-'+k).value).join()+w.q('#unit-results').textContent;
  same(pres(pr),pres(one),'pressure is worked out again from the field that was typed in');

  // Molarity: a solved field is an answer. Kept as an input it would make four.
  one.press('solution','Molarity');
  one.put('#mc-conc','2','input');one.put('#mc-vol','0.5','input');one.put('#mc-mw','40','input');one.press('solution','Calculate');
  chk(one.q('#mc-mass').value==='40','molarity solved for the mass');
  one.q('#mc-mw').click();
  const mc=open(one.kept());
  chk(mc.q('#mc-mass').value===''&&mc.q('#mc-mw').value==='40','a solved field comes back blank, the typed ones as they were');
  one.put('#mc-mass','7','input');
  chk(open(one.kept()).q('#mc-mass').value==='7','a value typed over the solved one is kept');

  // A name in a row reports only when it is left. Leaving the page counts.
  one.p.switchTab('equation');one.q('#eq-variables input').value='typing';one.q('#eq-variables input').focus();
  one.p.dispatchEvent(new one.p.Event('pagehide'));
  same(open(one.kept()).q('#eq-variables input').value,'typing','a name being typed when the page goes is kept');

  // Clear inputs
  one.p.sayYes=false;const full=one.see('charge');one.press('charge','Clear inputs');
  chk(one.see('charge')===full,'Clear inputs asks first, and No changes nothing');
  one.p.sayYes=true;
  const others=one.see('ymb');one.press('charge','Clear inputs');
  same(one.see('charge'),fresh.charge,'Clear inputs puts the calculator back as it opens');
  chk(one.see('ymb')===others,'and leaves the other calculators alone');
  one.press('solution','Clear inputs');one.press('units','Clear inputs');
  chk(one.q('#sol-molarity').style.display==='block'&&one.q('#unit-cat').value==='pressure','the mode and the category in use stay');
  chk(['#mc-conc','#sol-stock-conc','#pres-kgf','#pres-mmhg','#unit-value'].every(s=>one.q(s).value===''),'every mode of the calculator is cleared');
  ['ymb','agiscale','equation'].forEach(k=>{one.press(k,'Clear inputs');if(k!=='equation')same(one.see(k),fresh[k],k+' clears to how it opens');});
  chk(one.all('#eq-variables input,#eq-equations input').every(e=>e.value===''),'equation clears to one empty row each');
  chk(open(one.kept()).see('charge')===fresh.charge,'cleared stays cleared after a refresh');

  // What comes back is checked, because rows are written into the page as text.
  const odd=JSON.parse(two.kept());
  odd.charge.rows[0].ratio='1"><img id="hack">';odd.charge.rows[0].ratioType='kg/kg';odd.charge.fields['ch-mass-unit']='tonne';odd.ymb.rows='nonsense';
  const od=open(JSON.stringify(odd));
  chk(!od.q('#hack')&&od.all('#ch-reagents input')[1].value===''&&JSON.parse(od.kept()).charge.rows[0].ratioType==='wt/wt','a kept number that is not a number, or an unknown choice, is not used');
  chk(od.q('#ch-mass-unit').value==='g','an unknown unit falls back to the first');
  same(od.see('ymb'),fresh.ymb,'an unreadable calculator opens empty');
  chk(od.see('agiscale')===two.see('agiscale')&&od.p.bad.length===0,'and the rest still come back');
  chk(open('{broken').see('charge')===fresh.charge,'an unreadable store is ignored');
  chk(/stay until you close this tab/.test(two.q('#footer-keep').textContent),'the page says how long inputs stay');
  chk(/does not let the page keep/.test(open(null,true).q('#footer-keep').textContent),'and says so when the browser refuses');

  // Naming a result used to rebuild the equation rows, so the field being moved
  // to was replaced and the next thing typed went nowhere.
  const eq=open(),expr=eq.all('#eq-equations input')[1];
  eq.press('equation','+ Add Equation');
  const next=eq.all('#eq-equations input')[1];
  eq.put(eq.all('#eq-equations input')[0],'dry');
  chk(next.isConnected,'naming a result leaves the equation field in place');
  chk(eq.all('#eq-equations .scope-bar').map(b=>/dry/.test(b.textContent)).join()==='false,true','and the name is offered to the next equation');

  console.log('\n'+(fails.length?fails.length+' FAILURES':'ALL GREEN'));
  process.exit(fails.length?1:0);
})();
