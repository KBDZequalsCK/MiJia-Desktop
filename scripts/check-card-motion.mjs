// Run via check-browser.mjs in a disposable browser with synthetic devices and mock IPC.
import {writeFile} from 'node:fs/promises';
import {connect,delay,pages,until} from './perf/cdp.mjs';

const page=(await pages(9444)).find(p=>p.id===process.env.MIJIA_FIXTURE_TARGET);
if(!page)throw Error('Use scripts/check-browser.mjs for offline fixtures');
const client=await connect(page);
const checks=[], samples=[];
const check=(name,passed)=>{
 checks.push({name,passed:!!passed});
 if(!passed)throw Error(name);
};
const run=(fn,...args)=>client.evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
const metrics=async()=>Object.fromEntries((await client.call('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));

async function load(query,width=1260,scale=1){
 await client.call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:scale,mobile:false});
 const url='http://127.0.0.1:1421/scripts/card-template-fixture.html?motion&mixed&'+query;
 await client.call('Page.navigate',{url});
 await until(client,'location.href==='+JSON.stringify(url)+'&&!!window.templateFixture&&document.querySelector("[data-device-id=a]")?.classList.contains("has-card-template")');
 await client.evaluate('document.fonts.ready.then(()=>true)');
 await delay(350);
}

// Measure local edges, not viewport positions. First and final values are
// sampled outside the animation so an initial snap or a cleanup jump is visible.
async function transition(id,size,lag,reverse){
 const card=document.querySelector('[data-device-id='+id+']'),label=card.querySelector('h3'),art=card.querySelector('.device-artwork');
 const tick=()=>new Promise(r=>requestAnimationFrame(r));
 const read=()=>{
  const b=card.getBoundingClientRect(),l=label.getBoundingClientRect(),a=art.getBoundingClientRect();
  const shortcut=[...card.querySelectorAll('.device-shortcut')].map(n=>n.getBoundingClientRect()).find(r=>r.width);
  const body=card.querySelector('.card-template-controls');
  return {w:b.width,h:b.height,x:l.left-b.left,y:l.top-b.top,width:l.width,ax:a.left-b.left,ay:a.top-b.top,art:a.width,
   ratio:shortcut?shortcut.width/shortcut.height:1,opacity:body.getClientRects().length?+getComputedStyle(body).opacity:0};
 };
 const ipc=window.__TAURI_INTERNALS__,invoke=ipc.invoke;
 ipc.invoke=async function(name,args){if(lag&&name==='home_card_presentations')await new Promise(r=>setTimeout(r,lag));return invoke.call(this,name,args);};
 try{
  const start=await tick(),frames=[read()],gaps=[];
  let last=start,reverseDelta=0,reversed=false;
  const errors=(a,b)=>Math.max(...['x','y','width','ax','ay','art','w','h'].map(k=>Math.abs(a[k]-b[k])));
  const change=async to=>{
   const before=read();
   templateFixture.setSize(id,to);
   return errors(before,read());
  };
  const delta=await change(size);
  do{
   const time=await tick();
   gaps.push(time-last);last=time;frames.push(read());
   if(reverse&&!reversed&&time-start>=90){reversed=true;reverseDelta=await change('medium');}
  }while(last-start<(reverse?530:Math.max(380,lag+160)));
  const first=frames[0],end=frames.at(-1);
  const monotone=['width','y','ay','art'].every(k=>frames.every((v,i)=>!i||
    (end[k]>=first[k]?v[k]-frames[i-1][k]:frames[i-1][k]-v[k])>-.85));
  const state=templateFixture.snapshot();
  return {delta,reverseDelta,monotone,first,end,round:frames.every(f=>Math.abs(1-f.ratio)<.01),
   fading:frames.some(f=>f.opacity>0&&f.opacity<1),
   stable:!card.matches('.card-resizing,.card-controls-leaving,.card-template-waiting')&&label.isConnected&&art.isConnected,
   hit:true,
   writes:state.writes.length+state.legacyWrites,maxGap:Math.max(...gaps),frames:gaps.length};
 }finally{ipc.invoke=invoke;}
}

async function sample(surface,id,size,lag=0,reverse=false){
 const before=await metrics(),r=await run(transition,id,size,lag,reverse),after=await metrics();
 const name=surface+' '+id+' to '+size+(reverse?' reversed':'');
 samples.push({name,...r,styleMs:1000*(after.RecalcStyleDuration-before.RecalcStyleDuration),layoutMs:1000*(after.LayoutDuration-before.LayoutDuration)});
 check(name+' preserves first-frame geometry and final hit bounds',r.delta<1&&r.reverseDelta<1&&r.round&&r.hit&&r.stable&&!r.writes);
 if(!reverse)check(name+' has no temporary label contraction or artwork jump',r.monotone);
 if(r.first.opacity!==r.end.opacity&&!reverse)check(name+' fades the controls',r.fading);
}

// Step the browser's actual effects rather than depending on monitor refresh.
// Verify the header and frame share one curve even between displayed frames.
async function stepTimeline(hz){
 const card=document.querySelector('[data-device-id=b]');
 const label=card.querySelector('.device-card-label'),art=card.querySelector('.device-artwork');
 const read=()=>{
  const b=card.getBoundingClientRect(),l=label.getBoundingClientRect(),a=art.getBoundingClientRect();
  return [b.width,b.height,l.width,l.y-b.y,a.width,a.y-b.y];
 };
 for(const size of ['large','small','medium']){
  const before=read();
  templateFixture.setSize('b',size);
  const effects=card.getAnimations({subtree:true}).filter(a=>a.effect.getTiming().duration===300);
  const header=effects.find(a=>a.id==='card-header-move');
  if(!header||!effects.some(a=>a.effect.target===card))return false;
  for(const effect of effects)effect.pause();
  const samples=[];
  for(let t=0;t<300;t+=1000/hz){
   for(const effect of effects)effect.currentTime=t;
   samples.push({progress:header.effect.getComputedTiming().progress,values:read()});
  }
  for(const effect of effects)effect.finish();
  await new Promise(requestAnimationFrame);
  const after=read();
  if(!samples.every(({progress,values})=>values.every((v,i)=>Math.abs(v-before[i]-(after[i]-before[i])*progress)<1)))return false;
 }
 return true;
}

try{
 await client.call('Page.enable');await client.call('Performance.enable');
 await client.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
 for(const query of ['home','room']){
  await load(query,query==='room'?560:1260);
  if(query!=='home')await client.evaluate("document.documentElement.dataset.theme='dark'");
  for(const [i,to] of ['large','small','medium','small','large','medium'].entries())
   await sample(query,'b',to,i===0?130:0);
  await sample(query,'b','large',0,true);
  if(query==='home'){
   for(const hz of [60,144])check(hz+' Hz timeline follows the frame',await run(stepTimeline,hz));
   await run(()=>templateFixture.setSize('b','large'));
   await delay(90);
   await sample('neighbour','a','medium');
   check('interrupted adjacent card settles',await client.evaluate('!document.querySelector(".card-resizing")'));
  }
 }
 await load('late');
 await sample('late template','b','large',380);
 for(const surface of ['home']){
  await load('camera&'+surface);
  for(const size of ['medium','large','small']){
   await sample(surface+' camera','f',size);
   check(surface+' camera preview lifetime '+size,
    await client.evaluate('!!document.querySelector("[data-device-id=f] .camera-card-preview")')===(size==='large'));
  }
 }
 for(const [query,id] of [['light','a'],['sensor','a'],['curtain-position=left','a'],['basic','f']]){
  await load(query);
  await sample(query,id,'medium');
  await sample(query,id,'large');
  await sample(query,id,'small');
 }
 for(const count of [6,38,100]){
  await load('count='+count);
  check(count+' mock cards mounted',await client.evaluate('document.querySelectorAll(".device-card").length==='+count));
  await sample('home '+count,'b','large');
  await sample('home '+count,'b','small');
 }
 console.log('Card motion checks passed',checks.length);
}finally{
 await writeFile(process.argv[2],JSON.stringify({mockOnly:true,checks,samples},null,2));
 client.close();
}
