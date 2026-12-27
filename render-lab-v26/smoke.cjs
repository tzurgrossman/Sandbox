const {chromium}=require('playwright');
const {PNG}=require('pngjs');
const fs=require('fs');
const assert=require('node:assert/strict');
(async()=>{
 fs.mkdirSync('render-lab-results',{recursive:true});
 const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-unsafe-webgpu','--disable-vulkan-surface']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const results=[];
 try{
  await page.goto('http://127.0.0.1:8765/render-lab-v26/?baseline=1',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderLab&&window.renderLab.getState().triangles>1000,{},{timeout:90000});
  // Verify the studio shell before running renderer tests.
  await page.waitForSelector('#studioApp');
  assert.equal(await page.locator('#studioInspector').isVisible(),false,'Inspector should start collapsed');
  await page.locator('#studioSettings').click();
  assert.equal(await page.locator('#studioInspector').isVisible(),true);
  for(const tab of ['scene','light','graphics','export']){
   await page.locator('#studio-tab-'+tab).click();
   assert.equal(await page.locator('#studio-pane-'+tab).isVisible(),true);
   assert.equal(await page.locator('#studio-tab-'+tab).getAttribute('aria-selected'),'true');
  }
  await page.locator('#studio-tab-scene').click();
  assert.equal(await page.locator('#tvsize').isVisible(),true);
  await page.locator('#studio-tab-light').click();
  assert.equal(await page.locator('#sunTime').isVisible(),true);
  await page.locator('#studioSettings').click();
  await page.locator('#studioFocus').click();
  assert.equal(await page.locator('#studioNav').isVisible(),false);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#studioNav').isVisible(),true);
  for(const v of ['living','kitchen','porch','plan','orbit','living']){
   await page.locator('[data-view="'+v+'"]').click();
   assert.equal(await page.evaluate(()=>window.renderLab.getState().mode),v);
  }
  await page.screenshot({path:'render-lab-results/studio-desktop.png'});
  await page.locator('#studioSettings').click();
  await page.locator('#studio-tab-graphics').click();
  await page.screenshot({path:'render-lab-results/studio-graphics.png'});
  await page.locator('#studioSettings').click();
  const dimensions=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:window.innerWidth,view:document.getElementById('viewport').getBoundingClientRect().height}));
  assert.ok(dimensions.scroll<=dimensions.width+1&&dimensions.view>400,'Desktop viewport overflow or too short');
  await page.selectOption('#labRes','1920');
  for(const engine of ['base','three','three-ultra']){
   try{
    const chosen=await page.evaluate(e=>window.renderLab.select(e),engine);
    if(chosen!==engine){const error=await page.evaluate(()=>window.renderLab.getState().error);if(engine==='gpu'&&/WebGPU unavailable|adapter|WebGPU.*not supported/i.test(error)){results.push({engine,status:'UNSUPPORTED',error});continue}throw Error(error||'Unexpected engine '+chosen)}
    for(const view of ['living','kitchen','porch']){
     await page.evaluate(v=>window.renderLab.view(v),view);
     await page.waitForFunction(()=>window.renderLab.getState().ready,{},{timeout:30000});await page.waitForTimeout(1000);
     await page.evaluate(v=>window.renderLab.view(v),view);
     const state=await page.evaluate(()=>{let s=window.renderLab.getState();return {engine:s.engine,mode:s.mode,triangles:s.triangles,width:s.canvas.width,height:s.canvas.height,error:s.error}});
     assert.equal(state.engine,engine);assert.equal(state.mode,view);assert.ok(state.width>=1000&&state.height>=300);assert.ok(state.triangles>1000);
     const path='render-lab-results/'+engine+'-'+view+'.png';
     const data=Buffer.from(await page.evaluate(()=>{const canvas=window.renderLab.getState().canvas;return canvas.toDataURL('image/png').split(',')[1]}),'base64');fs.writeFileSync(path,data);
     const png=PNG.sync.read(data),colors=new Set();for(let y=Math.floor(png.height*.08);y<png.height*.85;y+=7)for(let x=Math.floor(png.width*.05);x<png.width*.95;x+=7){let i=(y*png.width+x)*4;colors.add((png.data[i]>>3)*1024+(png.data[i+1]>>3)*32+(png.data[i+2]>>3));}
     assert.ok(colors.size>30,'Potential blank frame: '+colors.size+' quantized colors');
     results.push({engine,view,status:'PASS',...state,colors:colors.size});
     if(engine==='three-ultra'&&view==='living'){
      const stats1=await page.evaluate(()=>window.renderLab.getState().stats);
      await page.evaluate(()=>window.renderLab.view('living'));
      const stats2=await page.evaluate(()=>window.renderLab.getState().stats);
      assert.equal(stats2.shadowUpdates,stats1.shadowUpdates,'Unchanged view should reuse the shadow map');
      assert.equal(stats2.aoScale,.65);assert.equal(stats2.aoWidth,Math.round(state.width*.65));
      await page.evaluate(()=>{const a=document.getElementById('ultraAO');a.value='full';a.dispatchEvent(new Event('change'));window.renderLab.view('living')});
      const stats3=await page.evaluate(()=>window.renderLab.getState().stats);assert.equal(stats3.aoScale,1);assert.equal(stats3.aoWidth,state.width);
      await page.evaluate(()=>{const a=document.getElementById('ultraAO');a.value='balanced';a.dispatchEvent(new Event('change'));window.renderLab.view('living')});
      results.push({engine,status:'PASS',check:'shadow cache and AO settings',stats:stats3});
     }
    }
   }catch(e){results.push({engine,status:'FAIL',error:String(e)});}
  }
 }finally{
  fs.writeFileSync('render-lab-results/results.json',JSON.stringify({results,errors},null,2));
  console.log(JSON.stringify({results,errors},null,2));
  await browser.close();
 }
 if(results.some(r=>r.status==='FAIL')||!results.some(r=>r.engine==='three'&&r.status==='PASS')||!results.some(r=>r.engine==='three-ultra'&&r.status==='PASS'))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
