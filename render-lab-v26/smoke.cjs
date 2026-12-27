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
  await page.goto('http://127.0.0.1:8765/render-lab-v26/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.renderLab&&window.renderLab.getState().triangles>1000,{},{timeout:90000});
  await page.selectOption('#labRes','1920');
  for(const engine of ['base','three','three-ultra','babylon','gpu']){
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
     const data=await page.locator('#viewport').screenshot({path,timeout:30000});
     const png=PNG.sync.read(data),colors=new Set();for(let y=Math.floor(png.height*.08);y<png.height*.85;y+=7)for(let x=Math.floor(png.width*.05);x<png.width*.95;x+=7){let i=(y*png.width+x)*4;colors.add((png.data[i]>>3)*1024+(png.data[i+1]>>3)*32+(png.data[i+2]>>3));}
     assert.ok(colors.size>30,'Potential blank frame: '+colors.size+' quantized colors');
     results.push({engine,view,status:'PASS',...state,colors:colors.size});
    }
   }catch(e){results.push({engine,status:'FAIL',error:String(e)});}
  }
 }finally{
  fs.writeFileSync('render-lab-results/results.json',JSON.stringify({results,errors},null,2));
  console.log(JSON.stringify({results,errors},null,2));
  await browser.close();
 }
 if(results.some(r=>r.status==='FAIL')||!results.some(r=>r.engine==='three'&&r.status==='PASS')||!results.some(r=>r.engine==='three-ultra'&&r.status==='PASS')||!results.some(r=>r.engine==='babylon'&&r.status==='PASS'))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
