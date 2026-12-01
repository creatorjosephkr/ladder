const $=id=>document.getElementById(id),canvas=$('board'),ctx=canvas.getContext('2d');
const colors=['#edc16c','#93bdf5','#dd92ab','#9bc777','#b19ae4','#73c7c3','#e38e65','#d7da85','#8e9cea','#d888c7','#73b9a0','#dad2bb'];
let names=['용사 1','용사 2','용사 3','용사 4','용사 5','용사 6'],state='ready',speed=1,elapsed=0,total=2,winners=[],actors=[],bridges=[],routes=[],endpoints=[],last=0,muted=false,played=new Set(),audio,musicTimer,musicStep=0;
const rows=10,top=142,bottom=548,rowY=r=>top+38+r*36;
const START_INTERVAL = 5;
let allArrivedAt = null;
const JOBS = [
 {id:'warrior',name:'전사',color:'#a9c6db'},
 {id:'fire',name:'화염 마법사',color:'#f19a64'},
 {id:'lightning',name:'번개 마법사',color:'#c9a1ff'},
 {id:'fighter',name:'격투가',color:'#eecc73'},
 {id:'barbarian',name:'바바리안',color:'#cf9671'}
];
let jobs=[],prizeLanes=[],previewTreasures=false;
function assignJobs(){jobs=names.map((_,i)=>jobs[i]??random(JOBS.length))}
function monsterVisible(bridge,time){return bridge?.type===2 && bridge.windows.some(w=>time>=w.start&&time<w.end)}
function makeWindows(){let t=3+random(150)/10;const windows=[];while(t<1200){const end=t+5+random(90)/10;windows.push({start:t,end});t=end+3+random(130)/10}return windows}
function resetActors(){actors=routes.map((path,i)=>({path,i,job:jobs[i],x:path[0].x,y:top,event:null,startAt:i*START_INTERVAL,started:false,arrived:false,segment:0,segmentTime:0,entered:-1,travelTime:0,restarts:0,cleared:new Set(),lost:new Set(),combat:null,cooldown:0,pvp:null,pvpImmuneUntil:0,sink:null}))}
function prepareGame(){
 if(state==='running')return;
 stopCustomBgm();
 state='ready';elapsed=0;assignJobs();
 if(names.length<2||names.length>MAX_PLAYERS){
  actors=[];bridges=[];routes=[];endpoints=[];winners=[];prizeLanes=[];
  $('results').hidden=true;$('settings').hidden=false;$('finishOverlay').hidden=true;$('ready').hidden=false;
  $('status').textContent='참가자 선택';$('skip').disabled=true;
  updateTreasurePreview();
  return;
 }
 total=Math.max(1,Math.min(Math.floor(+$('prizes').value)||1,names.length-1));
 generate();
 winners=[];prizeLanes=[];
 const pool=names.map((_,i)=>i);
 for(let r=0;r<total;r++){const pick=random(pool.length);winners.push(pool[pick]);pool.splice(pick,1)}
 prizeLanes=winners.map(w=>endpoints[w]);
 $('results').hidden=true;$('settings').hidden=false;$('finishOverlay').hidden=true;$('ready').hidden=false;$('status').textContent='출발 준비';
 $('round').textContent='THE MOSSY DUNGEON';$('seed').textContent='5초 간격 출발';
 $('skip').textContent='결과 보기 →';$('skip').classList?.remove('highlight');$('skip').disabled=true;
 updateTreasurePreview();
}

function updateTreasurePreview(){
 const valid=prizeLanes.length>0;
 const revealed=state==='done'||previewTreasures;
 $('previewTreasures').setAttribute('aria-pressed',String(previewTreasures));
 $('hideTreasures').setAttribute('aria-pressed',String(!previewTreasures));
 $('previewTreasures').disabled=!valid||state==='done';
 $('hideTreasures').disabled=!valid||state==='done';
 $('prizePreview').textContent=!valid?'체크한 참가자가 2–12명이면 원정을 시작할 수 있습니다.':revealed
  ?'당첨 상자: '+prizeLanes.map(lane=>`${lane+1}번`).join(', ')+` (총 ${total}개)`
  :`당첨 상자: ? (${total}개 상자 숨김 · 결과 보기를 누르면 열립니다)`;
}
function setTreasurePreview(visible){
 if(state==='done'||!prizeLanes.length)return;
 previewTreasures=visible;updateTreasurePreview();save();
}
$('previewTreasures').onclick=()=>setTreasurePreview(true);
$('hideTreasures').onclick=()=>setTreasurePreview(false);

function random(n){const a=new Uint32Array(1),limit=Math.floor(4294967296/n)*n;do{crypto.getRandomValues(a)}while(a[0]>=limit);return a[0]%n}
function laneX(i){return 115+i*770/Math.max(1,names.length-1)}
function enterArcade() {
  if ($('arcadeScreen').hidden) return;
  stopCustomBgm();
  initAudio();
  fx('win');
  $('arcadeScreen').hidden = true;
  $('gameScreen').hidden = false;
  $('count').focus({preventScroll:true});
}
$('arcadeStart').onclick = enterArcade;
$('arcadeScreen').addEventListener('keydown', event => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'Enter' && event.target.tagName !== 'BUTTON') { event.preventDefault(); enterArcade(); }
});
// Keep the Enter shortcut available before the first click.
$('arcadeScreen').tabIndex = -1;
$('arcadeScreen').focus({preventScroll:true});
const MAX_ROSTER=100,MAX_PLAYERS=12;
let roster=names.map(name=>({id:crypto.randomUUID(),name,selected:true}));
let roundIds=[],roundSelectionSaved=false;
function save(){
 try{
  localStorage.setItem('ladder-settings',JSON.stringify({version:2,roster,previewTreasures,prizes:$('prizes').value,music:$('musicVolume').value,fx:$('fxVolume').value}));
  $('storageNotice').textContent='이름과 체크 상태는 이 브라우저에 자동 저장됩니다.';
 }catch{$('storageNotice').textContent='브라우저 저장을 사용할 수 없습니다. 현재 명단은 브라우저를 닫으면 유지되지 않습니다.'}
}
try{
 const saved=JSON.parse(localStorage.getItem('ladder-settings'));
 if(saved){
  previewTreasures=saved.previewTreasures===true;
  if(Array.isArray(saved.roster)&&saved.roster.length<=MAX_ROSTER&&saved.roster.every(p=>p&&typeof p.name==='string'&&typeof p.selected==='boolean')){
   const ids=new Set();
   roster=saved.roster.map(p=>{let id=typeof p.id==='string'&&p.id&&!ids.has(p.id)?p.id:crypto.randomUUID();ids.add(id);return {id,name:p.name.slice(0,14),selected:p.selected}});
  }else if(Array.isArray(saved.names)&&saved.names.length>=2&&saved.names.length<=12){
   roster=saved.names.map((name,i)=>({id:crypto.randomUUID(),name:String(name).slice(0,14)||`용사 ${i+1}`,selected:true}));
  }
  $('prizes').value=Math.min(11,Math.max(1,Number(saved.prizes)||2));
  $('musicVolume').value=saved.music??25;$('fxVolume').value=saved.fx??50;
 }
}catch{$('storageNotice').textContent='저장된 명단을 읽지 못해 기본 명단을 표시합니다.'}
function selectionMessage(){
 const count=roster.filter(p=>p.selected).length;
 return count<2?'참가자를 2명 이상 체크해 주세요.':count>MAX_PLAYERS?'한 게임에는 최대 12명까지 참여할 수 있습니다. 나머지는 체크를 해제해 대기자로 두세요.':'';
}
function updateRosterCounts(){
 const selected=roster.filter(p=>p.selected).length;
 $('count').value=selected;$('waitingCount').value=roster.length-selected;
 $('rosterTotal').textContent=`전체 ${roster.length}명`;
 $('rosterNotice').textContent=selectionMessage()||`참여 ${selected}명 · 대기 ${roster.length-selected}명`;
 $('startExpedition').disabled=state==='running'||!!selectionMessage();
 $('prizes').max=Math.max(1,Math.min(11,selected-1));
 $('prizes').value=Math.max(1,Math.min(+$('prizes').value||1,+$('prizes').max));
 $('waitingCount').max=MAX_ROSTER-selected;
 $('addWaiting').disabled=state==='running'||roster.length>=MAX_ROSTER;
 $('clearRoster').disabled=state==='running'||roster.length===0;
}
function renderNames(){
 const root=$('names');root.replaceChildren();
 roster.forEach((person,i)=>{
  const row=document.createElement('div');row.className='name'+(person.selected?'':' waiting');
  const check=document.createElement('input');check.type='checkbox';check.className='participant-check';check.checked=person.selected;
  check.setAttribute('aria-label',`${person.name||`명단 ${i+1}`} 참여 선택`);
  check.addEventListener('change',()=>{if(state==='running'){check.checked=person.selected;return}person.selected=check.checked;refreshRoster()});
  const input=document.createElement('input');input.type='text';input.value=person.name;input.maxLength=14;
  input.setAttribute('aria-label',`명단 ${i+1} 이름`);
  input.addEventListener('input',()=>{
   if(state==='running')return;
   person.name=input.value;check.setAttribute('aria-label',`${person.name||`명단 ${i+1}`} 참여 선택`);
   names=roster.filter(p=>p.selected).map((p,j)=>p.name.trim()||`용사 ${j+1}`);save();
  });
  const badge=document.createElement('span');badge.className='roster-state';badge.textContent=person.selected?'참여':'대기';
  row.append(check,input,badge);root.append(row);
 });
 updateRosterCounts();
}
function refreshRoster(){
 if(state==='running')return;
 names=roster.filter(p=>p.selected).map((p,i)=>p.name.trim()||`용사 ${i+1}`);
 jobs=[];roundIds=[];roundSelectionSaved=false;
 renderNames();prepareGame();save();
}
function setAllSelected(selected){if(state==='running')return;roster.forEach(p=>p.selected=selected);refreshRoster()}
function clearRoster(){
 if(state==='running'||!roster.length)return;
 if(typeof window?.confirm==='function'&&!window.confirm('전체 명단을 삭제할까요?'))return;
 roster=[];
 refreshRoster();
}
function changeWaitingCount(value){
 if(state==='running')return;
 const selected=roster.filter(p=>p.selected).length;
 const wanted=Math.max(0,Math.min(MAX_ROSTER-selected,Math.round(Number(value))||0));
 let waiting=roster.length-selected;
 if(wanted<waiting){
  // Only unchecked entries at the end of the waiting list are removed.
  for(let i=roster.length-1;i>=0&&waiting>wanted;i--)if(!roster[i].selected){roster.splice(i,1);waiting--}
 }else while(waiting++<wanted)roster.push({id:crypto.randomUUID(),name:`용사 ${roster.length+1}`,selected:false});
 refreshRoster();
}
function excludeRoundWinners(){
 if(roundSelectionSaved||!roundIds.length)return;
 const ids=new Set(winners.map(i=>roundIds[i]));
 roster.forEach(p=>{if(ids.has(p.id))p.selected=false});
 roundSelectionSaved=true;save();
}
$('selectAll').onclick=()=>setAllSelected(true);
$('deselectAll').onclick=()=>setAllSelected(false);
$('clearRoster').onclick=clearRoster;
$('waitingCount').onchange=e=>changeWaitingCount(e.target.value);
$('addWaiting').onclick=()=>changeWaitingCount(roster.filter(p=>!p.selected).length+1);
$('prizes').onchange=()=>{updateRosterCounts();save();prepareGame()};
// A bridge has one outcome for this round. Crossing swaps two lanes; a
// retreat keeps both lanes unchanged, preserving distinct final destinations.
function generate() {
  // Alternate disjoint lane pairs by row: neighboring bridges can never
  // share a junction. Every adjacent pair receives at least three links.
  bridges = [];
  for (let lane = 0; lane < names.length - 1; lane++) {
    const available = Array.from({length: rows / 2}, (_, i) => i * 2 + lane % 2);
    for (let i = available.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [available[i], available[j]] = [available[j], available[i]];
    }
    const count = 3 + random(3);
    available.slice(0, count).forEach((row, index) => {
      bridges.push({row, lane, type: index % 3, windows: makeWindows()});
    });
  }
  bridges.sort((a, b) => a.row - b.row || a.lane - b.lane);
  routes = []; endpoints = [];
  for (let start = 0; start < names.length; start++) {
    let lane = start;
    const path = [{x: laneX(start), y: top, event: null, at: 0}];
    const add = (x, y, event = null, duration = null, bridgeId = null) => {
      const from = path[path.length - 1];
      path.push({x, y, event, bridgeId, at: from.at + (duration ?? Math.max(.18, Math.hypot(x-from.x, y-from.y)/65))});
    };
    for (let row = 0; row < rows; row++) {
      const y = rowY(row);
      add(laneX(lane), y);
      const bridge = bridges.find(b => b.row === row && (lane === b.lane || lane === b.lane + 1));
      if (!bridge) continue;
      const origin = lane;
      const target = lane === bridge.lane ? lane + 1 : lane - 1;
      const middle = (laneX(lane) + laneX(target)) / 2;
      if (bridge.type === 1) {
        add(middle, y, 'return');
        add(laneX(origin), y, 'retreat');
        add(laneX(origin), y + 18, 'alternate');
      } else if (bridge.type === 2) {
        const encounter = middle + (laneX(origin) < middle ? -21 : 21);
        add(encounter, y, 'encounter', null, bridges.indexOf(bridge));
        lane = target;
        add(laneX(lane), y, 'pass');
      } else {
        lane = target;
        add(laneX(lane), y);
        // Collapse only after reaching the destination ladder. The fall is
        // vertical onto its next rung, never an off-bridge sideways arc.
        add(laneX(lane), y + 18, 'fall', .45);
      }
    }
    add(laneX(lane), bottom);
    routes.push(path); endpoints.push(lane);
  }
  resetActors();
}

function speak(actor,text,duration=2.6){if(!actor)return;actor.speech={text,expireAt:elapsed+duration}}

function notifySegment(actor, segment) {
  const messages = {
    fall: '발판이 무너졌다! 아래 발판에 착지합니다.',
    return: '다리가 끊어졌다! 갈림길로 되돌아갑니다.',
    fight: '몬스터 출현! 전투 중…',
    victory: '전투 승리! 몬스터를 지나갑니다.',
    defeat: '전투 패배! 처음 출발점에서 다시 시작합니다.',
    alternate: '다른 길로! 세로 사다리를 따라 우회합니다.'
  };
  const bubbleTexts = {
    fall: '으악! 발판이 무너졌다!',
    return: '앗! 다리가 끊어졌잖아!',
    fight: '몬스터다! 전투 시작!',
    victory: '승리! 비켜라 몬스터!',
    defeat: '으윽... 처음부터 다시!',
    alternate: '우회로로 돌아가자!'
  };
  if (!messages[segment.event]) return;
  const key = actor.i + ':' + actor.restarts + ':' + actor.segment;
  if (played.has(key)) return;
  played.add(key);
  if (bubbleTexts[segment.event]) speak(actor, bubbleTexts[segment.event]);
  announce(`${names[actor.i]} · ${messages[segment.event]}`);
  if (segment.event === 'victory') fx('win');
  else if (segment.event === 'defeat') fx('return');
  else if (['fall', 'return', 'fight'].includes(segment.event)) fx(segment.event);
}

function startCombat(actor,bridgeId){
 const won=actor.lost.has(bridgeId)||actor.restarts>=2||random(100)<60;
 actor.combat={bridgeId,won,time:0};actor.event='fight';
 speak(actor, `${JOBS[actor.job].name}, 몬스터와 전투!`);
 announce(`${names[actor.i]} · ${JOBS[actor.job].name}, 몬스터와 전투!`);fx('fight');
}
function startPvP(a,b){
 let aWon;
 if(a.restarts>=2&&b.restarts<2)aWon=true;
 else if(b.restarts>=2&&a.restarts<2)aWon=false;
 else if(a.restarts!==b.restarts)aWon=a.restarts<b.restarts?(random(100)<40):(random(100)<60);
 else aWon=random(100)<50;
 a.pvp={opponent:b,time:0,won:aWon};
 b.pvp={opponent:a,time:0,won:!aWon};
 a.event='fight';b.event='fight';
 speak(a,`${names[b.i]} 발견! 결투다! ⚔️`);
 speak(b,`${names[a.i]}, 길을 비켜라! ⚡`);
 fx('fight');
}

function startSinking(actor){
 actor.sink={time:0,duration:0.8,originX:actor.x,originY:actor.y};
 actor.event='sink';
 fx('fall');
 speak(actor,'으악! 땅 속으로 꺼진다! 🕳️');
}

function scheduleMonsterRespawn(bridgeId){
 const b=bridges[bridgeId];
 if(!b)return;
 b.windows=b.windows.filter(w=>w.end<=elapsed||w.start>elapsed);
 const monsterBridges=bridges.filter(x=>x.type===2);
 const target=monsterBridges.length>0?monsterBridges[random(monsterBridges.length)%monsterBridges.length]:b;
 const delay=2.5+((random(35)%35)/10);
 const respawnAt=elapsed+delay;
 const duration=7+((random(40)%40)/10);
 target.respawn={at:respawnAt,duration:0.6};
 target.windows.push({start:respawnAt,end:respawnAt+duration});
}

function checkPvPEncounters(){
 for(let i=0;i<actors.length;i++){
  const a=actors[i];
  if(!a.started||a.arrived||a.combat||a.pvp||a.sink||a.cooldown>0||elapsed<a.pvpImmuneUntil)continue;
  for(let j=i+1;j<actors.length;j++){
   const b=actors[j];
   if(!b.started||b.arrived||b.combat||b.pvp||b.sink||b.cooldown>0||elapsed<b.pvpImmuneUntil)continue;
   if(Math.hypot(a.x-b.x,a.y-b.y)<=18){
    startPvP(a,b);
    break;
   }
  }
 }
}

function updateActor(actor,seconds=0){
 let remaining=seconds,guard=0;
 while(remaining>0 && !actor.arrived && guard++<1000){
  if(actor.sink){
   const sink=actor.sink;
   const use=Math.min(remaining,sink.duration-sink.time);
   sink.time+=use;remaining-=use;
   actor.event='sink';
   if(sink.time>=sink.duration){
    actor.sink=null;
    actor.segment=0;
    actor.segmentTime=0;
    actor.entered=-1;
    actor.travelTime=actor.path[0].at;
    actor.x=actor.path[0].x;
    actor.y=actor.path[0].y;
    actor.restarts++;
    actor.cooldown=2.0;
    actor.pvpImmuneUntil=elapsed+4.5;
    actor.event='restart';
    speak(actor,'처음부터 다시 출발! 🏃💨');
   }
   continue;
  }
  if(actor.cooldown>0){const use=Math.min(remaining,actor.cooldown);actor.cooldown-=use;remaining-=use;actor.event='restart';if(!actor.speech||actor.speech.expireAt<=elapsed)speak(actor,'다시 한 번 도전!');continue}
  if(actor.pvp){
   const pvp=actor.pvp,boundary=pvp.time<1.4?1.4:1.8;
   const use=Math.min(remaining,boundary-pvp.time);
   pvp.time+=use;remaining-=use;
   actor.event=pvp.time<1.4?'fight':pvp.won?'victory':'defeat';
   if(pvp.time===1.4){
    if(pvp.won){fx('win');speak(actor,'결투 승리! 계속 전진하자! ✨')}
    else{fx('fall');speak(actor,'크윽, 졌다! 땅 속으로 꺼진다! 🕳️')}
   }
   if(pvp.time>=1.8){
    if(pvp.won){
     actor.pvp=null;actor.event=null;actor.pvpImmuneUntil=elapsed+3.5;
    }else{
     actor.pvp=null;
     startSinking(actor);
    }
   }
   continue;
  }
  if(actor.combat){
   const combat=actor.combat,boundary=combat.time<1.6?1.6:2.4;
   const use=Math.min(remaining,boundary-combat.time);combat.time+=use;remaining-=use;
   actor.event=combat.time<1.6?'fight':combat.won?'victory':'defeat';
   if(combat.time===1.6){
    if(combat.won){fx('win');speak(actor,'승리! 계속 전진하자!');announce(`${names[actor.i]} · 승리! 계속 전진합니다.`)}
    else{fx('fall');speak(actor,'패배! 땅 속으로 꺼진다! 🕳️');announce(`${names[actor.i]} · 패배! 땅 속으로 꺼집니다.`)}
   }
   if(combat.time>=2.4){
    actor.combat=null;
    if(combat.won){
     actor.cleared.add(combat.bridgeId);
     scheduleMonsterRespawn(combat.bridgeId);
    }else{
     actor.lost.add(combat.bridgeId);
     startSinking(actor);
    }
   }
   continue;
  }
  const from=actor.path[actor.segment],to=actor.path[actor.segment+1];
  if(!to){actor.arrived=true;actor.event=null;actor.x=from.x;actor.y=bottom;break}
  if(actor.entered!==actor.segment){actor.entered=actor.segment;notifySegment(actor,to)}
  const duration=to.at-from.at,use=Math.min(remaining,Math.max(0,duration-actor.segmentTime));
  actor.segmentTime+=use;actor.travelTime+=use;remaining-=use;
  const progress=Math.min(1,actor.segmentTime/duration);
  actor.x=from.x+(to.x-from.x)*progress;
  actor.y=from.y+(to.y-from.y)*(to.event==='fall'?progress*progress:progress);
  actor.event=to.event==='encounter'?null:to.event;
  if(actor.segmentTime>=duration-1e-8){
   actor.x=to.x;actor.y=to.y;actor.segment++;actor.segmentTime=0;
   if(to.event==='encounter'&&!actor.cleared.has(to.bridgeId)&&monsterVisible(bridges[to.bridgeId],elapsed))startCombat(actor,to.bridgeId);
   if(actor.segment===actor.path.length-1){actor.arrived=true;actor.event=null}
  }
 }
}

function advanceSimulation(dt) {
  const previous = elapsed;
  elapsed += dt;
  for (const actor of actors) {
    if (elapsed < actor.startAt) continue;
    if (!actor.started) {
      actor.started = true;
      speak(actor, '보물 찾으러 출발! ⚔️');
      announce(`${names[actor.i]} 출발! (${actor.i + 1}/${names.length})`);
    }
    // Launches use real elapsed seconds. Speed changes affect movement only.
    const activeSeconds = Math.max(0, elapsed - actor.startAt) - Math.max(0, previous - actor.startAt);
    updateActor(actor,activeSeconds * speed);
  }
  checkPvPEncounters();
  const next = actors.find(actor => !actor.started);
  $('seed').textContent = next
    ? `다음: ${names[next.i]} · ${Math.ceil(next.startAt - elapsed)}초`
    : `도착 ${actors.filter(actor => actor.arrived).length}/${names.length}`;
  for (const actor of actors) {
    if (actor?.arrived && !played.has('arrival:' + actor.i)) {
      played.add('arrival:' + actor.i);
      speak(actor, '보물 상자 도착! 🏆', 4);
      announce(`${names[actor.i]} 완주! (${actors.filter(a=>a.arrived).length}/${names.length})`);
    }
  }
  if (actors.every(actor => actor.arrived)) {
    if (allArrivedAt === null) {
      allArrivedAt = elapsed;
      handleAllArrived();
    }
  }
}
function handleAllArrived(){
  excludeRoundWinners();
  $('status').textContent='완주 완료';
  $('seed').textContent='모두 도착!';
  $('finishOverlay').hidden=false;
  $('skip').disabled=false;
  $('skip').textContent='결과 보기 →';
  $('skip').classList?.add('highlight');
  announce('모든 원정대가 완주했습니다! 화면 중앙의 "결과 보기" 버튼을 눌러 당첨자를 확인하세요.');
}
let bgmAudio,gameoverAudio;
function getBgmAudio(){if(typeof Audio==='undefined')return null;if(!bgmAudio){try{bgmAudio=new Audio('assets/bgm.m4a');bgmAudio.loop=true}catch{}}return bgmAudio}
function getGameoverAudio(){if(typeof Audio==='undefined')return null;if(!gameoverAudio){try{gameoverAudio=new Audio('assets/gameover.wav');gameoverAudio.loop=false}catch{}}return gameoverAudio}
function updateMusicVolume(){
 const v=(muted?0:(+$('musicVolume')?.value||25))/100;
 const c=Math.max(0,Math.min(1,v));
 if(bgmAudio)bgmAudio.volume=c;
 if(gameoverAudio)gameoverAudio.volume=c;
}
function stopCustomBgm(){
 const b=getBgmAudio(),g=getGameoverAudio();
 if(b){b.pause();b.currentTime=0}
 if(g){g.pause();g.currentTime=0}
}
function playRunningBgm(){
 const b=getBgmAudio(),g=getGameoverAudio();
 if(g){g.pause();g.currentTime=0}
 if(b){b.loop=true;updateMusicVolume();if(!muted){b.currentTime=0;b.play().catch(()=>{})}}
}
function playResultBgm(){
 const b=getBgmAudio(),g=getGameoverAudio();
 if(b){b.pause();b.currentTime=0}
 if(g){g.loop=false;updateMusicVolume();if(!muted){g.currentTime=0;g.play().catch(()=>{})}}
}

function initAudio(){try{
 audio??=new(window.AudioContext||window.webkitAudioContext)();audio.resume();
 if(!musicTimer)musicTimer=setInterval(()=>{
  if(muted)return;
  const waiting=state!=='running'&&state!=='done';
  if(waiting){
   const melody=[261.63,329.63,392,523.25,440,392,329.63,293.66,261.63,392,329.63,523.25,493.88,392,329.63,293.66];
   tone(melody[musicStep++%melody.length],.42,'triangle',.065*+$('musicVolume').value/100);
   if(musicStep%4===0)tone(130.81,.5,'sine',.07*+$('musicVolume').value/100);
  }
 },300)
}catch{}}

function tone(freq,duration,type='square',volume=.06,delay=0){if(!audio||muted||volume<=0)return;const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+delay;o.type=type;o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+duration)}
function fx(type){const v=.12*+$('fxVolume').value/100;if(type==='fight'){tone(130,.09,'sawtooth',v);tone(310,.08,'square',v,.1)}else if(type==='fall'){[260,150,70].forEach((f,i)=>tone(f,.13,'sawtooth',v,i*.08))}else if(type==='return'){tone(400,.13,'triangle',v);tone(220,.2,'triangle',v,.12)}else [523,659,784,1046].forEach((f,i)=>tone(f,.35,'triangle',v,i*.12))}
if($('mute'))$('mute').onclick=()=>{muted=!muted;$('mute').textContent=muted?'♫ 소리 꺼짐':'♫ 소리 켜짐';updateMusicVolume();if(!muted){initAudio();if(state==='running')playRunningBgm();else if(state==='done')playResultBgm();}else{stopCustomBgm();}};
$('musicVolume').oninput=()=>{updateMusicVolume();save()};
$('musicVolume').onchange=()=>{updateMusicVolume();save()};
$('fxVolume').onchange=save;
function announce(text){$('activity').textContent='✦  '+text}
function lock(value){$('settings').querySelectorAll('input,button').forEach(x=>x.disabled=value);$('skip').disabled=!value}
$('settings').onsubmit=e=>{
 e.preventDefault();if(state==='running')return;
 if(selectionMessage()){updateRosterCounts();return}
 // Keep the prepared draw stable so previewed boxes do not move at start.
 names=roster.filter(p=>p.selected).map((p,i)=>p.name.trim()||`용사 ${i+1}`);
 if(state==='done'||!routes.length)prepareGame();
 const participants=roster.filter(p=>p.selected).map((p,i)=>({id:p.id,name:names[i],job:jobs[i]}));
 for(let i=participants.length-1;i>0;i--){
  const j=random(i+1);
  [participants[i],participants[j]]=[participants[j],participants[i]];
 }
 names=participants.map(p=>p.name);
 jobs=participants.map(p=>p.job);
 roundIds=participants.map(p=>p.id);
 resetActors();
 roundSelectionSaved=false;
 save();initAudio();state='running';
 $('results').hidden=true;$('settings').hidden=false;$('finishOverlay').hidden=true;$('ready').hidden=true;lock(true);startRun();
};
function startRun(){playRunningBgm();elapsed=0;allArrivedAt=null;played.clear();last=performance.now();$('finishOverlay').hidden=true;$('status').textContent='원정 진행 중';$('round').textContent=`보물 ${total}개 숨김`;$('skip').textContent='건너뛰기 ⏭';$('skip').classList?.remove('highlight');announce(`보물 상자 ${total}개가 숨겨졌습니다! 발판 생성, 5초 간격 출발!`);advanceSimulation(0)}
$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;$('speed').textContent=speed+'× 속도'};
function finish(){excludeRoundWinners();playResultBgm();state='done';lock(false);renderNames();actors.forEach(a=>{if(winners.includes(a.i))speak(a,'내가 바로 당첨자! 👑',8)});$('finishOverlay').hidden=true;$('skip').disabled=true;$('skip').classList?.remove('highlight');$('status').textContent='원정 완료';$('round').textContent=`${total}명 당첨`;updateTreasurePreview();$('results').hidden=false;$('settings').hidden=true;$('winners').replaceChildren();winners.forEach(i=>{const el=document.createElement('div');el.className='winner';el.style.borderColor=colors[i]+'70';const nameSpan=document.createElement('span');nameSpan.textContent=names[i];nameSpan.style.color=colors[i];el.append(nameSpan);const badge=document.createElement('b');badge.textContent='당첨';el.append(badge);$('winners').append(el)});announce('모험 완료! 왼쪽 사이드바에서 당첨자를 확인하세요.');$('results').scrollIntoView({behavior:'smooth',block:'nearest'})}
function triggerViewResults(){$('finishOverlay').hidden=true;finish()}
$('centerViewResults').onclick=triggerViewResults;
$('skip').onclick=()=>{if(state!=='running')return;if(!actors.every(actor=>actor.arrived)){for(const actor of actors){actor.started=true;actor.arrived=true;actor.travelTime=actor.path.at(-1).at;actor.x=actor.path.at(-1).x;actor.y=bottom;actor.event=null;actor.combat=null;actor.pvp=null;actor.sink=null}handleAllArrived();return}triggerViewResults()};
$('again').onclick=()=>{stopCustomBgm();state='ready';$('results').hidden=true;$('settings').hidden=false;$('finishOverlay').hidden=true;$('ready').hidden=false;$('status').textContent='출발 준비';$('round').textContent='THE MOSSY DUNGEON';$('seed').textContent='5초 간격 출발';$('skip').textContent='결과 보기 →';$('skip').classList?.remove('highlight');refreshRoster();announce('당첨자는 대기자로 이동했습니다. 다음 참가자를 체크해 주세요.');$('settings').scrollIntoView({behavior:'smooth',block:'center'})};
$('copy').onclick=async()=>{const text=[`사다리 원정대 · 총 ${total}명 당첨`,...$('winners').children].map(x=>typeof x==='string'?x:x.textContent).join('\n');try{await navigator.clipboard.writeText(text);$('copy').textContent='복사 완료';setTimeout(()=>$('copy').textContent='결과 복사',1600)}catch{announce('복사 권한이 없어요. 결과를 직접 선택해 복사해주세요.')}};
const FONT = "'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', sans-serif";
function syncCanvasDPR(){
 const dpr=typeof window!=='undefined'&&window.devicePixelRatio?Math.min(2,Math.max(1,window.devicePixelRatio)):1;
 const tw=Math.round(1000*dpr),th=Math.round(660*dpr);
 if(canvas.width!==tw||canvas.height!==th){canvas.width=tw;canvas.height=th}
 ctx.setTransform(dpr,0,0,dpr,0,0);
}
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),w,h)}
function pixelHero(x,y,color,t,event,job=0,facing=1){
 x=Math.round(x);y=Math.round(y);ctx.save();ctx.translate(x-16,y-44);
 if(facing<0){ctx.translate(32,0);ctx.scale(-1,1);}
 const role=JOBS[job]?.id||'warrior';
 const isMoving=t>0&&event!=='fight';
 const walk=isMoving?Math.sin(t*12):0;
 const bob=Math.round(Math.abs(walk)*1.5);
 const armSwing=isMoving?Math.sin(t*12+Math.PI):0;
 const p=2;
 const dot=(col,row,c,w=1,h=1)=>rect(col*p,row*p,w*p,h*p,c);
 const G=color; // player color (used for team accent)

 // A two-pixel grid defines silhouettes; half-grid stitches and highlights
 // keep equipment readable without increasing the actors' footprint.
 const ink='#17202d',sk='#e9a878',skL='#ffd5a0',skS='#ba704e';
 const gd='#d9a64e',gdL='#ffe0a0';
 const steel='#8299ac',steelL='#dce9eb',steelD='#40556d';
 const step=Math.round(walk),sway=Math.round(armSwing);
 const hit=event==='fight'?Math.round(Math.max(0,Math.sin(t*22))*2):0;
 function block(cx,cy,w,h,base,light,shade){
  dot(cx,cy,ink,w,h);dot(cx+.5,cy+.5,base,w-1,h-1);
  if(light)dot(cx+.5,cy+.5,light,w-1,.5);
  if(shade)dot(cx+w-1,cy+1,shade,.5,h-1.5);
 }
 function stitch(cx,cy,count,c){for(let i=0;i<count;i++)dot(cx,cy+i*1.5,c,.5,.5)}
 function face(hair,eyes,stern=false){
  dot(4,3,ink,8,7);dot(3.5,5,ink,9,3);
  dot(4,5,sk,8,4);dot(5,4,skL,6,4);dot(5,8,skS,6,1);
  dot(3.5,6,skS,1,1.5);dot(11.5,6,skS,1,1.5);
  dot(4,3,hair,8,2);dot(4,4,hair,1,2);dot(10.5,4,hair,1.5,1);
  dot(5,5,ink,2,.5);dot(9,5,ink,2,.5);
  dot(5,5.5,'#fff1d4',2,1.5);dot(9,5.5,'#fff1d4',2,1.5);
  dot(6,5.5,eyes,1,1.5);dot(10,5.5,eyes,1,1.5);
  dot(6,5.5,ink,.5,1);dot(10,5.5,ink,.5,1);
  dot(7.5,6.5,skS,1,1);dot(7,8,stern?'#713c35':'#aa5947',2,.5);
 }
 function boot(cx,dy,base){block(cx,20+dy,4,3,base,steelD,ink);dot(cx-.5,22+dy,ink,5,2);dot(cx,22+dy,base,4,1);dot(cx,23+dy,'#111925',4,.5)}
 function gem(cx,cy,c){dot(cx+.5,cy,ink,2,3);dot(cx,cy+.5,ink,3,2);dot(cx+.5,cy+.5,c,2,2);dot(cx+.5,cy+.5,'#f0ffff',.5,1)}
 // Back layers: capes and ribbons move behind the body and equipment.
 if(role==='warrior'){
  dot(2,9,ink,12,12);dot(3,10,'#723a49',10,10);
  dot(3,11,G,2,8);dot(11,12,'#492a3b',2,9);dot(4,20,'#a45b61',2,1);
 }else if(role==='fire'){
  dot(2,9,ink,12,13);dot(3,10,'#651f30',10,11);dot(2,20,'#902d36',2,2);
 }else if(role==='lightning'){
  dot(1,9,ink,14,12);dot(2,10,'#33294f',12,10);
  dot(1,18,'#66549a',3,3);dot(12,18,'#66549a',3,3);
 }else if(role==='fighter'){
  dot(0,4+sway,'#7c3044',5,2);dot(-2,5+sway,'#cf5961',4,1);
  dot(-3,6+sway,'#ef9d87',2,.5);dot(0,7+sway,'#9c3e51',3,1);
 }else{
  dot(2,5,'#402d30',12,11);dot(1,10,'#402d30',14,7);
 }
 ctx.save();ctx.translate(0,-bob);
 if(role==='warrior'){
  boot(4,step,steel);boot(9,-step,steel);
  block(3,10,10,8,steel,steelL,steelD);
  dot(4,11,'#aabec9',3,4);dot(8,11,'#c5d5da',3,3);
  dot(7.5,11,steelD,.5,4);dot(5,14,steelL,5,.5);
  dot(5,15,steelD,6,.5);dot(5,16,steelL,6,.5);
  dot(3,17,'#473442',10,1);block(7,16.5,2,2,gd,gdL);
  block(3,18,4,3,steel,steelL,steelD);block(9,18,4,3,steel,steelL,steelD);
  dot(7,18,G,2,4);dot(7,21,gd,2,.5);
  block(1,10,4,4,steel,steelL,steelD);block(11,10,4,4,steel,steelL,steelD);
  dot(1.5,12,gd,3,.5);dot(11.5,12,gd,3,.5);
  face('#4a3c39','#497d91',true);
  // Open helmet: brows and cheeks stay visible beneath the raised visor.
  dot(3,1,ink,10,4);dot(4,0,ink,8,2);
  dot(4,1,steel,8,3);dot(5,1,steelL,5,.5);dot(7,1,steelL,1,3);
  dot(3,3,steelD,10,1);dot(3,4,steel,1.5,4);dot(11.5,4,steel,1.5,4);
  dot(3,4,steelL,.5,3);dot(12,5,steelD,.5,3);
  dot(7,-3,ink,3,4);dot(8,-4,'#87394b',3,3);dot(8,-3,'#df7b78',2,2);
  // Broad, pointed heraldic shield, offset from the face.
  dot(-3,11,ink,6,8);dot(-2,19,ink,4,2);dot(-1,21,ink,2,1);
  dot(-2.5,11.5,steelL,5,7);dot(-1.5,18,steel,3,2);dot(-.5,20,steel,1,1);
  dot(-1.5,12.5,'#35495c',3,6);dot(-1,13,G,2,4);
  dot(-.5,13,gdL,1,4);dot(-1.5,14,gd,3,1);dot(-.5,18,gd,1,1);
  // Tapered sword, leather grip and separate gauntlet.
  dot(16+hit,3,ink,1,2);dot(15+hit,5,ink,3,10);
  dot(15.5+hit,5,steelL,1.5,9);dot(16.5+hit,6,steel,.5,8);
  dot(14+hit,14,ink,5,2);dot(14.5+hit,14,gd,4,1);
  block(15+hit,15,3,3,steel,steelL,steelD);dot(16+hit,18,gd,1,1);
 }else if(role==='fire'||role==='lightning'){
  const fire=role==='fire',robe=fire?'#a84231':'#493c7f',lit=fire?'#d36b40':'#7160ac';
  const dark=fire?'#642737':'#292844',trim=fire?gd:'#82cbd4';
  boot(4,step,dark);boot(9,-step,dark);
  block(4,9,8,9,robe,lit,dark);
  dot(3,16,ink,10,6);dot(2,21,ink,12,2);
  dot(4,16,robe,8,6);dot(3,20,robe,10,2);
  dot(5,17,lit,1,4);dot(7,17,dark,1,5);dot(10,17,dark,1,5);
  dot(3,21,trim,10,.5);dot(5,22,dark,2,.5);dot(9,22,dark,2,.5);
  dot(6,10,trim,1,5);dot(9,10,trim,1,5);dot(7,14,trim,2,1);
  dot(3,16,dark,10,1);gem(7,15,fire?'#ffb75e':'#8ee3ed');
  block(1,11,4,6,robe,lit,dark);block(11,11,4,6,robe,lit,dark);
  dot(1.5,15,trim,3,1);dot(11.5,15,trim,3,1);dot(2,16,sk,2,1);dot(12,16,sk,2,1);
  stitch(4,18,2,trim);stitch(11,18,2,trim);
  face(fire?'#763329':'#dbd6e5',fire?'#a45425':'#467c9b');
  if(fire){
   // Bent ember hat, stitched brim and a warm brass clasp.
   dot(9,-6,ink,3,2);dot(7,-5,ink,4,3);dot(6,-3,ink,5,3);dot(5,0,ink,7,3);
   dot(9,-5,'#e18a4c',2,1);dot(8,-4,'#bd5137',2,3);dot(7,-2,'#c95c37',3,3);
   dot(6,0,'#a84231',5,2);dot(6,1,'#e18a4c',1,1);
   dot(3,2,ink,11,2);dot(4,2,'#ca653c',9,1);dot(5,1,'#532739',7,1);
   dot(8,1,gdL,1,1);dot(3,3,'#84352e',11,.5);
   // Satchel spellbook with page edges and brass corners.
   block(-2,16,4,5,'#583445',gd,ink);dot(-1,17,'#e2cba2',2,3);
   dot(-.5,17.5,'#a28b72',1,.5);dot(-1,20,gd,2,.5);
   // Charred staff and three-pronged brazier.
   block(15,6,2,17,'#724336','#ae7950');dot(14,6,gd,4,1);
   dot(13,3,ink,1,3);dot(17,3,ink,1,3);dot(14,5,gd,3,1);
   const flick=Math.floor(t*8)%2;
   dot(14,-1+flick,'#a52f31',3,6);dot(15,-3+flick,'#e96d35',1,6);
   dot(13,1,'#e96d35',4,3);dot(14,1,'#ffc264',2,3);dot(15,2,'#fff1be',1,2);
   dot(12,-2+flick,'#e58e49',.5,1);dot(18,0-flick,'#ffd995',.5,.5);
   dot(7,11,'#ffcb76',1,2);dot(8,12,'#f09049',1,1);
   dot(11,14,G,1,1);
  }else{
   // A storm hood, high collar and silver circlet replace the shared wizard hat.
   dot(5,-2,ink,6,2);dot(3,0,ink,10,4);
   dot(5,-1,'#65558f',6,2);dot(4,1,'#493c7f',8,2);
   dot(4,0,'#9585bb',2,1);dot(3,3,'#493c7f',1,5);dot(12,3,'#292844',1,5);
   dot(4,2,'#acc7d5',8,.5);gem(7,1,'#7ce7f1');
   dot(2,8,ink,3,3);dot(11,8,ink,3,3);dot(3,8,'#91adca',1,2);dot(12,8,'#91adca',1,2);
   dot(7,11,'#bceff0',2,.5);dot(7,11.5,'#bceff0',1,1);dot(7,12.5,'#bceff0',2,.5);dot(8,13,'#bceff0',.5,1);
   // Forked conductor and faceted, floating crystal.
   block(15,7,2,16,'#535779','#9cb8cc');dot(15,10,trim,2,.5);dot(15,18,trim,2,.5);
   dot(13,4,steelD,1,3);dot(18,4,steelD,1,3);dot(14,6,steelL,4,1);
   dot(15,-3,ink,2,2);dot(14,-1,ink,4,4);dot(15,3,ink,2,2);
   dot(15,-2,'#bceff0',1,5);dot(16,-1,'#68bbd7',1,4);dot(14.5,0,'#e4ffff',.5,2);
   const spark=Math.floor(t*8)%3;dot(12,-1+spark,'#a2eafa',1,.5);dot(19,2-spark,'#a2eafa',1,.5);
   block(-2,16,4,4,'#353358','#93bed2');dot(-1,17,'#83dbe6',2,.5);dot(-.5,18,'#83dbe6',1,.5);
   dot(11,14,G,1,1);
  }
 }else if(role==='fighter'){
  // Wide stance, separated trouser legs and wrapped ankles.
  block(3,17+step,5,6,'#d8d9c9','#f6edcf','#929da3');
  block(9,17-step,5,6,'#d8d9c9','#f6edcf','#929da3');
  dot(4,19+step,'#a7b5b5',1,2);dot(11,19-step,'#a7b5b5',1,2);
  dot(2,23+step,ink,6,1);dot(9,23-step,ink,6,1);
  dot(3,22+step,sk,4,1);dot(10,22-step,sk,4,1);
  block(3,9,10,8,'#e5e6d5','#fff3d9','#96aaa9');
  dot(6,9,sk,4,3);dot(7,11,skS,2,2);
  dot(5,10,'#a0b4b4',1,2);dot(6,12,'#a0b4b4',1,2);dot(7,14,'#a0b4b4',1,1);
  dot(10,10,'#fff9e9',1,2);dot(9,12,'#fff9e9',1,2);dot(8,14,'#fff9e9',1,1);
  dot(3,16,ink,10,2);dot(4,16,'#424451',8,.5);dot(7,17,'#5a4d50',2,2);
  dot(6,18,ink,1,3);dot(9,18,ink,1,2);dot(6,20,gd,1,.5);
  block(0,10,4,5,sk,skL,skS);block(12,10,4,5,sk,skL,skS);
  // Raised guard and alternating punch; wraps follow the hands.
  for(const [fx,fy] of [[-1,12+sway],[13+hit,11-sway]]){
   block(fx,fy,4,5,'#d4e0d9','#f4f3dd','#92a6a7');
   dot(fx+.5,fy+1.5,'#92a6a7',3,.5);dot(fx+.5,fy+3,'#92a6a7',3,.5);
   dot(fx+1,fy+.5,skL,2,1);dot(fx+2,fy+1,skS,.5,.5);
  }
  face('#302d36','#694934',true);
  dot(4,1,ink,7,3);dot(5,0,ink,2,2);dot(9,.5,ink,2,2);dot(5,1,'#594348',2,.5);
  dot(3.5,4,'#a94350',9,1);dot(4,4,'#e3857a',7,.5);dot(7,4,gdL,1,1);
  dot(10,13,G,1.5,1.5);dot(10.5,13.5,ink,.5,.5);
 }else{
  boot(2,step,'#694738');boot(10,-step,'#694738');
  block(3,16,10,5,'#684536','#a97d4c','#392d2d');
  dot(4,18,'#b69a71',2,3);dot(10,18,'#9b7f59',2,3);
  dot(6,18,'#493133',4,4);dot(7,19,'#9a5c42',2,2);
  block(2,10,12,7,sk,skL,skS);dot(7.5,12,skS,.5,3);
  dot(4,13,skS,2,.5);dot(10,13,skS,2,.5);
  dot(5,10,'#523831',1,2);dot(6,12,'#523831',1,2);dot(7,14,'#523831',1,2);
  dot(6,12,gd,.5,.5);dot(3,16,'#332c30',10,2);block(7,16,3,2,steel,steelL);
  // Jagged fur mantle with individually shaded tufts.
  for(const fx of [0,2,4,10,12]){
   dot(fx,9,ink,3,4);dot(fx,9,'#8c7358',3,2);dot(fx+.5,9,'#c1a581',1,2);
   dot(fx+1,11,'#6b5141',1,2);
  }
  face('#603d32','#55786a',true);
  dot(4,7,'#754a37',1,3);dot(10.5,7,'#754a37',1,3);
  dot(5,9,'#754a37',6,2);dot(6,10,'#9c6646',4,2);dot(7,11,'#d1a276',1,1);
  dot(10,6,'#a14c42',.5,2);
  dot(3,1,ink,10,3);dot(4,1,steelD,8,2);dot(4,1,steel,7,.5);dot(7,1,steelL,1,3);
  // Bone horns taper upward, clear of the axe silhouette.
  dot(1,0,ink,3,4);dot(0,-2,ink,2,3);dot(1,-1,'#e2d3af',1,3);dot(2,2,'#b8a581',2,1);
  dot(12,0,ink,3,4);dot(14,-2,ink,2,3);dot(14,-1,'#e2d3af',1,3);dot(12,2,'#b8a581',2,1);
  block(-1,13,4,5,'#694536','#a88054');dot(0,14,steel,2,1);dot(0,17,sk,3,2);
  dot(2,14,G,1,2);
  // Side-mounted crescent axe: blade no longer covers the face.
  block(16+hit,2,2,21,'#735044','#b68c62');
  dot(15+hit,0,ink,5,2);dot(18+hit,1,ink,3,7);dot(19+hit,2,ink,3,5);
  dot(18+hit,2,steel,2,5);dot(20+hit,3,steelL,1,3);dot(19+hit,6,steelL,1,1);
  dot(15+hit,1,steelD,3,2);dot(16+hit,1,gd,1,1);
  dot(16+hit,8,'#d0b790',2,.5);dot(16+hit,10,'#d0b790',2,.5);
  block(13+hit,14,5,4,'#694536','#a88054');dot(14+hit,14,steel,3,1);dot(15+hit,17,sk,2,1);
 }
 ctx.restore();

 // ─────────────────────────────────────────────────────────
 // ─────────────────────────────────────────────────────────
 // FIGHT EFFECTS
 // ─────────────────────────────────────────────────────────
 if(event==='fight'){
  const phase=(Math.sin(t*22)+1)/2,reach=20+Math.round(phase*5);
  if(role==='warrior'||role==='barbarian'){
   const heavy=role==='barbarian',trail=heavy?'#cba777':'#b5d8e8';
   // Thin impact arcs suggest the weapon swing without drawing a second weapon.
   for(let i=0;i<5;i++){
    const arcY=3+i*3,arcX=reach+2-Math.abs(2-i);
    dot(arcX,arcY,trail,1,i===2?3:2);
    dot(arcX-1,arcY,'#e9efdb',.5,1);
   }
   dot(reach+5,10,gdL,2,.5);dot(reach+6,9,gdL,.5,3);
   if(heavy){dot(reach+3,20,'#a68b73',2,1);dot(reach+6,18,steel,1,1)}
  }else if(role==='fire'){
   dot(reach,8,'#883b3a',5,5);dot(reach-2,9,'#c65436',6,3);
   dot(reach+1,8,'#eb873d',4,5);dot(reach+2,9,'#ffd17c',3,3);
   dot(reach+3,10,'#fff3be',1,1);dot(reach-4,10,'#e9934c',1,.5);
   dot(reach+6,7,'#ffb25b',1,1);dot(reach+7,13,'#ffd17c',.5,1);
  }else if(role==='lightning'){
   const bolt=[[17,8],[19,7],[21,8],[20,10],[22,10],[24,9],[23,12],[25,11]];
   for(const [bx,by] of bolt){dot(bx+phase*2,by,'#4384ab',2,1.5);dot(bx+phase*2,by,'#d3fbf5',1.5,.5)}
   dot(27,8,'#95e6e9',1,.5);dot(26,13,'#95e6e9',.5,1);
  }else{
   // Short speed lines reinforce the wrapped fist's actual extension.
   dot(18+hit,12,'#e8ddbb',3,.5);dot(19+hit,14,'#c9b37a',4,.5);
   dot(18+hit,16,'#e8ddbb',2,.5);dot(24+hit,13,gdL,.5,3);
   dot(23+hit,14,gdL,3,.5);dot(26+hit,12,'#cf9e65',.5,.5);
  }
 }

 ctx.restore();
}




function drawSlimeBody(x,y,t,dead=false){
 const b=dead?0:Math.round(Math.sin(t*5)*2);
 const shake=dead?Math.sin(t*35)*1.5:0;
 const sx=Math.round(x+shake),sy=Math.round(y+b);
 rect(sx-14,sy-6,28,14,dead?'#86efac':'#4ade80');
 rect(sx-16,sy-2,32,10,dead?'#4ade80':'#22c55e');
 rect(sx-10,sy-10,20,6,dead?'#bbf7d0':'#86efac');
 rect(sx-8,sy-8,6,2,'#ffffff');rect(sx-6,sy-6,2,2,'#ffffff');
 if(dead){
  rect(sx-8,sy-3,2,2,'#14532d');rect(sx-4,sy-3,2,2,'#14532d');
  rect(sx-6,sy-1,2,2,'#14532d');
  rect(sx-8,sy+1,2,2,'#14532d');rect(sx-4,sy+1,2,2,'#14532d');
  rect(sx+3,sy-3,2,2,'#14532d');rect(sx+7,sy-3,2,2,'#14532d');
  rect(sx+5,sy-1,2,2,'#14532d');
  rect(sx+3,sy+1,2,2,'#14532d');rect(sx+7,sy+1,2,2,'#14532d');
  rect(sx-3,sy+3,6,2,'#14532d');rect(sx-2,sy+5,4,1,'#14532d');
  rect(sx+10,sy-8,2,3,'#38bdf8');rect(sx+9,sy-6,4,2,'#38bdf8');
 }else{
  rect(sx-7,sy-2,3,4,'#14532d');rect(sx-6,sy-3,2,2,'#ffffff');
  rect(sx+4,sy-2,3,4,'#14532d');rect(sx+5,sy-3,2,2,'#ffffff');
  rect(sx-11,sy+1,3,2,'#86efac');rect(sx+8,sy+1,3,2,'#86efac');
 }
 rect(sx-12,sy+7,24,2,'#15803d');
}

function slime(x,y,t,dead=false,sinkProgress=0,popupProgress=0){
 x=Math.round(x);y=Math.round(y);
 if(sinkProgress>0){
  const p=Math.min(1,sinkProgress);
  const holeW=Math.round(Math.sin(p*Math.PI*0.9)*34);
  const sinkY=p*26;
  rect(x-holeW/2,y+6,holeW,5,'#0c161a');
  rect(x-holeW/2+2,y+7,Math.max(0,holeW-4),3,'#1c1917');
  for(let i=0;i<6;i++){
   const ox=((i*11+Math.round(p*30))%26)-13;
   const oy=((i*7+Math.round(p*20))%6)-3;
   rect(x+ox,y+6+oy,2,2,i%2===0?'#4ade80':'#15803d');
  }
  ctx.save();ctx.beginPath();ctx.rect(x-25,y-30,50,37);ctx.clip();
  drawSlimeBody(x,y+sinkY,t,true);
  ctx.restore();
  rect(x-holeW/2,y+7,holeW,2,'#292524');
  return;
 }
 if(popupProgress>0&&popupProgress<1){
  const holeW=Math.round(Math.max(0,(1-popupProgress)*30));
  const leapY=Math.sin(popupProgress*Math.PI)*16;
  if(holeW>2)rect(x-holeW/2,y+6,holeW,5,'#0c161a');
  for(let i=0;i<6;i++){
   const ox=((i*9+Math.round(popupProgress*35))%24)-12;
   const oy=-Math.round(Math.sin(popupProgress*Math.PI)*18)-(i%3)*3;
   rect(x+ox,y+4+oy,2,2,i%2===0?'#86efac':'#22c55e');
  }
  drawSlimeBody(x,y-leapY,t,false);
  return;
 }
 drawSlimeBody(x,y,t,dead);
}

function chest(x,y,open){
 x=Math.round(x);y=Math.round(y);
 rect(x-18,y,36,22,'#513c2c');rect(x-16,y+2,32,18,'#78350f');
 rect(x-18,y,4,22,'#d97706');rect(x+14,y,4,22,'#d97706');rect(x-18,y+18,36,4,'#d97706');
 rect(x-18,y-4,36,10,open?'#f59e0b':'#92400e');rect(x-17,y-3,34,8,open?'#fbbf24':'#b45309');
 rect(x-18,y-4,4,10,'#d97706');rect(x+14,y-4,4,10,'#d97706');
 rect(x-4,y+4,8,8,'#fde047');rect(x-2,y+6,4,4,'#1c1917');
 if(open){
  rect(x-14,y-14,28,10,'#fef08a');rect(x-12,y-12,24,6,'#f59e0b');
  for(let j=0;j<5;j++){
   const py=Math.sin(performance.now()/250+j)*8;
   rect(x-20+j*10,y-22-py,3,3,'#ffffff');rect(x-19+j*10,y-23-py,1,5,'#fef08a');rect(x-21+j*10,y-21-py,5,1,'#fef08a');
  }
 }
}

function drawSpeechBubble(ctx,text,targetX,targetY,alpha=1){
 if(!text||alpha<=0)return;
 ctx.save();
 ctx.globalAlpha=Math.max(0,Math.min(1,alpha));
 ctx.font='700 12px '+FONT;
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 const metrics=ctx.measureText(text);
 const padX=11,h=26;
 const w=metrics.width+padX*2;
 const x=Math.max(w/2+10,Math.min(990-w/2,targetX));
 const y=targetY-h-10;
 const tailX=Math.max(x-w/2+12,Math.min(x+w/2-12,targetX));
 ctx.fillStyle='#ffffff';
 ctx.strokeStyle='#1a242f';
 ctx.lineWidth=1.5;
 if(ctx.roundRect){
  ctx.beginPath();ctx.roundRect(x-w/2,y,w,h,6);ctx.fill();ctx.stroke();
 }else{
  rect(x-w/2-1,y-1,w+2,h+2,'#1a242f');rect(x-w/2,y,w,h,'#ffffff');
 }
 ctx.beginPath();ctx.moveTo(tailX-6,y+h);ctx.lineTo(tailX,y+h+7);ctx.lineTo(tailX+6,y+h);ctx.closePath();
 ctx.fillStyle='#ffffff';ctx.fill();
 ctx.beginPath();ctx.moveTo(tailX-6,y+h);ctx.lineTo(tailX,y+h+7);ctx.lineTo(tailX+6,y+h);
 ctx.strokeStyle='#1a242f';ctx.lineWidth=1.5;ctx.stroke();
 rect(tailX-5,y+h-1,10,2,'#ffffff');
 ctx.fillStyle='#0f172a';
 ctx.fillText(text,x,y+h/2+0.5);
 ctx.restore();
}

function drawSinkingActor(a, t) {
 const sink = a.sink;
 const time = sink.time;
 const p = Math.min(1, time / sink.duration);
 const holeW = Math.round(Math.sin(p * Math.PI * 0.9) * 32);
 const sinkY = p * 44;
 const wobble = Math.sin(time * 25) * 2;

 rect(sink.originX - holeW / 2, sink.originY - 3, holeW, 6, '#0c161a');
 rect(sink.originX - holeW / 2 + 2, sink.originY - 2, Math.max(0, holeW - 4), 4, '#1c1917');
 for (let i = 0; i < 6; i++) {
  const ox = ((i * 11 + Math.round(time * 30)) % 24) - 12;
  const oy = ((i * 7 + Math.round(time * 20)) % 8) - 6;
  rect(sink.originX + ox, sink.originY + oy, 2, 2, i % 2 === 0 ? '#78350f' : '#b45309');
 }

 ctx.save();
 ctx.beginPath();
 ctx.rect(sink.originX - 30, sink.originY - 50, 60, 50);
 ctx.clip();
 pixelHero(sink.originX + wobble, sink.originY + sinkY, colors[a.i], t, 'defeat', a.job, 1);
 ctx.restore();

 rect(sink.originX - holeW / 2, sink.originY - 1, holeW, 2, '#292524');
 if (a.speech && elapsed < a.speech.expireAt) {
  drawSpeechBubble(ctx, a.speech.text, sink.originX, sink.originY - 55, 1);
 }

 const curX = sink.originX;
 const curY = sink.originY - 55;
 let tag = names[a.i] || `용사 ${a.i + 1}`;
 if (names.length > 8 && tag.length > 5) tag = tag.slice(0, 5) + '…';
 ctx.font = '700 13px ' + FONT;
 ctx.textAlign = 'center';
 const tagWidth = ctx.measureText(tag).width + 10;
 rect(curX - tagWidth / 2, curY, tagWidth, 18, '#10191fe8');
 ctx.fillStyle = colors[a.i];
 ctx.fillText(tag, curX, curY + 13);

 const badge = '땅 속으로!';
 ctx.font = '700 11px ' + FONT;
 const badgeWidth = ctx.measureText(badge).width + 10;
 const badgeY = curY - 20;
 rect(curX - badgeWidth / 2, badgeY, badgeWidth, 16, '#10191fe8');
 ctx.fillStyle = '#f87171';
 ctx.fillText(badge, curX, badgeY + 12);
}

function draw(t){
 syncCanvasDPR();
 ctx.clearRect(0,0,1000,660);rect(0,0,1000,660,'#122027');for(let r=0;r<14;r++)for(let c=0;c<17;c++){let x=c*64+(r%2? -32:0),y=r*49;rect(x+2,y+2,60,45,(r+c)%3===0?'#1a2a30':'#17272e');rect(x+5,y+42,54,3,'#142229')}rect(0,0,45,660,'#15272a');rect(955,0,45,660,'#15272a');for(let j=0;j<11;j++){rect(0,j*64,54,12,'#253b39');rect(946,j*64+25,54,12,'#253b39');rect(0,j*64+12,randomVisual(j)*3+12,15,'#34493a');rect(965,j*64,35,10,'#334638')}for(const x of [66,934]){rect(x-4,255,8,26,'#654a35');rect(x-8,240,16,19,'#d8994c');rect(x-4,235+Math.sin(t*9)*3,8,19,'#f3d27d');const g=ctx.createRadialGradient(x,250,5,x,250,85);g.addColorStop(0,'#e3a94820');g.addColorStop(1,'#e3a94800');ctx.fillStyle=g;ctx.fillRect(x-85,165,170,170)}
for(let i=0;i<names.length&&names.length<=MAX_PLAYERS;i++){const x=laneX(i);rect(x-7,top,4,bottom-top,'#49594d');rect(x+6,top,4,bottom-top,'#49594d');for(let y=top;y<bottom;y+=16)rect(x-7,y,17,3,'#6a7560');const isWinner=state==='done'&&winners.includes(i);let label=names[i]||`용사 ${i+1}`;if(names.length>8&&label.length>5)label=label.slice(0,5)+'…';if(isWinner){const pulse=Math.sin(t*8)*.5+.5;ctx.save();ctx.shadowColor='#ffe869';ctx.shadowBlur=8+pulse*10;ctx.font='bold 18px '+FONT;ctx.textAlign='center';ctx.fillStyle=pulse>.35?'#fffac7':colors[i];ctx.fillText('✦ '+label+' ✦',x,76);ctx.restore()}else{ctx.font='700 17px '+FONT;ctx.textAlign='center';ctx.fillStyle=colors[i];ctx.fillText(label,x,76)}ctx.font='600 11px '+FONT;ctx.fillStyle=JOBS[jobs[i]].color;ctx.fillText(JOBS[jobs[i]].name,x,92);
const winning=(state==='done'||previewTreasures)&&prizeLanes.includes(i);
if(winning){rect(x-24,562,48,34,'#edcb6433');ctx.fillStyle='#f6d787';ctx.font='bold 16px '+FONT;ctx.fillText('당첨',x,619)}
chest(x,570,winning);ctx.font='600 11px '+FONT;ctx.fillStyle='#c1c9bd';ctx.fillText(`${i+1}번`,x,601);}

if(state!=='ready')for(const b of bridges){ctx.globalAlpha=Math.min(1,elapsed/.7);let x=laneX(b.lane),x2=laneX(b.lane+1),y=rowY(b.row);rect(x,y,x2-x,10,'#544b3e');for(let p=x+3;p<x2;p+=13){rect(p,y,Math.min(10,x2-p),10,b.type===0?'#a47a54':b.type===1?'#79668d':'#727459')}if(b.type===0){rect((x+x2)/2,y,3,10,'#272b29')}else if(b.type===1){rect((x+x2)/2-4,y,8,10,'#142229')}ctx.globalAlpha=1;}
if(state==='running')for(const b of bridges){
  if(b.type!==2)continue;
  const bridgeIdx=bridges.indexOf(b);
  const fightingActor=actors.find(a=>a.combat?.bridgeId===bridgeIdx);
  const x=(laneX(b.lane)+laneX(b.lane+1))/2;
  const y=rowY(b.row)-8;
  if(fightingActor){
    const combat=fightingActor.combat;
    if(combat.time>=1.6&&combat.won){
      const sinkP=Math.min(1,(combat.time-1.6)/0.8);
      slime(x,y,t,true,sinkP,0);
    }else{
      slime(x,y,t,false,0,0);
    }
  }else if(b.respawn&&elapsed>=b.respawn.at&&elapsed<b.respawn.at+b.respawn.duration){
    const popupP=(elapsed-b.respawn.at)/b.respawn.duration;
    slime(x,y,t,false,0,popupP);
  }else if(monsterVisible(b,elapsed)){
    slime(x,y,t,false,0,0);
  }
}
for (const a of actors) {
  if (a.sink) {
    drawSinkingActor(a, t);
    continue;
  }
  const event = a.event;
  const x = a.x;
  if (event === 'alternate' || event === 'retreat') {
    rect(a.x-16, a.y-44, 32, 44, '#caf58a25');
  }
  ctx.globalAlpha = state === 'running' && !a.started ? .45 : 1;
  rect(x-12, a.y, 24, 4, '#0c161a80');
  const enemy=a.combat?bridges[a.combat.bridgeId]:null;
  const targetX=a.pvp?a.pvp.opponent.x:enemy?(laneX(enemy.lane)+laneX(enemy.lane+1))/2:(a.path[a.segment+1]?.x??a.x);
  const facing=a.pvp?(a.pvp.opponent.x!==a.x?(a.pvp.opponent.x<a.x?-1:1):(a.i<a.pvp.opponent.i?1:-1)):(targetX<a.x?-1:1);
  pixelHero(x, a.y, colors[a.i], a.started && !a.arrived ? t : 0, event,a.job,facing);
  ctx.globalAlpha = 1;
  if (a.started) {
    const isWinner = state === 'done' && winners.includes(a.i);
    let tag = names[a.i] || `용사 ${a.i+1}`;
    if (names.length>8 && tag.length>5) tag = tag.slice(0,5)+'…';
    if (isWinner) tag = '✦ ' + tag + ' ✦';
    ctx.font = isWinner ? ('bold 14px '+FONT) : ('700 13px '+FONT); ctx.textAlign = 'center';
    const tagWidth = ctx.measureText(tag).width + (isWinner ? 14 : 10);
    const tagY = a.y - 65;
    if (isWinner) {
      ctx.save();
      const pulse = Math.sin(t * 9) * .5 + .5;
      ctx.shadowColor = '#ffd700';
      ctx.shadowBlur = 10 + pulse * 12;
      rect(x-tagWidth/2-2, tagY-2, tagWidth+4, 23, `rgba(255,215,0,${0.35+pulse*.5})`);
      rect(x-tagWidth/2, tagY, tagWidth, 19, '#1a180a');
      ctx.fillStyle = pulse > .35 ? '#fff9b0' : colors[a.i];
      ctx.fillText(tag, x, tagY+14);
      for(let sp=0; sp<3; sp++) {
        const sx = x - tagWidth/2 + ((sp * 0.38 + t * 0.9) % 1) * tagWidth;
        const sy = tagY - 3 - Math.sin(t * 8 + sp * 2) * 5;
        rect(sx, sy, 3, 3, sp % 2 === 0 ? '#ffffff' : '#ffd700');
      }
      ctx.restore();
    } else {
      rect(x-tagWidth/2, tagY, tagWidth, 19, '#10191fe8');
      ctx.fillStyle = colors[a.i];
      ctx.fillText(tag, x, tagY+14);
    }
  }
  let badge = '';
  if (state === 'running' && !a.started) badge = `${Math.ceil(a.startAt-elapsed)}초 후`;
  else if (event === 'fight') badge = a.pvp ? '결투 중 ⚔️' : '전투 중';
  else if (event === 'victory') badge = '승리!';
  else if (event === 'restart') badge = `재출발 ${a.restarts}회`;
  else if (event === 'defeat') badge = '패배';
  else if (event === 'retreat') badge = '되돌아가기';
  else if (event === 'alternate') badge = '우회';
  else if (a.arrived) badge = '도착';
  if (badge) {
    ctx.font = '700 12px '+FONT; ctx.textAlign = 'center';
    const width = ctx.measureText(badge).width + 10;
    const badgeY = !a.started && state === 'running' ? a.y + 10 : a.started ? a.y - 89 : a.y - 65;
    rect(x-width/2, badgeY, width, 18, '#10191fe8');
    ctx.fillStyle = event === 'defeat' ? '#f39b94' : event === 'victory' ? '#caf58a' : '#d1dcd8';
    ctx.fillText(badge, x, badgeY+13);
  }
  if (a.speech && elapsed < a.speech.expireAt) {
    const timeLeft = a.speech.expireAt - elapsed;
    const bubbleAlpha = Math.min(1, timeLeft / 0.35);
    const bubbleTargetY = badge && a.started ? (a.y - 89) : (a.started ? (a.y - 65) : (a.y - 48));
    drawSpeechBubble(ctx, a.speech.text, x, bubbleTargetY, bubbleAlpha);
  }
}
for(let j=0;j<16;j++){let x=(j*173+Math.sin(t*.5+j)*15)%1000,y=(j*79+t*7)%660;rect(x,y,2,2,'#b4d78350')}rect(0,626,1000,34,'#1f302d');for(let j=0;j<25;j++){rect(j*43,622,37,8,'#354636');rect(j*43+8,618,12,7,'#43563c')}}
function randomVisual(i){return (i*13+7)%9}
function frame(time) {
  const dt = last ? Math.max(0, (time-last)/1000) : 0;
  last = time;
  if (state === 'running') advanceSimulation(dt);
  if (!$('gameScreen').hidden) draw(time/1000);
  requestAnimationFrame(frame);
}
refreshRoster();requestAnimationFrame(frame);
