// Build the offline Cycles gallery directly from the current interactive model.
// Usage: node home-unified-v26/gallery-build.mjs [all|view|manifest] [smoke|draft|ultra] [day|evening] [tile 0–3]
// BLENDER_BIN can point to a specific Blender executable.
import {readFileSync,writeFileSync,mkdirSync,existsSync,rmSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=dirname(fileURLToPath(import.meta.url));
const dest=join(root,'gallery-v26');
const views=['living','wide','kitchen','dining','niche','detail','sofaDetail','chairDetail','tv','glass','whole','porch','outKitchen','garden','siteTop','siteSide'];
const command=process.argv[2]||'all',quality=process.argv[3]||'ultra',lighting=process.argv[4]||'day';
const tile=process.argv[5]===undefined?null:Number(process.argv[5]);
if(tile!==null&&(!Number.isInteger(tile)||tile<0||tile>3||command==='all'||command==='manifest'))throw Error('Tile must be 0–3 for one view');
const dimensions={smoke:[192,120,4],draft:[1200,750,24],ultra:[6144,3840,64]};
function region(tile){const [w,h,margin]=dimensions[quality],x=(tile%2)*w/2,y=Math.floor(tile/2)*h/2;return {w,h,x0:Math.max(0,x-margin),x1:Math.min(w,x+w/2+margin),y0:Math.max(0,y-margin),y1:Math.min(h,y+h/2+margin)}}
const lights=['day','evening'];if(!lights.includes(lighting))throw Error('Unknown lighting');
if(!['ultra','draft','smoke'].includes(quality))throw Error('Gallery requires ultra (6K), draft or smoke');
mkdirSync(dest,{recursive:true});
function manifest(){
 const entries={};
 for(const light of lights)for(const name of views){
  const file=join(dest,light,name+'.png'),png=readFileSync(file);
  if(png.length<10000||png.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Invalid PNG: '+name);
  const width=png.readUInt32BE(16),height=png.readUInt32BE(20);
  if(width!==6144||height!==3840)throw Error('Invalid 6K dimensions: '+light+'/'+name+' '+width+'x'+height);
  entries[light+'/'+name]={file:light+'/'+name+'.png',width,height};
 }
 writeFileSync(join(dest,'manifest.json'),JSON.stringify({version:26,renderer:'Blender Cycles',configuration:'V26 default, day and evening',views:entries},null,2)+'\n');
 console.log('Validated all thirty-two 6K PNGs and wrote manifest.');
}
if(command==='manifest'){if(quality!=='ultra')throw Error('Manifest requires ultra images');manifest();process.exit(0)}
if(command!=='all'&&!views.includes(command))throw Error('Unknown view: '+command);
const html=readFileSync(join(root,'index.html'),'utf8'),js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
if(!html.includes(' / V26'))throw Error('Expected V26 model; update gallery version before rebuilding.');
const values={boardLength:'240',boardDepth:'35',boardThickness:'4',boardFloor:'12',boardGap:'22',boardFinish:'natural',diningLength:'190',tvsize:'75',quality:'high',lighting:'day',renderer:'realistic',exposure:'0',photoQuality:'mac',pw:'4',pg:'2',kw:'4',kg:'2',sunDate:'2026-06-21',sunTime:'720',sunTZ:'auto',sunBearing:'192.5',sunLat:'33.03995',sunLon:'35.11189',windFrom:'270'};
const checked=['walls','glazing','context','ceiling','fixtures','stoolsVisible','shadows','outVisible','outRoofs','outWalls','outStool','outOpen','solarEnabled'];
const els={};
const stub=id=>els[id]??={value:values[id]??'',checked:checked.includes(id),clientWidth:1280,clientHeight:800,classList:{toggle(){}},addEventListener(){},attributes:{},setAttribute(k,v){this.attributes[k]=v},toggleAttribute(k,b){if(b)this.attributes[k]='';else delete this.attributes[k]},getContext(){return null},textContent:'',innerHTML:''};
const document={getElementById:stub,querySelectorAll:()=>[]},window={addEventListener(){}},api={};
const marker='try{installExterior();refreshConsole();drawPlan();if(!gl)';
if(!js.includes(marker))throw Error('Model boot marker changed');
const hook="api.prepare=(v,light)=>{refreshConsole();$('sunTime').value=light==='evening'?1320:720;refreshSun();if(!objects.length)build();setView(v);const cam=camera(),fov=(mode==='chairDetail'?37:mode==='sofaDetail'?43:interiorView?65:46)*Math.PI/180;return {cam,fov,scene:packPhotoScene(cam.eye),body:blenderBody,sunDir:lightDir.slice(),sunPower,dining:visible({tag:'diningfixture'},cam.eye),kitchen:visible({tag:'kitchenfixtures'},cam.eye)}};\n";
new Function('document','window','requestAnimationFrame','api','fetch',js.replace(marker,hook+marker))(document,window,()=>{},api,undefined);
const bin=process.env.BLENDER_BIN||(process.platform==='darwin'?'/Applications/Blender.app/Contents/MacOS/Blender':'blender');
const tmp=join(dest,'.work');mkdirSync(tmp,{recursive:true});
for(const light of command==='all'?lights:[lighting])for(const name of command==='all'?views:[command]){
 mkdirSync(join(dest,light),{recursive:true});
 const {cam,fov,scene,body,sunDir,sunPower,dining,kitchen}=api.prepare(name,light);
 const data=Buffer.from(scene.triangles.buffer,scene.triangles.byteOffset,scene.triangles.byteLength).toString('base64');
 const header='DATA = (\n'+data.match(/.{1,65536}/g).map(x=>JSON.stringify(x)).join('\n')+'\n)\nEYE = '+JSON.stringify(cam.eye)+'\nAT = '+JSON.stringify(cam.at)+'\nFOV = '+fov+'\nASPECT = 1.6\nDAY = '+(light==='evening'?.008:1)+'\nSUN_DIR = '+JSON.stringify(sunDir)+'\nSUN_POWER = '+sunPower+'\nEXTERIOR = True\nFIXTURES = True\nEXPOSURE = 0\nDINING_PENDANT = '+(dining?'True':'False')+'\nKITCHEN_LIGHTS = '+(kitchen?'True':'False')+'\n';
 const script=join(tmp,light+'-'+name+(tile===null?'':'-'+tile)+'.py');
 const tileDir=join(dest,'.tiles',quality,light);if(tile!==null)mkdirSync(tileDir,{recursive:true});
 const out=tile!==null?join(tileDir,name+'-'+tile+'.png'):quality!=='ultra'?join(tmp,light+'-'+name+'-'+quality+'.png'):join(dest,light,name+'.png');
 let python=body;
 if(tile!==null){
  const r=region(tile),marker='# Save the native scene first, then render.';
  if(!python.includes(marker))throw Error('Blender render marker changed');
  const border='scene.render.use_border=True\nscene.render.use_crop_to_border=True\nscene.render.border_min_x='+r.x0/r.w+'\nscene.render.border_max_x='+r.x1/r.w+'\nscene.render.border_min_y='+((r.h-r.y1)/r.h)+'\nscene.render.border_max_y='+((r.h-r.y0)/r.h)+'\n';
  python=python.replace(marker,border+marker);
 }
 if(existsSync(out))rmSync(out);writeFileSync(script,header+python);
 console.log('Rendering',light,name,scene.count.toLocaleString(),'triangles');
 const r=spawnSync(bin,['--background','--python-exit-code','1','--python',script,'--',quality,out],{stdio:'inherit',env:{...process.env,GALLERY_BUILD:'1'}});
 if(r.error||r.status!==0||!existsSync(out)||statSync(out).size<(quality==='smoke'?500:10000))throw Error('Blender failed for '+name+': '+(r.error||r.status));
 rmSync(script);
 const png=readFileSync(out),[w,h]=dimensions[quality],bounds=tile===null?{x0:0,x1:w,y0:0,y1:h}:region(tile);
 if(png.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||png.readUInt32BE(16)!==bounds.x1-bounds.x0||png.readUInt32BE(20)!==bounds.y1-bounds.y0)throw Error('Render dimensions invalid for '+light+'/'+name+' tile '+tile+': '+png.readUInt32BE(16)+'x'+png.readUInt32BE(20));
 console.log(quality+' render validated'+(tile===null?'':' tile '+tile));
}
if(command==='all'&&quality==='ultra')manifest();
