const {chromium}=require('playwright');
const {PNG}=require('pngjs');
const assert=require('node:assert/strict');const fs=require('fs');
(async()=>{
 fs.mkdirSync('house-studio-results',{recursive:true});const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});const page=await browser.newPage({viewport:{width:1440,height:900}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));const results=[];
 try{
 await page.goto('http://127.0.0.1:8765/home-studio/?test=1',{waitUntil:'domcontentloaded',timeout:60000});
 await page.waitForFunction(()=>window.houseStudio?.getState().engine==='three-ultra'&&window.renderLab.getState().ready,{},{timeout:120000});
 let state=await page.evaluate(()=>window.houseStudio.getState());assert.equal(state.mode,'walk');assert.equal(await page.locator('#labEngine').isVisible(),false);results.push({check:'default walk and dedicated renderer',state});
 await page.locator('body').evaluate(el=>el.focus());await page.keyboard.press('ArrowLeft');await page.waitForFunction(y=>window.houseStudio.getState().yaw>y+.02,state.yaw,{timeout:30000});
 let left=await page.evaluate(()=>window.houseStudio.getState());assert.ok(left.yaw>state.yaw+.02,'Left must turn left');
 await page.keyboard.press('ArrowRight');await page.waitForFunction(y=>window.houseStudio.getState().yaw<y-.02,left.yaw,{timeout:30000});
 let right=await page.evaluate(()=>window.houseStudio.getState());assert.ok(right.yaw<left.yaw-.02,'Right must turn right');results.push({check:'left/right turn direction',left:left.yaw,right:right.yaw});
 const before=right.openingStates.terrace;await page.locator('#houseOpeningToggle').click();await page.waitForTimeout(800);let after=await page.evaluate(()=>window.houseStudio.getState());assert.equal(after.openingStates.terrace,!before);results.push({check:'terrace door toggle'});
 await page.waitForFunction(()=>{const s=window.houseStudio.getState();return s.siteReady||!!s.siteLoadError},{},{timeout:180000});state=await page.evaluate(()=>window.houseStudio.getState());assert.equal(state.siteReady,true,state.siteLoadError||'site unavailable');results.push({check:'V10 site geometry loaded',stats:await page.evaluate(()=>window.renderLab.getState().stats)});
 const finish=await page.evaluate(()=>window.houseStudio.finishAudit());assert.ok(finish.paving.some(n=>n.startsWith('003 Parking')),'Parking has no shared paving');for(const id of ['004','006','007','008','009'])assert.ok(finish.paving.some(n=>n.startsWith(id+' ')),'Missing paving '+id);assert.ok(finish.stone.some(n=>n.startsWith('Front stone wrap')),'Front wall lacks stone finish');assert.ok(finish.stone.some(n=>n.startsWith('Bath south stone')),'Rear bath lacks stone finish');assert.ok(finish.road.some(n=>n.startsWith('street slope')),'Missing road finish');assert.ok(finish.gravel.some(n=>n.startsWith('front play gravel')),'Missing gravel finish');results.push({check:'named V10 exterior finishes',finish});
 const detail=await page.evaluate(()=>window.houseStudio.detailAudit());assert.equal(detail.beds,4);assert.equal(detail.wardrobes,4);assert.equal(detail.basins,4);assert.equal(detail.toilets,4);assert.equal(detail.showers,3);assert.ok(detail.doorFrames>=12);assert.ok(detail.skirting>=35);assert.ok(detail.plants>=60);assert.equal(detail.leaves,detail.plants*64);assert.ok(detail.lights>=10);results.push({check:'upscaled rooms, hardware, lights and existing planting positions',detail});
 const stairs=await page.evaluate(()=>window.houseStudio.stairAudit());assert.equal(stairs.count,20);assert.ok(Math.abs(stairs.rise-3.5)<.001);assert.ok(Math.abs(stairs.landing10-1.75)<.001);assert.ok(Math.abs(stairs.landing17-2.975)<.001);assert.ok(stairs.areas.every(a=>a>.27));results.push({check:'numbered staircase dimensions',stairs});
 const geometry=await page.evaluate(()=>window.houseStudio.geometryAudit());assert.equal(geometry.treads.length,20);for(const t of geometry.treads)assert.ok(t.y!==null&&Math.abs(t.y-t.expected)<.005,'Missing physical tread '+t.n);assert.ok(geometry.nicheMeshes>=5,'Missing entrance niche geometry');results.push({check:'raycast against all 20 actual stair meshes and niche',geometry});
 const audit=async key=>page.evaluate(key=>window.houseStudio.openingAudit().find(o=>o.key===key),key);
 for(const key of ['terrace','kitchen','kitchenRight','entry','service','master','upper','westBed','upperWestNorth']){
  await page.locator('#houseOpening').selectOption(key);
  const initial=await audit(key);assert.ok(initial,'Missing actual moving geometry '+key);
  const expected=!(await page.evaluate(key=>window.houseStudio.getState().openingStates[key],key));
  await page.locator('#houseOpeningToggle').click();
  await page.waitForFunction(({key,expected})=>{const a=window.houseStudio.openingAudit().find(o=>o.key===key);return a&&Math.abs(a.progress-Number(expected))<.01},{key,expected},{timeout:60000});
  const after=await audit(key);assert.ok(Math.abs(after.progress-Number(expected))<.01);results.push({check:key+' animated to target',after});
 }
 const visualFailures=[];
 for(const place of ['Living room','Kitchen','Entrance niche','Staircase','Stair landing','Guest WC','Terrace','Outdoor kitchen','Street & parking','Parking','Front façade','Front play area','West path','Master terrace','Garden','North bedroom','Master bathroom']){
 const priorSerial=await page.evaluate(()=>window.houseStudio.getState().renderSerial);await page.locator('[data-place="'+place+'"]').click();await page.waitForFunction(serial=>{const s=window.houseStudio.getState();return s.renderSerial>serial&&s.lastRenderedCamera&&s.position.every((x,i)=>Math.abs(x-s.lastRenderedCamera.eye[i])<.001)},priorSerial,{timeout:60000});
 const state=await page.evaluate(()=>window.houseStudio.getState());assert.equal(state.mode,'walk');assert.ok(state.position.every(Number.isFinite));
 const raw=await page.evaluate(()=>window.renderLab.getState().canvas.toDataURL('image/png').split(',')[1]);const buf=Buffer.from(raw,'base64'),png=PNG.sync.read(buf),colors=new Set();for(let i=0;i<png.data.length;i+=4*131)colors.add((png.data[i]>>3)*1024+(png.data[i+1]>>3)*32+(png.data[i+2]>>3));fs.writeFileSync('house-studio-results/'+place.replace(/[^a-zA-Z0-9]+/g,'-')+'.png',buf);results.push({check:place,colors:colors.size,position:state.position});if(colors.size<=20)visualFailures.push(place+' ('+colors.size+' quantized colors)');
 }
 await page.locator('[data-place="Living room"]').click();const serial=await page.evaluate(()=>window.houseStudio.getState().renderSerial);await page.locator('#lighting').selectOption('evening');await page.waitForFunction(n=>window.houseStudio.getState().renderSerial>n,serial,{timeout:60000});const raw=await page.evaluate(()=>window.renderLab.getState().canvas.toDataURL('image/png').split(',')[1]);fs.writeFileSync('house-studio-results/night.png',Buffer.from(raw,'base64'));assert.deepEqual(errors,[],'Browser exceptions');assert.deepEqual(visualFailures,[],'Potential blank viewports; all frames retained for visual inspection');
 }finally{fs.writeFileSync('house-studio-results/results.json',JSON.stringify({results,errors},null,2));console.log(JSON.stringify({results,errors},null,2));await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
