const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit,devices}=require('playwright');
const profile=process.env.STUDIO_PROFILE||'mini-chromium';
const phone=profile.startsWith('mini-');
const kind=profile.endsWith('webkit')?webkit:chromium;
const dir='house-studio-phone-results';fs.mkdirSync(dir,{recursive:true});
const results=[],errors=[];
const checkpoint=(check,details)=>{results.push({check,details});fs.writeFileSync(dir+'/results.json',JSON.stringify({profile,results,errors},null,2));console.log(check,JSON.stringify(details));};
const watchdog=setTimeout(()=>{checkpoint('watchdog timeout',{last:results.at(-1)?.check});process.exit(1)},8*60*1000);watchdog.unref();
const timed=async(label,ms,operation)=>{checkpoint('begin '+label,{});let timer;try{const value=await Promise.race([operation(),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error(label+' exceeded '+ms+'ms')),ms))]);checkpoint('end '+label,{});return value;}finally{clearTimeout(timer)}};
(async()=>{
 const browser=await timed('browser launch',60000,()=>kind.launch({headless:true,timeout:45000}));
 const probe=await timed('blank context',45000,()=>browser.newPage());
 const caps=await timed('blank browser WebGL2 probe',45000,()=>probe.evaluate(()=>{const c=document.createElement('canvas'),g=c.getContext('webgl2');return {webgl2:!!g,ua:navigator.userAgent,maxTexture:g?.getParameter(g.MAX_TEXTURE_SIZE),renderer:g?.getParameter(g.RENDERER)}}));checkpoint('blank browser capabilities',caps);await timed('close blank context',30000,()=>probe.close());if(!caps.webgl2)throw Error('Runner WebKit lacks WebGL2 before opening Home Studio');
 const page=await timed('mini page creation',45000,()=>browser.newPage(phone?{...devices['iPhone 13'],viewport:{width:375,height:650},screen:{width:375,height:812},deviceScaleFactor:3,hasTouch:true,isMobile:true}:{viewport:{width:1440,height:900}}));
 page.setDefaultTimeout(120000);page.on('pageerror',e=>{errors.push(String(e));console.log('PAGE ERROR',String(e))});page.on('console',m=>{console.log('PAGE',m.type(),m.text());});page.on('requestfailed',r=>console.log('REQUEST FAILED',r.url(),r.failure()?.errorText));

 async function capture(label){const state=await page.evaluate(()=>window.houseStudio.getState());assert.equal(state.engine,'three-ultra',state.error);assert.ok(state.siteReady,state.siteLoadError);const raw=await page.evaluate(()=>window.houseStudio.qaCapture(640));fs.writeFileSync(dir+'/'+label+'-scene.png',Buffer.from(raw,'base64'));await page.screenshot({path:dir+'/'+label+'-screen.png',timeout:120000});return state;}
 async function layout(label){const a=await page.evaluate(()=>{const rect=id=>{const e=document.getElementById(id),r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom,shown:!!r.width&&!!r.height,scrollWidth:e.scrollWidth}};return {w:innerWidth,h:innerHeight,body:document.documentElement.scrollWidth,phone:document.body.classList.contains('compact-phone'),app:rect('studioApp'),stage:rect('viewport'),stick:rect('gameStick'),interact:rect('gameInteract'),opening:rect('houseOpening'),toggle:rect('houseOpeningToggle'),settings:rect('studioSettings'),views:document.getElementById('phoneViews')?rect('phoneViews'):null,quality:document.getElementById('labRes').value,nav:rect('studioNav')}});checkpoint(label,a);assert.equal(a.phone,phone);assert.ok(a.body<=a.w+1,'Page horizontally overflows');assert.ok(a.app.bottom<=a.h+2,'App exceeds visible height');assert.ok(a.stage.height>(phone?100:300),'Scene has inadequate space');for(const x of [a.settings,a.opening,a.toggle])assert.ok(x.x>=-1&&x.right<=a.w+1&&x.shown,'Primary control clipped: '+JSON.stringify(x));if(phone){assert.equal(a.quality,'1280');assert.ok(a.views.shown&&!a.nav.shown);assert.ok(a.stick.shown&&a.interact.shown);assert.ok(a.stick.x>=0&&a.stick.right<=a.w&&a.stick.bottom<=a.h);assert.ok(a.interact.right<=a.w&&a.interact.bottom<=a.h);}else{assert.equal(a.views,null);assert.ok(a.nav.shown&&!a.stick.shown);}}
 try{
  const url=process.env.STUDIO_URL||'http://127.0.0.1:8765/home-studio/';
  const response=await timed('navigate app',120000,()=>page.goto(url+'?test=1&qaRes=640',{waitUntil:'domcontentloaded',timeout:90000}));assert.ok(response?.ok(),'HTTP failure');
  await timed('UI mounted',125000,()=>page.waitForFunction(()=>window.houseStudio&&document.getElementById('studioApp'),{},{timeout:120000}));
  await timed('site ready',245000,()=>page.waitForFunction(()=>{const s=window.houseStudio.getState();return s.siteReady||s.siteLoadError||s.error||s.engine==='base'&&s.mode==='plan'},{},{timeout:240000}));
  const initial=await page.evaluate(()=>window.houseStudio.getState());checkpoint('renderer', {engine:initial.engine,siteReady:initial.siteReady,error:initial.error,siteLoadError:initial.siteLoadError});
  assert.equal(initial.engine,'three-ultra',initial.error||'3D fallback');assert.ok(initial.siteReady,initial.siteLoadError);
  assert.equal(initial.mode,'walk');
  const perf=await page.evaluate(()=>window.renderLab.getState().stats.gpuBudget);checkpoint('GPU budget',perf);assert.equal(perf.live,phone?1280:5120);assert.equal(perf.snapshot,phone?1920:5120);
  await layout('portrait-or-desktop-layout');await capture('initial');
  if(phone){
   await page.locator('#studioSettings').tap();assert.ok(await page.locator('#studioInspector').isVisible());await page.locator('#studio-tab-graphics').tap();assert.ok(await page.locator('#studio-pane-graphics').isVisible());await page.getByRole('button',{name:'Close settings'}).tap();assert.ok(!await page.locator('#studioInspector').isVisible());
   const available=await page.locator('#phoneViews option').allTextContents();assert.ok(available.includes('Upper terrace · solar & street')&&available.includes('Master bedroom')&&available.includes('Outdoor kitchen'));
   await page.locator('#phoneViews').selectOption({label:'Living room'});
   const oldPos=await page.evaluate(()=>window.houseStudio.getState().position);
   await page.evaluate(()=>{const stick=document.getElementById('gameStick'),r=stick.getBoundingClientRect();stick.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:91,pointerType:'touch',clientX:r.x+r.width/2,clientY:r.y+r.height*.17}));});
   try{await page.waitForFunction(p=>Math.hypot(window.houseStudio.getState().position[0]-p[0],window.houseStudio.getState().position[2]-p[2])>.02,oldPos,{timeout:120000});}finally{await page.evaluate(()=>document.getElementById('gameStick').dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:91,pointerType:'touch'})));}
   assert.deepEqual(await page.evaluate(()=>window.houseStudio.getState().game.stick),[0,0]);checkpoint('touch joystick movement and cancellation',{oldPos,now:await page.evaluate(()=>window.houseStudio.getState().position)});
   await page.locator('#phoneViews').selectOption({label:'Upper terrace · solar & street'});assert.equal(await page.locator('#housePlace').textContent(),'Upper terrace · solar & street');await capture('upper-terrace-portrait');
   await page.setViewportSize({width:812,height:320});await layout('landscape-with-browser-bars');await capture('upper-terrace-landscape');
   await page.locator('#studioFocus').tap();assert.ok(!await page.locator('#phoneViews').isVisible());await page.locator('#studioFocus').tap();assert.ok(await page.locator('#phoneViews').isVisible());
  }else{
   const yaw=await page.evaluate(()=>window.houseStudio.getState().yaw);await page.keyboard.press('ArrowLeft');await page.waitForFunction(y=>window.houseStudio.getState().yaw>y+.02,yaw,{timeout:120000});checkpoint('desktop keyboard left direction',{yaw,after:await page.evaluate(()=>window.houseStudio.getState().yaw)});
   await page.locator('[data-place="Upper terrace · solar & street"]').click();await capture('upper-terrace-desktop');
   await page.locator('[data-place="Upper rear terrace · railing"]').click();await capture('upper-rear-rail');
  }
  // Preserve the independently merged R52 evidence without depending on unrelated long-suite timeouts.
  const ue=await page.evaluate(()=>window.houseStudio.detailAudit().upperExterior);checkpoint('upper terrace geometry',ue);
  assert.equal(ue.decks,3);assert.equal(ue.guards,10);assert.equal(ue.door.axis,'east');assert.equal(ue.door.shellHits.length,0);assert.equal(ue.fixtures,8);assert.ok(ue.support.every(p=>p.mesh&&Math.abs(p.height-3.503)<.006));assert.ok(ue.solar.north[1]>ue.solar.south[1]&&ue.solar.north[2]<ue.solar.south[2]);
  if(!phone){await page.locator('[data-place="Front stone · oblique"]').click();await page.locator('#lighting').selectOption('evening');await capture('front-lighting-evening');const f=await page.evaluate(()=>window.renderLab.getState().stats.fixtureAudit.site);checkpoint('exterior fixture grouping',f.mounts);assert.equal(f.mounts.length,8);const ext=f.lights.filter(a=>a.profile==='exterior-directional');assert.equal(ext.length,23);for(const m of f.mounts){const pair=ext.filter(a=>a.fixtureGroup===m.label);assert.equal(pair.length,2);assert.equal(pair[0].visible,pair[1].visible);}}
  assert.deepEqual(errors,[]);checkpoint('passed',{profile});
 }catch(e){checkpoint('failed',{message:String(e),stack:e.stack});try{await page.screenshot({path:dir+'/failure-screen.png',timeout:15000})}catch(_){}throw e;}finally{await timed('browser close',15000,()=>browser.close());clearTimeout(watchdog);}
})().catch(e=>{checkpoint('fatal',{message:String(e),stack:e.stack});console.error(e);process.exit(1);});
