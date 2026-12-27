// Build the offline Cycles gallery directly from the current interactive model.
// Usage: node home-unified-v26/gallery-build.mjs [all|view|manifest] [high|ultra]
// BLENDER_BIN can point to a specific Blender executable.
import {readFileSync,writeFileSync,mkdirSync,existsSync,rmSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=dirname(fileURLToPath(import.meta.url));
const dest=join(root,'gallery-v26');
const views=['living','wide','kitchen','dining','niche','detail','sofaDetail','chairDetail','tv','glass','whole','porch','outKitchen','garden','siteTop','siteSide'];
const command=process.argv[2]||'all',quality=process.argv[3]||'ultra',lighting=process.argv[4]||'day';
const lights=['day','evening'];if(!lights.includes(lighting))throw Error('Unknown lighting');
if(!['ultra','smoke'].includes(quality))throw Error('Gallery requires ultra (6K) or smoke (CI only)');
mkdirSync(dest,{recursive:true});
function manifest(){
 const entries={};
 for(const light of lights)for(const name of views){
  const file=join(dest,light,name+'.png'),png=readFileSync(file);
  if(png.length<10000||png.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Invalid PNG: '+name);
  const width=png.readUInt32BE(16),height=png.readUInt32BE(20);
  if(Math.max(width,height)<6144)throw Error('Not a 6K render: '+name);
  entries[light+'/'+name]={file:light+'/'+name+'.png',width,height};
 }
 writeFileSync(join(dest,'manifest.json'),JSON.stringify({version:26,renderer:'Blender Cycles',configuration:'V26 default, day and evening',views:entries},null,2)+'\n');
 console.log('Validated all thirty-two 6K PNGs and wrote manifest.');
}
if(command==='manifest'){manifest();process.exit(0)}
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
new Function('document','window','requestAnimationFrame','api',js.replace(marker,hook+marker))(document,window,()=>{},api);
const bin=process.env.BLENDER_BIN||(process.platform==='darwin'?'/Applications/Blender.app/Contents/MacOS/Blender':'blender');
const tmp=join(dest,'.work');mkdirSync(tmp,{recursive:true});
for(const light of command==='all'?lights:[lighting])for(const name of command==='all'?views:[command]){
 mkdirSync(join(dest,light),{recursive:true});
 const {cam,fov,scene,body,sunDir,sunPower,dining,kitchen}=api.prepare(name,light);
 const data=Buffer.from(scene.triangles.buffer,scene.triangles.byteOffset,scene.triangles.byteLength).toString('base64');
 const header='DATA = (\n'+data.match(/.{1,65536}/g).map(x=>JSON.stringify(x)).join('\n')+'\n)\nEYE = '+JSON.stringify(cam.eye)+'\nAT = '+JSON.stringify(cam.at)+'\nFOV = '+fov+'\nASPECT = 1.6\nDAY = '+(light==='evening'?.008:1)+'\nSUN_DIR = '+JSON.stringify(sunDir)+'\nSUN_POWER = '+sunPower+'\nEXTERIOR = True\nFIXTURES = True\nEXPOSURE = 0\nDINING_PENDANT = '+(dining?'True':'False')+'\nKITCHEN_LIGHTS = '+(kitchen?'True':'False')+'\n';
 const script=join(tmp,light+'-'+name+'.py'),out=quality==='smoke'?join(tmp,'smoke.png'):join(dest,light,name+'.png');
 if(existsSync(out))rmSync(out);writeFileSync(script,header+body);
 console.log('Rendering',light,name,scene.count.toLocaleString(),'triangles');
 const r=spawnSync(bin,['--background','--python-exit-code','1','--python',script,'--',quality,out],{stdio:'inherit',env:{...process.env,GALLERY_BUILD:'1'}});
 if(r.error||r.status!==0||!existsSync(out)||statSync(out).size<(quality==='smoke'?500:10000))throw Error('Blender failed for '+name+': '+(r.error||r.status));
 rmSync(script);
 if(quality==='smoke'){const png=readFileSync(out);if(png.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||Math.max(png.readUInt32BE(16),png.readUInt32BE(20))!==192)throw Error('Smoke image dimensions invalid');console.log('Blender smoke render passed');}
}
if(command==='all')manifest();
