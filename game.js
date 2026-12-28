(() => {
'use strict';
const $ = id => document.getElementById(id);
const canvas = $('canvas'), ctx = canvas.getContext('2d'), game = $('game'), field = $('playfield');
const sprites = new Image(), pig = new Image();
sprites.src = './assets/collectibles.png'; pig.src = './assets/pig.png';
const types = [
  {name:'蘋果',value:10,index:0,weight:19},
  {name:'香蕉',value:20,index:1,weight:18},
  {name:'西瓜',value:30,index:2,weight:15},
  {name:'仙桃',value:50,index:3,weight:12},
  {name:'包子',value:30,index:4,weight:12},
  {name:'黃金包子',value:100,index:5,weight:5},
  {name:'炸彈',label:'−1 生命',index:6,weight:8,hazard:true},
  {name:'臭襪',label:'−30 分',index:7,weight:7,hazard:true},
  {name:'時光鐘',label:'+5 秒',index:8,weight:4,special:true}
];
const rank = n => n>=800?'至尊食神':n>=500?'天蓬元帥':n>=400?'美食達人':n>=200?'為食小豬':'初出茅廬';
const safeRead = (key,fallback) => {try{return localStorage.getItem(key)??fallback;}catch(e){return fallback;}};
const safeWrite = (key,value) => {try{localStorage.setItem(key,value);}catch(e){}};
let best = Number(safeRead('foodiePigBest',0))||0;
const effectDefault=t=>t.value??(t.index===6?1:t.index===7?30:5);
const effectMax=t=>t.index===6?5:t.index===8?30:500;
const effectMin=t=>t.index===7?0:1;
const effectUnit=t=>t.index===6?'格':t.index===8?'秒':'分';
const defaultConfig=()=>({time:45,lives:3,target:500,speed:1,rate:1,ramp:true,combo:true,frenzy:true,weights:types.map(t=>t.weight),values:types.map(effectDefault)});
const presets={
 easy:()=>({...defaultConfig(),time:60,lives:4,target:300,speed:.8,rate:.8,weights:[21,20,17,13,13,7,3,3,3]}),
 normal:defaultConfig,
 hard:()=>({...defaultConfig(),time:35,lives:2,target:700,speed:1.3,rate:1.3,weights:[15,16,12,10,10,5,15,13,4]})
};
const cloneConfig=c=>({...c,weights:[...c.weights],values:[...c.values]});
function sanitizeConfig(c){
 const d=defaultConfig(),num=(n,min,max,fallback,step=1)=>{n=Number(n);return Number.isFinite(n)?Math.min(max,Math.max(min,Math.round(n/step)*step)):fallback;};
 if(!c||typeof c!=='object')return d;
 for(const [k,min,max,step] of [['time',15,180,5],['lives',1,5,1],['target',50,5000,50],['speed',.5,2,.1],['rate',.5,2,.1]])d[k]=+num(c[k],min,max,d[k],step).toFixed(2);
 for(const k of ['ramp','combo','frenzy'])if(typeof c[k]==='boolean')d[k]=c[k];
 if(Array.isArray(c.weights))d.weights=types.map((t,i)=>num(c.weights[i],0,100,t.weight));
 if(Array.isArray(c.values))d.values=types.map((t,i)=>num(c.values[i],effectMin(t),effectMax(t),effectDefault(t)));
 if(!d.weights.slice(0,6).some(w=>w>0))d.weights=types.map(t=>t.weight);
 return d;
}
function readSavedSettings(){try{return sanitizeConfig(JSON.parse(safeRead('foodiePigCustomSettings','null')));}catch{return defaultConfig();}}
let config=defaultConfig(),customMode=false,savedSettings=readSavedSettings();
const configKey=c=>JSON.stringify(c);
const customRecordKey=c=>'foodiePigCustomBest:'+configKey(c);
function activeBest(){return customMode?(Number(safeRead(customRecordKey(config),0))||0):best;}
function saveBest(value){if(customMode)safeWrite(customRecordKey(config),value);else {best=value;safeWrite('foodiePigBest',best);}}
let muted = safeRead('foodiePigMuted','false')==='true';
let audioCtx, music = null;
let W=1,H=1,DPR=1, playerX=0, targetX=null, keys=new Set(), directions=new Set(), pointer=null;
let state='menu', priorState='playing', score=0, lives=3, remaining=45, combo=0, maxCombo=0, foods=0, power=0, frenzy=0, elapsed=0, count=3, spawnDelay=0, invulnerable=0, impact=0, moving=0, last=0, notifyUntil=0, worldTime=0;
let objects=[], particles=[], popups=[];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (n,l,h)=> Math.min(h, Math.max(l,n));
const portrait=()=> W/H<1;
function resize(){
  const old=W;
  W=Math.max(1,field.clientWidth); H=Math.max(1,field.clientHeight);
  DPR=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(W*DPR); canvas.height=Math.round(H*DPR); ctx.setTransform(DPR,0,0,DPR,0,0);
  if(old>1){playerX=playerX/old*W; for(const o of objects)o.x=o.x/old*W; if(targetX!==null)targetX=targetX/old*W;}
  else playerX=W/2;
}
new ResizeObserver(resize).observe(field);
function dimensions(){
 const h=portrait()?Math.min(H*.31,170):Math.min(H*.55,W*.185,280);
 const scale=frenzy>0?1.23:1, width=h*(pig.naturalWidth/pig.naturalHeight||.94)*scale;
 return {h:h*scale,w:width,y:H-h*scale-2,catchY:H-h*scale*.56-2,catchW:width*(frenzy>0?.46:.31)};
}
function showPanel(id){ game.classList.toggle('settings-open',id==='settings');$('overlay').hidden=!id; for(const p of ['menu','tutorial','settings','paused','results'])$(p).hidden=p!==id; if(id){const btn=$(id).querySelector('button');requestAnimationFrame(()=>btn?.focus({preventScroll:true}));}}
function notify(msg){$('notice').textContent=msg;$('notice').classList.add('show');notifyUntil=worldTime+1.4;}
const hudCache={};
function change(key,value,apply){if(hudCache[key]!==value){hudCache[key]=value;apply();}}
function updateHUD(){
 change('time',Math.ceil(remaining),()=>$('time').innerHTML=Math.ceil(remaining)+'<small>秒</small>');
 change('score',score,()=>$('score').textContent=score);
 change("lives",lives+"/"+config.lives,()=>{ $("hearts").classList.toggle("many",config.lives>3);$("hearts").innerHTML=Array.from({length:config.lives},(_,i)=>'<span class="heart'+(i>=lives?' lost':'')+'"></span>').join(""); $("hearts").setAttribute("aria-label","生命值 "+lives+" 格");});
 change('combo',combo,()=>{$('combo').innerHTML='連擊 <b>×'+combo+'</b>';$('combo').classList.toggle('hot',combo>=5&&config.combo);});
 const energy=Math.round(frenzy>0?frenzy/5*100:power); change('energy',energy,()=>{$('energy-fill').style.width=energy+'%';document.querySelector('.energy-track').setAttribute('aria-valuenow',energy);});
 $('energy-fill').classList.toggle('full',frenzy>0);

 const hint=frenzy>0?'為食暴走！ '+Math.ceil(frenzy)+' 秒':combo>=5&&config.combo?'雙倍分數！繼續連擊！':'左右移動，接住美食！';change('hint',hint,()=>$('hint').textContent=hint);
 $('pause').disabled=state!=='playing'&&state!=='countdown';
}
function setupAudio(){
 try {if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)(); if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});}catch{}
 if(!music && document.querySelector('meta[name="bgm"]')){music=new Audio('./assets/bgm.mp3');music.loop=true;music.volume=.28;music.preload='auto';}
}
function musicSync(){if(!music)return; if(!muted&&(state==='playing'||state==='countdown'))music.play().catch(()=>{});else music.pause();}
function beep(kind){
 if(muted||!audioCtx)return;
 try{
  const now=audioCtx.currentTime, osc=audioCtx.createOscillator(), gain=audioCtx.createGain();
  osc.type=kind==='hurt'?'triangle':'sine';
  let hz=kind==='hurt'?145:kind==='bonus'?820:kind==='frenzy'?650:kind==='start'?520:480+Math.min(combo,12)*24;
  osc.frequency.setValueAtTime(hz,now);osc.frequency.exponentialRampToValueAtTime(kind==='hurt'?80:hz*1.22,now+.13);
  gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(kind==='hurt'?.11:.08,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+.15);
  osc.connect(gain);gain.connect(audioCtx.destination);osc.start(now);osc.stop(now+.16);
 }catch{}
}
function soundUI(){ $('sound').setAttribute('aria-pressed',String(muted));$('sound').setAttribute('aria-label',muted?'開啟聲音':'關閉聲音');}
$('sound').onclick=()=>{muted=!muted;safeWrite('foodiePigMuted',muted);setupAudio();soundUI();musicSync();if(!muted)beep('start');};
function resetInput(){keys.clear();directions.clear();targetX=null;pointer=null;$('left').classList.remove('pressed');$('right').classList.remove('pressed');}
function reset(){
 score=0;lives=config.lives;remaining=config.time;combo=0;maxCombo=0;foods=0;power=0;frenzy=0;elapsed=0;count=3;spawnDelay=.12;invulnerable=0;impact=0;objects=[];particles=[];popups=[];playerX=W/2;resetInput();$('notice').classList.remove('show');updateHUD();
}
function start(){setupAudio();reset();state='countdown';$('countdown').hidden=false;$('countdown').textContent='3';showPanel(null);updateHUD();musicSync();beep('start');}
function menu(){state='menu';config=defaultConfig();customMode=false;reset();$('countdown').hidden=true;showPanel('menu');$('best').textContent=best;musicSync();updateHUD();}
function pause(){
 if(state!=='playing'&&state!=='countdown')return; priorState=state;state='paused';resetInput();$('countdown').hidden=true;showPanel('paused');updateHUD();musicSync();
}
function resume(){if(state!=='paused')return;state=priorState;showPanel(null);if(state==='countdown')$('countdown').hidden=false;setupAudio();musicSync();updateHUD();}
function finish(){
 state='results';resetInput();musicSync();if(score>activeBest())saveBest(score);
 $('result-title').textContent=score>=config.target?'挑戰成功！':'挑戰完成';
 $('result-score').textContent=score;$('rank').textContent=rank(score);$('result-combo').textContent=maxCombo;$('result-foods').textContent=foods;$('result-best').textContent=activeBest();$('result-mode').textContent=customMode?'此自訂設定最高紀錄':'最高紀錄';
 $('result-status').textContent=score>=config.target?'恭喜你達成 '+config.target+' 分挑戰！':'再接再厲，挑戰 '+config.target+' 分！';
 showPanel('results');updateHUD();
}
function startStandard(){config=defaultConfig();customMode=false;start();}
$('start').onclick=startStandard;$('guide-start').onclick=startStandard;$('restart').onclick=start;

// Settings form: settings are saved only after validation and explicit confirmation.
const formFields={time:'setting-time',lives:'setting-lives',target:'setting-target',speed:'setting-speed',rate:'setting-rate',ramp:'setting-ramp',combo:'setting-combo',frenzy:'setting-frenzy'};
const form=$('settings-form');
function formConfig(){
 const c=defaultConfig();
 for(const [key,id] of Object.entries(formFields)){const el=$(id); c[key]=el.type==='checkbox'?el.checked:Number(el.value);}
 c.weights=types.map((t,i)=>$('drop-enabled-'+i).checked?Number($('drop-weight-'+i).value):0);
 c.values=types.map((t,i)=>Number($('drop-effect-'+i).value));
 return c;
}
function updateSettingsPreview(){
 const c=formConfig(), total=c.weights.reduce((a,b)=>a+(Number.isFinite(b)&&b>0?b:0),0);
 $('speed-value').textContent=c.speed.toFixed(1)+'×';$('rate-value').textContent=c.rate.toFixed(1)+'×';
 for(const t of types){
  const i=t.index,enabled=$('drop-enabled-'+i).checked;
  $('drop-row-'+i).classList.toggle('off',!enabled);
  $('drop-weight-'+i).disabled=!enabled;$('drop-effect-'+i).disabled=!enabled;
  $('drop-chance-'+i).textContent=enabled&&total>0?Math.max(0,c.weights[i]/total*100).toFixed(1)+'%':'已關閉';
 }
 const matching=Object.keys(presets).find(k=>configKey(c)===configKey(presets[k]()));
 for(const btn of document.querySelectorAll('[data-preset]'))btn.setAttribute('aria-pressed',String(btn.dataset.preset===matching));
 $('preset-custom').hidden=!!matching;
 $('settings-error').hidden=true;
}
function fillSettings(c){
 for(const [key,id] of Object.entries(formFields)){const el=$(id);if(el.type==='checkbox')el.checked=c[key];else el.value=c[key];}
 for(const t of types){
  const i=t.index;$('drop-enabled-'+i).checked=c.weights[i]>0;$('drop-weight-'+i).value=c.weights[i]||t.weight;
  $('drop-effect-'+i).value=c.values[i];
 }
 updateSettingsPreview();
}
function initSettings(){
 $('drop-settings').innerHTML=types.map(t=>{
  const i=t.index;
  return '<div class="drop-row" id="drop-row-'+i+'"><label class="drop-item" for="drop-enabled-'+i+'"><input class="drop-toggle" id="drop-enabled-'+i+'" type="checkbox" aria-label="啟用'+t.name+'"><span class="drop-icon" style="background-position:'+((i%4)/3*100)+'% '+(Math.floor(i/4)/2*100)+'%" aria-hidden="true"></span><span class="drop-label">'+t.name+'<small id="drop-chance-'+i+'"></small></span></label><input id="drop-weight-'+i+'" type="number" min="1" max="100" step="1" required inputmode="numeric" aria-label="'+t.name+'出現權重"><div class="drop-effect"><input id="drop-effect-'+i+'" type="number" min="'+effectMin(t)+'" max="'+effectMax(t)+'" step="1" required inputmode="numeric" aria-label="'+t.name+'效果數值"><small>'+(t.hazard?'−':'+')+effectUnit(t)+'</small></div></div>';
 }).join('');
 form.addEventListener('submit',e=>e.preventDefault());
 form.addEventListener('input',updateSettingsPreview);
 for(const btn of document.querySelectorAll('[data-preset]'))btn.addEventListener('click',()=>fillSettings(presets[btn.dataset.preset]()));
 $('reset-settings').onclick=()=>fillSettings(defaultConfig());
 $('custom').onclick=()=>{fillSettings(savedSettings);showPanel('settings');document.querySelector('.settings-scroll').scrollTop=0;};
 $('settings-back').onclick=menu;
 $('save-settings').onclick=()=>commitSettings(false);
 $('custom-start').onclick=()=>commitSettings(true);
}
function commitSettings(play){
 if(!form.reportValidity())return;
 const draft=formConfig();
 if(!draft.weights.slice(0,6).some(w=>w>0)){
  const error=$('settings-error');error.textContent='請至少勾選一種食物，才能開始遊戲。';error.hidden=false;error.scrollIntoView({block:'nearest',behavior:'smooth'});return;
 }
 savedSettings=sanitizeConfig(draft);safeWrite('foodiePigCustomSettings',configKey(savedSettings));
 if(play){config=cloneConfig(savedSettings);customMode=true;start();}
 else menu();
}
$('guide').onclick=()=>showPanel('tutorial');$('guide-back').onclick=menu;$('pause-menu').onclick=menu;$('result-menu').onclick=menu;
$('pause').onclick=pause;$('resume').onclick=resume;
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(game.requestFullscreen)await game.requestFullscreen();else notify('可使用瀏覽器橫向全螢幕');}catch{notify('此裝置未支援全螢幕');}};
document.addEventListener('fullscreenchange',()=>{$('fullscreen').setAttribute('aria-pressed',String(!!document.fullscreenElement));resize();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.addEventListener('blur',()=>{if(state==='playing'||state==='countdown')pause();});
for(const [id,dir] of [['left',-1],['right',1]]){
 const btn=$(id);btn.addEventListener('pointerdown',e=>{e.preventDefault();if(state!=='playing'&&state!=='countdown')return;btn.setPointerCapture(e.pointerId);directions.add(dir);targetX=null;btn.classList.add('pressed');});
 const end=()=>{directions.delete(dir);btn.classList.remove('pressed');};
 for(const event of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(event,end);
 btn.addEventListener('click',e=>{if(e.detail===0&&(state==='playing'||state==='countdown')){targetX=clamp(playerX+dir*W*.13,0,W);}});
}
window.addEventListener('keydown',e=>{
 if(['ArrowLeft','ArrowRight','a','A','d','D',' ','Escape','p','P'].includes(e.key)){
  if(['ArrowLeft','ArrowRight','a','A','d','D'].includes(e.key)&&['playing','countdown'].includes(state)){e.preventDefault();keys.add(e.key.toLowerCase());targetX=null;}
  if(!e.repeat&&['Escape','p','P'].includes(e.key)){if(state==='paused')resume();else pause();}
 }
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
function aim(e){if(!['playing','countdown'].includes(state))return;const rect=canvas.getBoundingClientRect();targetX=clamp(e.clientX-rect.left,0,W);}
canvas.addEventListener('pointerdown',e=>{e.preventDefault();pointer=e.pointerId;canvas.setPointerCapture(e.pointerId);aim(e);});
canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||pointer===e.pointerId)aim(e);});
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,()=>{pointer=null;});
function pickType(foodOnly=false){
 const available=types.filter(t=>config.weights[t.index]>0&&(!foodOnly||(!t.hazard&&!t.special)));
 const total=available.reduce((sum,t)=>sum+config.weights[t.index],0);
 let roll=Math.random()*total;
 for(const t of available){roll-=config.weights[t.index];if(roll<0)return t;}
 return available[available.length-1]||types[0];
}
function spawn(first=false){
 const t=first?(customMode?pickType(true):types[3]):pickType(), size=portrait()?clamp(W*.155,41,66):clamp(W*.06,43,89);
 const x=first?playerX:size*.55+Math.random()*(W-size*1.1);
 const speed=(first?Math.max(180,H*.43):Math.max(105,H*(.26+(config.ramp?Math.min(elapsed,45)*.004:0))+Math.random()*H*.065))*config.speed;
 objects.push({t,x,y:first?size*.4:-size/2,v:speed,size,rotation:(Math.random()-.5)*.15,seed:Math.random()*7});
}
function pop(txt,x,y,color='#e9a516'){popups.push({txt,x,y,life:1,color});}
function burst(x,y,color){
 if(reduceMotion)return;
 for(let i=0;i<11;i++){let a=Math.random()*Math.PI*2,s=34+Math.random()*90;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.6+Math.random()*.3,color,size:2+Math.random()*4});}
}
function catchObject(o){
 const d=dimensions(), t=o.t, effect=config.values[t.index];
 if(t.hazard){
  if(frenzy>0){pop('免疫！',o.x,d.catchY,'#f3b316');return;}
  if(t.index===6){if(invulnerable>0)return;lives=Math.max(0,lives-effect);invulnerable=1.0;pop('−'+effect+' 生命',o.x,d.catchY,'#c83c29');}
  else{score=Math.max(0,score-effect);pop('−'+effect,o.x,d.catchY,'#c83c29');}
  combo=0;impact=-.25;beep('hurt');burst(o.x,d.catchY,'#dd573a');notify(t.index===6?'小心炸彈！':'臭襪！');
 }else if(t.special){remaining+=effect;pop('+'+effect+' 秒',o.x,d.catchY,'#287f63');beep('bonus');}
 else{
  combo++;maxCombo=Math.max(combo,maxCombo);foods++;const points=effect*(combo>=5&&config.combo?2:1);score+=points;impact=.18;
  pop('+'+points,o.x,d.catchY);burst(o.x,d.catchY,'#ffda62');beep(t.index===5?'bonus':'catch');
  if(combo===5&&config.combo)notify('連擊 ×5！雙倍分數');
  if(frenzy<=0&&config.frenzy){power+=15;if(power>=100){power=0;frenzy=5;notify('為食暴走！');beep('frenzy');}}
 }
}
function process(dt){
 worldTime+=dt; if(notifyUntil<worldTime)$('notice').classList.remove('show');
 const d=dimensions();
 if(state==='playing'||state==='countdown'){
  const left=keys.has('arrowleft')||keys.has('a')||directions.has(-1),right=keys.has('arrowright')||keys.has('d')||directions.has(1);
  const margin=d.w*.38,speed=Math.max(250,W*1.13);
  let vx=(right?1:0)-(left?1:0);
  if(vx){targetX=null;playerX+=vx*speed*dt;moving=vx;}
  else if(targetX!==null){const delta=targetX-playerX;playerX+=clamp(delta,-speed*2*dt,speed*2*dt);moving=Math.abs(delta)>4?Math.sign(delta):0;}else moving=0;
  playerX=clamp(playerX,margin,W-margin);
 }
 if(state==='countdown'){
   const old=Math.ceil(count);count-=dt;
   if(count<=0){state='playing';$('countdown').hidden=true;spawn(true);spawnDelay=.46/config.rate;updateHUD();notify('開始！');beep('start');}
   else if(Math.ceil(count)!==old){$('countdown').textContent=Math.ceil(count);beep('start');}
 }
 if(state!=='playing')return;
 remaining=Math.max(0,remaining-dt);elapsed+=dt;frenzy=Math.max(0,frenzy-dt);invulnerable=Math.max(0,invulnerable-dt);impact*=Math.pow(.012,dt);
 spawnDelay-=dt;
 if(spawnDelay<=0){spawn();spawnDelay=Math.max(.32,.76-(config.ramp?elapsed*.009:0))*( .78+Math.random()*.5)/config.rate;}
 for(let i=objects.length-1;i>=0;i--){
  const o=objects[i],oldY=o.y; o.y+=o.v*dt;
  if(frenzy>0&&!o.t.hazard&&o.y>H*.2&&Math.abs(playerX-o.x)<d.w*1.8)o.x+=(playerX-o.x)*Math.min(dt*4,1);
  const hitX=Math.abs(o.x-playerX)<d.catchW+o.size*.23;
  if(hitX&&oldY<d.catchY+o.size*.40&&o.y>=d.catchY-o.size*.28){catchObject(o);objects.splice(i,1);continue;}
  if(o.y>H+o.size){if(!o.t.hazard&&!o.t.special)combo=0;objects.splice(i,1);}
 }
 for(const p of particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=110*dt;}
 particles=particles.filter(p=>p.life>0);
 for(const p of popups){p.life-=dt;p.y-=38*dt;}popups=popups.filter(p=>p.life>0);
 updateHUD();if(remaining<=0||lives<=0)finish();
}
function drawSprite(index,x,y,size,rotation=0){
 if(!sprites.complete||!sprites.naturalWidth)return;
 const sw=sprites.naturalWidth/4,sh=sprites.naturalHeight/3;
 ctx.save();ctx.translate(x,y);ctx.rotate(rotation);ctx.drawImage(sprites,(index%4)*sw,Math.floor(index/4)*sh,sw,sh,-size/2,-size/2,size,size);ctx.restore();
}
function render(){
 ctx.clearRect(0,0,W,H);
 const d=dimensions();
 if(!['menu','results'].includes(state)){
  for(const o of objects){ctx.save();ctx.strokeStyle='rgba(255,255,255,.58)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(o.x,o.y-o.size*.36);ctx.lineTo(o.x,o.y-o.size*.72);ctx.stroke();ctx.restore();drawSprite(o.t.index,o.x,o.y,o.size,o.rotation);}
 }
 if(state==='menu'||state==='results')return;
 const bob=reduceMotion?0:(moving&&state==='playing'?Math.sin(worldTime*20)*2.7:Math.sin(worldTime*2.8)*1.4);
 ctx.save();ctx.fillStyle='#48633444';ctx.beginPath();ctx.ellipse(playerX,H-5,d.w*.32,Math.max(4,d.h*.025),0,0,Math.PI*2);ctx.fill();ctx.restore();
 if(pig.complete&&pig.naturalWidth){
  ctx.save();ctx.translate(playerX,d.y+bob+d.h/2);ctx.rotate(reduceMotion?0:impact*.22+moving*.035);
  if(frenzy>0){ctx.shadowColor='#ffcf36';ctx.shadowBlur=20;ctx.filter='saturate(1.16)';}
  if(invulnerable>0&&Math.floor(invulnerable*12)%2)ctx.globalAlpha=.5;
  ctx.scale(1+Math.max(0,impact)*.55,1-Math.max(0,impact)*.2);
  ctx.drawImage(pig,-d.w/2,-d.h/2,d.w,d.h);ctx.restore();
 }
 for(const p of particles){ctx.globalAlpha=clamp(p.life*2,0,1);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill();}
 ctx.globalAlpha=1;
 for(const p of popups){ctx.globalAlpha=Math.min(1,p.life*2.5);ctx.font='900 '+clamp(W*.026,20,36)+'px "Microsoft JhengHei",sans-serif';ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#fff1c2';ctx.strokeText(p.txt,p.x,p.y);ctx.fillStyle=p.color;ctx.fillText(p.txt,p.x,p.y);}
 ctx.globalAlpha=1;
}
function frame(ms){const dt=Math.min(.05,(ms-(last||ms))/1000);last=ms;process(dt);render();requestAnimationFrame(frame);}
function init(){
 resize();$('best').textContent=best;soundUI();updateHUD();initSettings();
 $('item-guide').innerHTML=types.map(t=>'<div><div class="icon" style="background-position:'+((t.index%4)/3*100)+'% '+(Math.floor(t.index/4)/2*100)+'%"></div><span>'+t.name+'</span><strong>'+(t.label||('+'+t.value+' 分'))+'</strong></div>').join('');
 $('loading').hidden=true;requestAnimationFrame(frame);
}
Promise.all([pig.decode(),sprites.decode()]).then(init).catch(()=>{$('loading').textContent='素材載入失敗，請確認 assets 資料夾完整，然後重新整理。';});
})();
