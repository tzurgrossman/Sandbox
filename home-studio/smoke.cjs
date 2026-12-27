const {chromium}=require('playwright');
const {PNG}=require('pngjs');
const assert=require('node:assert/strict');const fs=require('fs');
(async()=>{
 fs.mkdirSync('house-studio-results',{recursive:true});const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});const page=await browser.newPage({viewport:{width:1440,height:900}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));const results=[];
 try{
 await page.goto('http://127.0.0.1:8765/home-studio/?test=1',{waitUntil:'domcontentloaded',timeout:60000});
 await page.waitForFunction(()=>window.houseStudio?.getState().engine==='three-ultra'&&window.renderLab.getState().ready,{},{timeout:120000});
 let state=await page.evaluate(()=>window.houseStudio.getState());assert.equal(state.mode,'walk');assert.equal(await page.locator('#labEngine').isVisible(),false);results.push({check:'default walk and dedicated renderer',state});
 await page.keyboard.down('ArrowLeft');await page.waitForTimeout(400);await page.keyboard.up('ArrowLeft');await page.waitForTimeout(300);
 let left=await page.evaluate(()=>window.houseStudio.getState());assert.ok(left.yaw>state.yaw+.02,'Left must turn left');
 await page.keyboard.down('ArrowRight');await page.waitForTimeout(400);await page.keyboard.up('ArrowRight');await page.waitForTimeout(300);
 let right=await page.evaluate(()=>window.houseStudio.getState());assert.ok(right.yaw<left.yaw-.02,'Right must turn right');results.push({check:'left/right turn direction',left:left.yaw,right:right.yaw});
 const before=right.openingStates.terrace;await page.locator('#houseOpeningToggle').click();await page.waitForTimeout(800);let after=await page.evaluate(()=>window.houseStudio.getState());assert.equal(after.openingStates.terrace,!before);results.push({check:'terrace door toggle'});
 await page.waitForFunction(()=>{const s=window.houseStudio.getState();return s.siteReady||!!s.siteLoadError},{},{timeout:180000});state=await page.evaluate(()=>window.houseStudio.getState());assert.equal(state.siteReady,true,state.siteLoadError||'site unavailable');results.push({check:'V10 site geometry loaded',stats:await page.evaluate(()=>window.renderLab.getState().stats)});
 for(const place of ['Living room','Kitchen','Street & parking','Garden','North bedroom','Master bathroom']){
 await page.locator('[data-place="'+place+'"]').click();await page.waitForTimeout(300);
 const state=await page.evaluate(()=>window.houseStudio.getState());assert.equal(state.mode,'walk');assert.ok(state.position.every(Number.isFinite));
 const raw=await page.evaluate(()=>window.renderLab.getState().canvas.toDataURL('image/png').split(',')[1]);const buf=Buffer.from(raw,'base64'),png=PNG.sync.read(buf),colors=new Set();for(let i=0;i<png.data.length;i+=4*131)colors.add((png.data[i]>>3)*1024+(png.data[i+1]>>3)*32+(png.data[i+2]>>3));assert.ok(colors.size>20,'Potential blank viewport '+place);fs.writeFileSync('house-studio-results/'+place.replace(/[^a-zA-Z0-9]+/g,'-')+'.png',buf);results.push({check:place,colors:colors.size,position:state.position});
 }
 await page.locator('[data-place="Living room"]').click();await page.locator('#lighting').selectOption('evening');await page.waitForTimeout(600);const raw=await page.evaluate(()=>window.renderLab.getState().canvas.toDataURL('image/png').split(',')[1]);fs.writeFileSync('house-studio-results/night.png',Buffer.from(raw,'base64'));
 }finally{fs.writeFileSync('house-studio-results/results.json',JSON.stringify({results,errors},null,2));console.log(JSON.stringify({results,errors},null,2));await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
