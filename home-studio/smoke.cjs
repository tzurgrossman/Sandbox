const assert=require('node:assert/strict');const fs=require('fs');
// Fail before launching a browser if the inline application cannot parse.
const vm=require('node:vm'),html=fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
 if(!/\b(?:type|src)\s*=/.test(match[1])&&match[2].trim())new vm.Script(match[2],{filename:'home-studio/index.html inline script'});
}
if(process.argv.includes('--syntax-only')){console.log('Syntax passed');process.exit(0)}
const {chromium}=require('playwright');const {PNG}=require('pngjs');const quick=process.argv.includes('--quick');
const qaConfig=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'qa-views.json'),'utf8'));
const allViews=['Across street','Front stone · close','Front stone · oblique','Entry & front walls','Parking','Front play area','West path','Rear stone & façade','Master terrace','East exterior','Rear · neighborhood','Street · neighborhood','Garden','Terrace','Pergola','Outdoor kitchen','Terrace · east reference','Kids bathroom','Kids bath · doorway','Kids bath · vanity','Kids bath · laundry','Kids bath · tub','Living room','Entrance niche','Corridor storage','Master wardrobe','Master bedroom','Guest WC'];
const qaViews=[...new Set(process.env.HOUSE_STUDIO_QA_ALL==='true'?allViews:process.env.HOUSE_STUDIO_QA_VIEWS?process.env.HOUSE_STUDIO_QA_VIEWS.split('|').map(v=>v.trim()).filter(Boolean):qaConfig.views)];
assert.ok(qaViews.length>0&&qaViews.every(v=>typeof v==='string'),'Invalid focused QA views');
const captureWidth=Number(process.env.HOUSE_STUDIO_QA_RES||960);const started=Date.now(),timings={};function checkpoint(name){timings[name]=Date.now()-started;console.log('QA timing',name,timings[name]+'ms')}
(async()=>{
 fs.mkdirSync('house-studio-results',{recursive:true});const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));const results=[];
 try{
 const qaUrl=new URL(process.env.HOUSE_STUDIO_QA_URL||'http://127.0.0.1:8765/home-studio/');qaUrl.searchParams.set('test','1');qaUrl.searchParams.set('qaRes','960');if(process.env.HOUSE_STUDIO_QA_URL)qaUrl.searchParams.set('qaBuild',process.env.GITHUB_SHA||'R11');const response=await page.goto(qaUrl.toString(),{waitUntil:'domcontentloaded',timeout:60000});assert.ok(response?.ok(),'Application HTTP failure');if(process.env.HOUSE_STUDIO_QA_URL)assert.equal(await response.text(),html,'Live HTML differs from checked-out commit');checkpoint('navigation');
 await page.waitForFunction(()=>window.houseStudio?.getState().engine==='three-ultra'&&window.renderLab.getState().ready,{},{timeout:120000});
 let state=await page.evaluate(()=>window.houseStudio.getState());assert.equal(state.mode,'walk');assert.equal(await page.locator('#labEngine').isVisible(),false);results.push({check:'default walk and dedicated renderer',state});
 if(quick){
  await page.waitForFunction(()=>{const s=window.houseStudio.getState();return s.siteReady||!!s.siteLoadError},{},{timeout:180000});const s=await page.evaluate(()=>window.houseStudio.getState());assert.ok(s.siteReady,s.siteLoadError||'Site missing');checkpoint('site ready');
  // Actual keyboard and pointer inputs on a clear section of the living room.
  await page.evaluate(()=>window.houseStudio.walkPlace('Navigation QA',[1.0,0,3.6],[1.0,1.65,4.6]));
  const initial=await page.evaluate(()=>window.houseStudio.getState());await page.locator('body').evaluate(el=>el.focus());await page.keyboard.press('ArrowLeft');await page.waitForFunction(y=>window.houseStudio.getState().yaw>y+.02,initial.yaw);await page.keyboard.press('ArrowRight');
  await page.keyboard.press('w');await page.waitForFunction(p=>Math.hypot(window.houseStudio.getState().position[0]-p[0],window.houseStudio.getState().position[2]-p[2])>.02,initial.position);
  const beforeLook=await page.evaluate(()=>window.houseStudio.getState());const rect=await page.locator('#scene').boundingBox();assert.ok(rect);await page.mouse.move(rect.x+rect.width*.50,rect.y+rect.height*.44);await page.mouse.down();await page.mouse.move(rect.x+rect.width*.50+65,rect.y+rect.height*.44+25,{steps:3});await page.mouse.up();const afterLook=await page.evaluate(()=>window.houseStudio.getState());assert.ok(afterLook.yaw<beforeLook.yaw-.12,'Mouse right should turn right');assert.ok(afterLook.pitch<beforeLook.pitch-.03,'Mouse down should look down');
  assert.equal(await page.locator('#gameCapture').isVisible(),true);assert.equal(await page.locator('#gameHUD').isVisible(),true);results.push({check:'first-person keyboard movement and mouse drag',before:initial,after:afterLook});
  const d=await page.evaluate(()=>window.houseStudio.detailAudit());assert.ok(d.neighborhood.houses>=7);assert.ok(d.neighborhood.streetLamps>=2);assert.ok(d.neighborhood.trees>=10);assert.ok(d.facade.frontEnvelopeRestored);assert.ok(d.facade.stoneReliefPanels>=12);assert.ok(d.facade.frontStoneBounds.every(b=>b.min[2]<-4.60&&b.max[2]<-4.3));assert.ok(d.facade.frontVisibility.every(p=>p.stone),JSON.stringify(d.facade.frontVisibility));assert.ok(d.facade.apertureVisibility.every(p=>p.clear),JSON.stringify(d.facade.apertureVisibility));results.push({check:'first-hit front stone visibility and clear aperture',detail:d.facade});assert.ok(d.facade.projectingSills>=10);assert.ok(d.facade.boundaryScreenSections>=5);assert.ok(d.neighborhood.roadMarkings>=10);assert.equal(d.neighborhood.roofLadder,1);assert.ok(d.neighborhood.facadeFixtures>=12);
  const layout=d.kidsBath.layout;assert.equal(layout.phantomDoors,0);assert.equal(layout.doorSweep.length,30);assert.ok(layout.doorSweep.every(p=>p.clear),JSON.stringify(layout.doorSweep.filter(p=>!p.clear)));assert.ok(layout.entrancePassage.every(p=>p.clear),JSON.stringify(layout.entrancePassage));assert.ok(layout.solidWalls.every(p=>p.solid),JSON.stringify(layout.solidWalls));assert.ok(s.availableOpenings.includes('roomDoor4'));assert.ok(!s.availableOpenings.includes('roomDoor1')&&!s.availableOpenings.includes('roomDoor2'));results.push({check:'Kids bathroom real wall openings and actual door sweep',layout});
  assert.ok(d.terraceGround.sourceMeshes>=1);assert.ok(d.terraceGround.removedTriangles>0);assert.equal(d.terraceGround.mainOverlap,0);assert.equal(d.terraceGround.remainingOverlap,0);assert.equal(d.terraceGround.constructionVisible,0);results.push({check:'no lawn or grass blade geometry intersects finished paving',audit:d.terraceGround});
  assert.equal(d.kidsBath.downlights,3);assert.equal(d.kidsBath.vanitySize.width,1.20);
  assert.ok(d.kidsBath.tubView.every(v=>v.clear),JSON.stringify(d.kidsBath.tubView));const bathLights=d.kidsBath.lighting.filter(l=>l.profile==='kids-bath');assert.equal(bathLights.length,3);assert.ok(bathLights.every(l=>l.day<=16&&l.night<=30&&l.penumbra>=.9));results.push({check:'bathroom fixture balance and clear tub viewpoint',lights:d.kidsBath.lighting,tubView:d.kidsBath.tubView});assert.equal(d.kidsBath.vanitySize.depth,.50);
  assert.equal(d.kidsBath.footprint.shape,'L');assert.equal(d.kidsBath.tileModule,.90);assert.equal(d.kidsBath.tubSize.depth,.80);
  assert.deepEqual([d.kidsBath.screen.fixed,d.kidsBath.screen.hinged,d.kidsBath.screen.height,d.kidsBath.screen.thickness],[.40,.60,1.70,.008]);
  const g2=await page.evaluate(()=>window.houseStudio.geometryAudit().masterGlass);assert.deepEqual([g2[0].width,g2[0].height,g2[0].thickness],[.80,2.40,.010]);
  assert.ok(s.availableOpenings.includes('kidsBathScreen'));
  await page.evaluate(()=>window.houseStudio.toggle('kidsBathScreen'));
  await page.waitForFunction(()=>{const a=window.houseStudio.openingAudit().find(a=>a.key==='kidsBathScreen');return a?.progress>.99&&a.rotation>1.55},{},{timeout:60000});
  await page.evaluate(()=>window.houseStudio.toggle('kidsBathScreen'));
  await page.waitForFunction(()=>{const a=window.houseStudio.openingAudit().find(a=>a.key==='kidsBathScreen');return a?.progress<.01&&Math.abs(a.rotation)<.01},{},{timeout:60000});
  results.push({check:'December G1 and G2 glass dimensions and G1 hinge',screen:d.kidsBath.screen,g2});
  for(const key of ['kidsBathTilt','masterBathTilt']){
   assert.ok(s.availableOpenings.includes(key),'Missing bathroom tilt window '+key);
   const prior=await page.evaluate(key=>window.houseStudio.openingAudit().find(a=>a.key===key),key);assert.equal(prior.kind,'tilt');
   await page.evaluate(key=>window.houseStudio.toggle(key),key);
   await page.waitForFunction(key=>{const a=window.houseStudio.openingAudit().find(a=>a.key===key);return a?.progress>.99&&a.rotation<-.25},key,{timeout:60000});
   const open=await page.evaluate(key=>window.houseStudio.openingAudit().find(a=>a.key===key),key);
   await page.evaluate(key=>window.houseStudio.toggle(key),key);
   await page.waitForFunction(key=>{const a=window.houseStudio.openingAudit().find(a=>a.key===key);return a?.progress<.01&&Math.abs(a.rotation)<.01},key,{timeout:60000});
   results.push({check:key+' inward tilt and close',open});
  }assert.equal(d.kidsBath.vanityDrawers,2);assert.ok(d.kidsBath.partition.depth>.80&&d.kidsBath.partition.height>=3);assert.ok(d.kidsBath.cabinet.mirrorWidth===1.04&&d.kidsBath.cabinet.width===2.17&&d.kidsBath.visibleBowl);assert.equal(d.kidsLaundry,2);assert.equal(d.kidsTub,1);results.push({check:'Kids bathroom as-built geometry and fixtures',detail:d.kidsBath});
  const j=d.joinery;for(const [key,w,depth,h,doors] of [['N1',1.14,.55,2.65,2],['N6',3.87,.49,3.05,6],['N7',2.58,.60,3.05,5]]){
    const a=j[key];assert.deepEqual([a.width,a.depth,a.height,a.renderedDoorCount],[w,depth,h,doors]);assert.ok(a.meshCount>10);const axis=key==='N7'?0:2;assert.ok(Math.abs(a.renderedBounds[axis]-w)<.015,JSON.stringify(a));assert.ok(Math.abs(a.renderedBounds[1]-h)<.015,JSON.stringify(a));
  }assert.equal(j.N2.width,1.26);assert.equal(j.N2.floor,'parquet per 2026-05-05 p3');assert.equal(d.beds,5);results.push({check:'N1 N2 N6 N7 rendered joinery dimensions and distinct master bedroom',joinery:j});
  checkpoint('geometry and movement checks');
   const gameKeys=['kitchenUnit1_0','kitchenUnit0_0','kidsDrawer0','kidsUpperCab0','entryDrawer0','entryCab0','corridorCab0','masterCab0','chair0','tvPower'];
   const auditGame=()=>page.evaluate(keys=>window.houseStudio.openingAudit().filter(a=>keys.includes(a.key)),gameKeys);
   const initialGame=await auditGame();assert.equal(initialGame.length,gameKeys.length);assert.ok(initialGame.every(a=>a.parts>0&&a.progress===0));
   await page.evaluate(keys=>keys.forEach(k=>window.houseStudio.toggle(k)),gameKeys);
   await page.waitForFunction(keys=>{const a=window.houseStudio.openingAudit().filter(x=>keys.includes(x.key));return a.length===keys.length&&a.every(x=>x.progress>.99)},gameKeys,{timeout:90000});
   const activeGame=await auditGame();for(const item of activeGame){if(item.kind==='power')assert.equal(item.displayOn,true);else if(item.kind==='cabinet')assert.ok(Math.abs(item.rotation)>1.2);else assert.ok(item.displacement>.24||Math.hypot(...item.position)>.24);}
   // Capture genuine open assemblies in the real interactive engine.
   for(const place of ['Kitchen','Kids bath · vanity','Master wardrobe']){await page.locator('[data-place='+JSON.stringify(place)+']').click();const raw=await page.evaluate(w=>window.houseStudio.qaCapture(w),captureWidth);fs.writeFileSync('house-studio-results/interactive-'+place.replace(/[^a-zA-Z0-9]+/g,'-')+'.png',Buffer.from(raw,'base64'));}
   await page.evaluate(()=>window.houseStudio.walkPlace('TV interaction QA',[3.8,0,2.4],[5.27,1.075,2.4]));const tvRaw=await page.evaluate(w=>window.houseStudio.qaCapture(w),captureWidth);fs.writeFileSync('house-studio-results/interactive-TV.png',Buffer.from(tvRaw,'base64'));
   await page.evaluate(keys=>keys.forEach(k=>window.houseStudio.toggle(k)),gameKeys);await page.waitForFunction(keys=>window.houseStudio.openingAudit().filter(a=>keys.includes(a.key)).every(a=>a.progress<.01),gameKeys,{timeout:90000});
   results.push({check:'interactive furniture assemblies and television power',initial:initialGame,active:activeGame});
   for(const place of qaViews){
   const prior=await page.evaluate(()=>window.houseStudio.getState().renderSerial);await page.locator('[data-place='+JSON.stringify(place)+']').click();await page.waitForFunction(serial=>{const s=window.houseStudio.getState();return s.renderSerial>serial&&s.lastRenderedCamera&&s.position.every((v,i)=>Math.abs(v-s.lastRenderedCamera.eye[i])<.001)},prior,{timeout:60000});
   const raw=await page.evaluate(w=>window.houseStudio.qaCapture(w),captureWidth),buf=Buffer.from(raw,'base64'),png=PNG.sync.read(buf),colors=new Set();for(let i=0;i<png.data.length;i+=524)colors.add((png.data[i]>>3)*1024+(png.data[i+1]>>3)*32+(png.data[i+2]>>3));assert.ok(colors.size>20,'Blank '+place);let whitePixels=0,pxCount=0;for(let i=0;i<png.data.length;i+=4){pxCount++;if(png.data[i]>=248&&png.data[i+1]>=248&&png.data[i+2]>=248)whitePixels++;}const clippedWhite=whitePixels/pxCount;if(/^Kids bath/.test(place))assert.ok(clippedWhite<.25,'Excessive white clipping '+place+' '+clippedWhite);results.push({check:'highlight clipping '+place,fraction:clippedWhite});fs.writeFileSync('house-studio-results/'+place.replace(/[^a-zA-Z0-9]+/g,'-')+'.png',buf);results.push({check:place,colors:colors.size});console.log('QUICK PASS',place);checkpoint('view '+place);
  }const groundAfter=await page.evaluate(()=>window.houseStudio.detailAudit().terraceGround);assert.equal(groundAfter.mainOverlap,0);assert.equal(groundAfter.remainingOverlap,0);assert.equal(groundAfter.constructionVisible,0);results.push({check:'planned lawn clipping restored after construction view',groundAfter});results.push({check:'neighborhood geometry',detail:d.neighborhood});const stats=await page.evaluate(()=>window.renderLab.getState().stats);assert.ok(stats.gpuBudget&&stats.gpuTextures>0&&stats.fxaa&&stats.proceduralSky);results.push({check:'GPU resource budget',stats});assert.deepEqual(errors,[]);return;
 }
 await page.locator('body').evaluate(el=>el.focus());await page.keyboard.press('ArrowLeft');await page.waitForFunction(y=>window.houseStudio.getState().yaw>y+.02,state.yaw,{timeout:30000});
 let left=await page.evaluate(()=>window.houseStudio.getState());assert.ok(left.yaw>state.yaw+.02,'Left must turn left');
 await page.keyboard.press('ArrowRight');await page.waitForFunction(y=>window.houseStudio.getState().yaw<y-.02,left.yaw,{timeout:30000});
 let right=await page.evaluate(()=>window.houseStudio.getState());assert.ok(right.yaw<left.yaw-.02,'Right must turn right');results.push({check:'left/right turn direction',left:left.yaw,right:right.yaw});
 // Wait for asset parsing and texture upload before testing UI hit targets.
 await page.waitForFunction(()=>{const s=window.houseStudio.getState();return s.siteReady||!!s.siteLoadError},{},{timeout:240000});assert.ok((await page.evaluate(()=>window.houseStudio.getState())).siteReady);
 await page.locator('#houseOpening').selectOption('terrace',{timeout:120000});await page.locator('#houseOpeningToggle').waitFor({state:'visible',timeout:120000});
 const before=(await page.evaluate(()=>window.houseStudio.getState())).openingStates.terrace;await page.locator('#houseOpeningToggle').click({timeout:120000});await page.waitForTimeout(800);let after=await page.evaluate(()=>window.houseStudio.getState());assert.equal(after.openingStates.terrace,!before);results.push({check:'terrace door toggle'});
 // Verify both eastward travel distances and the two clear opening widths, not merely a toggle.
 await page.locator('#houseOpening').selectOption('terrace');
 for(const [count,west,middle] of [[0,0,0],[1,1.425,0],[2,2.865,1.44],[1,1.425,0]]){
  await page.locator('#terracePanelCount').selectOption(String(count));
  await page.waitForFunction(({count,west,middle})=>{const a=window.houseStudio.openingAudit().find(x=>x.key==='terrace');return a&&Math.abs(a.panelCount-count)<.001&&Math.abs(a.offset-west)<.002&&Math.abs(a.middleOffset-middle)<.002},{count,west,middle},{timeout:60000});
  const a=await page.evaluate(()=>window.houseStudio.openingAudit().find(x=>x.key==='terrace'));
  assert.equal(a.direction,'west-to-east');assert.ok(Math.abs(a.clearWidth-(count===0?0:count===1?1.385:2.825))<.003);
  results.push({check:'living room slider '+count+' panels eastward',a});
 }

 await page.waitForFunction(()=>{const s=window.houseStudio.getState();return s.siteReady||!!s.siteLoadError},{},{timeout:180000});state=await page.evaluate(()=>window.houseStudio.getState());assert.equal(state.siteReady,true,state.siteLoadError||'site unavailable');results.push({check:'V10 site geometry loaded',stats:await page.evaluate(()=>window.renderLab.getState().stats)});
 // Audit physical geometry, including imported V10 meshes, after the site is loaded.
 for(const count of [0,1,2]){
  await page.evaluate(n=>window.houseStudio.setTerracePanelCount(n),count);
  await page.waitForFunction(n=>Math.abs(window.houseStudio.openingAudit().find(x=>x.key==='terrace').panelCount-n)<.001,count,{timeout:60000});
  const g=await page.evaluate(()=>window.houseStudio.terraceGeometryAudit());assert.ok(g,'Missing physical slider audit');assert.equal(g.hits.length,0,JSON.stringify(g.hits.slice(0,12)));for(const part of g.sashOffsets)assert.ok(Math.abs(part.offset-(part.tag.endsWith('West')?(count===0?0:count===1?1.425:2.865):(count===2?1.44:0)))<.002,'Sash component failed to move '+part.tag);
  results.push({check:'physical unobstructed slider '+count,g});
  // Real keyboard traversal: west passage opens for one or two panels, middle only for two.
  for(const x of [1.0,2.4]){
   await page.evaluate(x=>window.houseStudio.walkPlace('Slider regression',[x,1.65,5.08],[x,1.65,6.0]),x);
   await page.locator('body').evaluate(el=>el.focus());
   for(let j=0;j<7;j++)await page.keyboard.press('ArrowUp');
   const pos=await page.evaluate(()=>window.houseStudio.getState().position);
   const allowed=count===2||(count===1&&x===1);
   assert.equal(pos[2]>5.15,allowed,'Collision disagrees with slider state '+count+' at '+x+' position '+pos);
  }
  await page.evaluate(()=>window.houseStudio.walkPlace('Slider regression view',[2.6,1.65,2.6],[2.6,1.2,5.15]));
   const raw=await page.evaluate(w=>window.houseStudio.qaCapture(w),captureWidth);fs.writeFileSync('house-studio-results/slider-'+count+'.png',Buffer.from(raw,'base64'));
 }
 await page.evaluate(()=>window.houseStudio.setTerracePanelCount(1));
 const finish=await page.evaluate(()=>window.houseStudio.finishAudit());assert.ok(finish.paving.some(n=>n.startsWith('003 Parking')),'Parking has no shared paving');for(const id of ['004','006','007','008','009'])assert.ok(finish.paving.some(n=>n.startsWith(id+' ')),'Missing paving '+id);assert.ok(finish.stone.some(n=>n.startsWith('Front stone wrap')),'Front wall lacks stone finish');assert.ok(finish.stone.some(n=>n.startsWith('Bath south stone')),'Rear bath lacks stone finish');assert.ok(finish.road.some(n=>n.startsWith('street slope')),'Missing road finish');assert.ok(finish.gravel.some(n=>n.startsWith('front play gravel')),'Missing gravel finish');results.push({check:'named V10 exterior finishes',finish});
 const detail=await page.evaluate(()=>window.houseStudio.detailAudit());assert.equal(detail.beds,5);assert.equal(detail.wardrobes,5);assert.equal(detail.basins,4);assert.equal(detail.toilets,4);assert.equal(detail.showers,2);assert.equal(detail.kidsTub,1);assert.equal(detail.kidsLaundry,2);assert.equal(detail.kidsPrivacyPanes,4);assert.equal(detail.masterPrivacyPanes,1);assert.equal(detail.masterNiche,1);assert.equal(detail.masterGlass,1);assert.ok(detail.kidsTilePanels>=10);assert.ok(detail.doorFrames>=12);assert.ok(detail.skirting>=35);assert.ok(detail.plants>=60);assert.equal(detail.leaves,detail.plants*96);assert.ok(detail.lights>=10);assert.equal(detail.directionalDownlights,13);assert.equal(detail.kidsBath.downlights,3);assert.equal(detail.kidsBath.vanityDrawers,2);assert.ok(detail.kidsBath.partition.height>=3);assert.equal(detail.daylightFills,4);assert.ok(detail.sharedMicroMaps>=4);assert.ok(detail.neighborhood.houses>=7);assert.ok(detail.neighborhood.streetLamps>=2);assert.ok(detail.neighborhood.trees>=10);assert.ok(detail.facade.frontEnvelopeRestored);assert.ok(detail.facade.stoneReliefPanels>=12);assert.ok(detail.facade.frontVisibility.every(p=>p.stone),JSON.stringify(detail.facade.frontVisibility));assert.ok(detail.facade.apertureVisibility.every(p=>p.clear));assert.ok(detail.facade.projectingSills>=10);results.push({check:'upscaled rooms, hardware, lights and existing planting positions',detail});
 const stairs=await page.evaluate(()=>window.houseStudio.stairAudit());assert.equal(stairs.count,20);assert.ok(Math.abs(stairs.rise-3.5)<.001);assert.ok(Math.abs(stairs.landing10-1.75)<.001);assert.ok(Math.abs(stairs.landing17-2.975)<.001);assert.ok(stairs.areas.every(a=>a>.27));results.push({check:'numbered staircase dimensions',stairs});
 const geometry=await page.evaluate(()=>window.houseStudio.geometryAudit());assert.equal(geometry.treads.length,20);for(const t of geometry.treads)assert.ok(t.y!==null&&Math.abs(t.y-t.expected)<.005,'Missing physical tread '+t.n);assert.ok(geometry.nicheMeshes>=5,'Missing entrance niche geometry');assert.equal(geometry.masterGlass.length,1);assert.equal(geometry.masterGlass[0].width,.80);assert.equal(geometry.masterGlass[0].height,2.40);results.push({check:'raycast against all 20 actual stair meshes and niche',geometry});
 const audit=async key=>page.evaluate(key=>window.houseStudio.openingAudit().find(o=>o.key===key),key);
 for(const key of ['terrace','kitchen','kitchenRight','entry','service','master','upper','westBed','upperWestNorth','roomDoor4','kidsBathTilt','masterBathTilt','kidsBathScreen']){
  await page.locator('#houseOpening').selectOption(key);
  const initial=await audit(key);assert.ok(initial,'Missing actual moving geometry '+key);
  const expected=!(await page.evaluate(key=>window.houseStudio.getState().openingStates[key],key));
  await page.locator('#houseOpeningToggle').click();
  await page.waitForFunction(({key,expected})=>{const a=window.houseStudio.openingAudit().find(o=>o.key===key);return a&&Math.abs(a.progress-Number(expected))<.01},{key,expected},{timeout:60000});
  const after=await audit(key);assert.ok(Math.abs(after.progress-Number(expected))<.01);results.push({check:key+' animated to target',after});
 }
 const neighbor=await page.evaluate(()=>window.houseStudio.detailAudit());assert.ok(neighbor.neighborBranches>=40);assert.ok(neighbor.neighborLeaves>=8000);assert.equal(neighbor.neighborRoof,2);results.push({check:'photo-calibrated 3D neighboring context',neighbor});
 const serialEast=await page.evaluate(()=>window.houseStudio.getState().renderSerial);await page.locator('[data-place="Terrace · east reference"]').click();await page.waitForFunction(serial=>{const s=window.houseStudio.getState(),a=window.houseStudio.terraceAudit();return s.renderSerial>serial&&a.existing&&a.proposed===0&&s.lastRenderedCamera&&s.position.every((x,i)=>Math.abs(x-s.lastRenderedCamera.eye[i])<.001)},serialEast,{timeout:60000});
 const terraceAudit=await page.evaluate(()=>window.houseStudio.terraceAudit());assert.ok(terraceAudit.fittings>=9);assert.ok(terraceAudit.skirting>=2);
 const eastRaw=await page.evaluate(()=>window.renderLab.getState().canvas.toDataURL('image/png').split(',')[1]);const eastBuf=Buffer.from(eastRaw,'base64'),eastPNG=PNG.sync.read(eastBuf),eastColors=new Set();for(let i=0;i<eastPNG.data.length;i+=4*131)eastColors.add((eastPNG.data[i]>>3)*1024+(eastPNG.data[i+1]>>3)*32+(eastPNG.data[i+2]>>3));fs.writeFileSync('house-studio-results/terrace-east-reference.png',eastBuf);assert.ok(eastColors.size>20,'Potential blank east reference');results.push({check:'existing terrace reference view',terraceAudit,colors:eastColors.size});
 await page.locator('[data-place="Outdoor kitchen"]').click();await page.waitForFunction(()=>{const a=window.houseStudio.terraceAudit();return !a.existing&&a.proposed>0},{},{timeout:60000});results.push({check:'planned terrace restored'});
 const restored=await page.evaluate(()=>window.houseStudio.terraceAudit());assert.ok(restored.kitchenParts>=75,'Missing V26 L-shaped kitchen parts');assert.ok(restored.roofParts>=100,'Missing connected pergola and canopy');assert.ok(restored.screenParts>0,'Missing rear screen');
 await page.locator('[data-place="Terrace · east reference"]').click();await page.waitForFunction(()=>{const a=window.houseStudio.terraceAudit();return a.existing&&a.proposed===0},{},{timeout:60000});
 await page.locator('[data-place="Pergola"]').click();await page.waitForFunction(()=>{const a=window.houseStudio.terraceAudit();return !a.existing&&a.roofParts>=100&&a.kitchenParts>=75},{},{timeout:60000});
 results.push({check:'pergola restores complete V26 outdoor design',restored});

 const visualFailures=[];
 for(const place of ['Living room','Kitchen','Entrance niche','Staircase','Stair landing','Guest WC','Terrace','Pergola','Outdoor kitchen','Street & parking','Parking','Front façade','Across street','Street · neighborhood','Rear · neighborhood','Front play area','West path','Master terrace','Garden','North bedroom','Master bathroom','Parents bath · shower','Parents bath · vanity','Kids bathroom','Kids bath · vanity','Kids bath · laundry']){
 const priorSerial=await page.evaluate(()=>window.houseStudio.getState().renderSerial);await page.locator('[data-place="'+place+'"]').click();await page.waitForFunction(serial=>{const s=window.houseStudio.getState();return s.renderSerial>serial&&s.lastRenderedCamera&&s.position.every((x,i)=>Math.abs(x-s.lastRenderedCamera.eye[i])<.001)},priorSerial,{timeout:60000});
 const state=await page.evaluate(()=>window.houseStudio.getState());assert.equal(state.mode,'walk');assert.ok(state.position.every(Number.isFinite));
 const raw=await page.evaluate(()=>window.renderLab.getState().canvas.toDataURL('image/png').split(',')[1]);const buf=Buffer.from(raw,'base64'),png=PNG.sync.read(buf),colors=new Set();for(let i=0;i<png.data.length;i+=4*131)colors.add((png.data[i]>>3)*1024+(png.data[i+1]>>3)*32+(png.data[i+2]>>3));fs.writeFileSync('house-studio-results/'+place.replace(/[^a-zA-Z0-9]+/g,'-')+'.png',buf);results.push({check:place,colors:colors.size,position:state.position});if(colors.size<=20)visualFailures.push(place+' ('+colors.size+' quantized colors)');
 }
 await page.locator('[data-place="Living room"]').click();const serial=await page.evaluate(()=>window.houseStudio.getState().renderSerial);await page.locator('#lighting').selectOption('evening');await page.waitForFunction(n=>window.houseStudio.getState().renderSerial>n,serial,{timeout:60000});const raw=await page.evaluate(()=>window.renderLab.getState().canvas.toDataURL('image/png').split(',')[1]);fs.writeFileSync('house-studio-results/night.png',Buffer.from(raw,'base64'));assert.deepEqual(errors,[],'Browser exceptions');assert.deepEqual(visualFailures,[],'Potential blank viewports; all frames retained for visual inspection');
 }finally{fs.writeFileSync('house-studio-results/results.json',JSON.stringify({results,errors,timings,elapsedMs:Date.now()-started},null,2));console.log(JSON.stringify({results,errors,timings,elapsedMs:Date.now()-started},null,2));await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
