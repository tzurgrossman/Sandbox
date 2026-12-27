// Test the real page's state handlers and gallery loader without a GPU.
// Image load is stubbed here; real image rendering is checked separately in Blender.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const values={boardLength:'240',boardDepth:'35',boardThickness:'4',boardFloor:'12',boardGap:'22',boardFinish:'natural',diningLength:'190',tvsize:'75',quality:'high',lighting:'day',renderer:'realistic',exposure:'0',photoQuality:'mac',pw:'4',pg:'2',kw:'4',kg:'2',sunDate:'2026-06-21',sunTime:'720',sunTZ:'auto',sunBearing:'192.5',sunLat:'33.03995',sunLon:'35.11189',windFrom:'270'};
const checked=['walls','glazing','context','ceiling','fixtures','stoolsVisible','shadows','outVisible','outRoofs','outWalls','outStool','outOpen','solarEnabled'];
const els={},queue=[],requested=[];
const stub=id=>els[id]??={value:values[id]??'',checked:checked.includes(id),hidden:true,clientWidth:1280,clientHeight:800,classList:{toggle(){}},listeners:{},addEventListener(k,v){(this.listeners[k]??=[]).push(v)},attributes:{},setAttribute(k,v){this.attributes[k]=v},toggleAttribute(k,b){if(b)this.attributes[k]='';else delete this.attributes[k]},getContext(){return null},textContent:'',innerHTML:''};
const document={getElementById:stub,querySelectorAll:()=>[]},window={addEventListener(){}},api={};
const names=['living','wide','kitchen','dining','niche','detail','sofaDetail','chairDetail','tv','glass','whole','porch','outKitchen','garden','siteTop','siteSide'];
const manifest={version:26,views:Object.fromEntries(['day','evening'].flatMap(light=>names.map(v=>[light+'/'+v,{file:light+'/'+v+'.png',width:6144,height:3840}])))};
class MockImage {naturalWidth=6144;naturalHeight=3840;set src(url){requested.push(url);queue.push(()=>this.onload())}}
const fetch=async()=>({ok:true,json:async()=>manifest});
const marker='try{installExterior();refreshConsole();drawPlan();if(!gl)';
assert(js.includes(marker));
const hook="api.state=()=>({mode,eligible:defaultGalleryConfig(),hero:activeHero,manifest:heroManifest});api.select=setView;api.init=async()=>{await loadGallery();setView('garden')};\n";
new Function('document','window','requestAnimationFrame','Image','fetch','api',js.replace(marker,hook+marker))(document,window,f=>queue.push(f),MockImage,fetch,api);
await api.init();
const flush=()=>{for(let i=0;queue.length&&i<100;i++)queue.shift()();assert.equal(queue.length,0)};
const event=(id,type)=>{for(const f of stub(id).listeners[type]||[])f({target:stub(id)});if(typeof stub(id)['on'+type]==='function')stub(id)['on'+type]({target:stub(id)})};
const light=v=>{stub('lighting').value=v;event('lighting','input');event('lighting','change');flush()};
const show=(l,v)=>{assert.equal(api.state().mode,v);assert(api.state().eligible);assert.equal(api.state().hero.url,'gallery-v26/'+l+'/'+v+'.png');assert.equal(stub('heroImage').hidden,false);assert.equal(+stub('sunTime').value,l==='evening'?1320:720);assert(stub('solarEnabled').checked)};
flush();show('day','garden');
api.select('living');flush();show('day','living');
light('evening');show('evening','living');assert.equal(stub('sunExactTime').value,'22:00');
light('day');show('day','living');
assert.equal(stub('sunExactTime').value,'12:00');
stub('sunTime').value=660;event('sunTime','input');flush();assert(stub('heroImage').hidden);
light('evening');assert(stub('heroImage').hidden);assert.equal(+stub('sunTime').value,660);assert(!stub('solarEnabled').checked);
stub('summerSun').onclick();api.select('living');flush();show('day','living');
stub('pg').value=6;event('pg','input');flush();assert(stub('heroImage').hidden);assert(!api.state().eligible);
stub('pg').value=2;event('pg','input');api.select('living');flush();show('day','living');
stub('enter3d').onclick();flush();assert.equal(api.state().mode,'plan');assert(stub('heroImage').hidden);
console.log('PASS: default day/evening, no-WebGL offline view, custom solar and slats, return to 2D plan');
