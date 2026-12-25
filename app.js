(() => {
"use strict";

const CONFIG = { lat: 28.923, lon: 30.985, fajrAngle: 19.5, ishaAngle: 17.5, asrFactor: 1 };
const PRAYERS = [
  {key:"fajr", name:"الفجر"}, {key:"dhuhr", name:"الظهر"},
  {key:"asr", name:"العصر"}, {key:"maghrib", name:"المغرب"},
  {key:"isha", name:"العشاء"}
];
const STORE_KEY = "hadeeqatSalati_v1";
const $ = id => document.getElementById(id);
const localDateKey = (date = new Date()) => {
  const y=date.getFullYear(), m=String(date.getMonth()+1).padStart(2,"0"), d=String(date.getDate()).padStart(2,"0");
  return `${y}-${m}-${d}`;
};
const today = () => localDateKey();
const dateLabel = key => new Date(`${key}T12:00:00`).toLocaleDateString("ar-EG",{day:"numeric",month:"long",year:"numeric"});
const defaultState = () => ({mode:"prayer", gardenStart:today(), prayers:{}, archives:[], dhikr:0});
let state;
try { state = {...defaultState(), ...JSON.parse(localStorage.getItem(STORE_KEY) || "{}")}; }
catch { state = defaultState(); }
function save(){ localStorage.setItem(STORE_KEY, JSON.stringify(state)); }

function dayOfYear(date){const start=new Date(date.getFullYear(),0,0);return Math.floor((date-start)/86400000);}
function normalize(deg){return ((deg%360)+360)%360;}
function sin(d){return Math.sin(d*Math.PI/180);}
function cos(d){return Math.cos(d*Math.PI/180);}
function tan(d){return Math.tan(d*Math.PI/180);}
function acos(d){return Math.acos(Math.max(-1,Math.min(1,d)))*180/Math.PI;}
function solarData(date){
  const n=dayOfYear(date), gamma=2*Math.PI/365*(n-1);
  const eq=229.18*(0.000075+0.001868*Math.cos(gamma)-0.032077*Math.sin(gamma)-0.014615*Math.cos(2*gamma)-0.040849*Math.sin(2*gamma));
  const dec=0.006918-0.399912*Math.cos(gamma)+0.070257*Math.sin(gamma)-0.006758*Math.cos(2*gamma)+0.000907*Math.sin(2*gamma)-0.002697*Math.cos(3*gamma)+0.00148*Math.sin(3*gamma);
  return {eq, dec:dec*180/Math.PI};
}
function hourAngle(angle, dec, lat){
  const c=(sin(angle)-sin(lat)*sin(dec))/(cos(lat)*cos(dec));
  if(c < -1 || c > 1) return null;
  return acos(c);
}
function minutesToClock(minutes){
  if(minutes == null || !Number.isFinite(minutes)) return "--:--";
  const rounded=Math.round(minutes), h=Math.floor(((rounded%1440)+1440)%1440/60), m=((rounded%60)+60)%60;
  return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}`;
}
function getPrayerTimes(date=new Date()){
  const {eq,dec}=solarData(date), lat=CONFIG.lat, lon=CONFIG.lon;
  const timezoneOffset=-date.getTimezoneOffset()/60;
  const noon=720-4*lon-eq+timezoneOffset*60;
  const sunriseAngle=hourAngle(-0.833,dec,lat);
  const fajrAngle=hourAngle(-CONFIG.fajrAngle,dec,lat);
  const ishaAngle=hourAngle(-CONFIG.ishaAngle,dec,lat);
  const asrAltitude=Math.atan(1/(CONFIG.asrFactor+tan(Math.abs(lat-dec))))*180/Math.PI;
  const asrAngle=hourAngle(asrAltitude,dec,lat);
  return {
    fajr: noon-4*fajrAngle, sunrise:noon-4*sunriseAngle,
    dhuhr:noon+2, asr:noon+4*asrAngle,
    maghrib:noon+4*sunriseAngle, isha:noon+4*ishaAngle
  };
}
function prayerDateTime(key, date=new Date()){
  const times=getPrayerTimes(date), mins=times[key];
  if(mins==null) return null;
  const d=new Date(date.getFullYear(),date.getMonth(),date.getDate());
  d.setMinutes(Math.round(mins)); return d;
}
function isDone(key,date=today()){return Boolean(state.prayers[date]?.[key]);}
function getCurrentWindow(now=new Date()){
  const times=getPrayerTimes(now), minute=now.getHours()*60+now.getMinutes()+now.getSeconds()/60;
  const starts=PRAYERS.map(p=>({ ...p, start:times[p.key] }));
  const sunrise=times.sunrise;
  for(let i=0;i<starts.length;i++){
    const p=starts[i], end=(p.key==="fajr"?sunrise:(i===4?times.fajr+1440:starts[i+1].start));
    if(minute>=p.start && minute<end) return {...p,end};
  }
  return null;
}
function getNextPrayer(now=new Date()){
  const minute=now.getHours()*60+now.getMinutes()+now.getSeconds()/60;
  const times=getPrayerTimes(now);
  for(const p of PRAYERS){if(times[p.key]>minute) return {...p,time:prayerDateTime(p.key,now)};}
  const tomorrow=new Date(now); tomorrow.setDate(tomorrow.getDate()+1);
  return {...PRAYERS[0],time:prayerDateTime("fajr",tomorrow)};
}
function fmtTime(date){return date?date.toLocaleTimeString("ar-EG",{hour:"2-digit",minute:"2-digit",hour12:true}):"--:--";}
function fmtCountdown(ms){
  const total=Math.max(0,Math.floor(ms/1000)), h=Math.floor(total/3600), m=Math.floor(total%3600/60), s=total%60;
  return [h,m,s].map(v=>String(v).padStart(2,"0")).join(":");
}
function renderPrayerTimes(){
  const t=getPrayerTimes(), now=new Date();
  $("prayerTimes").innerHTML=PRAYERS.map(p=>{
    const active=getCurrentWindow(now)?.key===p.key;
    return `<div class="prayer-time ${active?"active":""} ${isDone(p.key)?"done":""}">
      <span>${p.name}</span><strong>${minutesToClock(t[p.key])}</strong><em>${isDone(p.key)?"✓ تمت":active?"الآن":""}</em>
    </div>`;
  }).join("");
}
function renderGarden(){
  const completed=PRAYERS.filter(p=>isDone(p.key)).length;
  $("flowerCount").textContent=`${completed} / 5`;
  $("gardenProgress").textContent=completed===5?"اكتمل يومكِ، ما شاء الله ✨":completed?`نمت ${completed} من 5 زهرات`:"بذرتك الأولى في انتظارك";
  $("garden").innerHTML=buildGardenSvg(completed);
}
function buildGardenSvg(count){
  const flowers=PRAYERS.filter(p=>isDone(p.key)).map((p,i)=>{
    const x=[90,145,200,255,310][i], y=[113,86,105,78,112][i], colors=["#e6a8a0","#d6b7d9","#e8c77e","#b7c9a9","#d99eaa"];
    return `<g class="flower" style="animation-delay:${i*.09}s" transform="translate(${x} ${y})">
      <path d="M0 22 Q-3 42 0 61" fill="none" stroke="#78977a" stroke-width="3" stroke-linecap="round"/>
      <path d="M0 45 Q-20 31 -24 43 Q-13 56 0 49" fill="#a9c3a3"/>
      ${[0,60,120,180,240,300].map(a=>`<ellipse cx="0" cy="-12" rx="7" ry="13" fill="${colors[i]}" transform="rotate(${a})"/>`).join("")}
      <circle r="6" fill="#d6ad63"/><circle r="2" fill="#fff3d5"/>
    </g>`;
  }).join("");
  const butterflies=count===5?`<g class="flower" transform="translate(285 40)"><path d="M0 0 Q-23 -25 -22 -3 Q-17 13 0 3 Q17 -13 22 -3 Q23 18 0 3" fill="#e7c77c" opacity=".9"/><path d="M0 0v12" stroke="#9c8c69" stroke-width="2"/></g>`:"";
  return `<svg viewBox="0 0 400 220" role="img" aria-label="أصيص به ${count} زهرات">
    <defs><linearGradient id="pot" x2="0" y2="1"><stop stop-color="#d9b9a0"/><stop offset="1" stop-color="#bd9278"/></linearGradient></defs>
    <path d="M200 167 Q180 135 130 148 M200 167 Q220 132 270 146" fill="none" stroke="#9db79a" stroke-width="3" stroke-linecap="round"/>
    <path d="M200 167 Q180 142 175 124 M200 167 Q220 135 225 119" fill="none" stroke="#9db79a" stroke-width="3" stroke-linecap="round"/>
    ${[0,1,2,3,4].map(i=>`<ellipse cx="${[145,170,230,255,200][i]}" cy="${[145,133,136,144,126][i]}" rx="15" ry="7" fill="#abc3a5" transform="rotate(${[-25,20,-20,25,0][i]} ${[145,170,230,255,200][i]} ${[145,133,136,144,126][i]})"/>`).join("")}
    ${flowers}${butterflies}
    <ellipse cx="200" cy="172" rx="93" ry="13" fill="#9b795f"/>
    <path d="M113 171 L128 210 Q200 224 272 210 L287 171Z" fill="url(#pot)"/>
    <ellipse cx="200" cy="172" rx="87" ry="10" fill="#8c6c55"/>
    <path d="M128 177 Q200 191 272 177" fill="none" stroke="#e6c9b1" stroke-width="2" opacity=".8"/>
    <path d="M160 190 Q200 197 240 190" fill="none" stroke="#a77e66" stroke-width="2" opacity=".5"/>
  </svg>`;
}
function renderHeader(){
  const date=new Date();
  $("todayLabel").textContent=date.toLocaleDateString("ar-EG",{weekday:"long",day:"numeric",month:"long"});
  $("dayCount").textContent=Math.max(1,Math.floor((new Date(today()+"T12:00:00")-new Date(state.gardenStart+"T12:00:00"))/86400000)+1);
  document.body.classList.toggle("rest-mode",state.mode==="rest");
  $("modeButton").classList.toggle("hidden",state.mode==="rest");
  $("prayerSection").classList.toggle("hidden",state.mode==="rest");
  $("gardenSection").classList.toggle("hidden",state.mode==="rest");
  $("actionSection").classList.toggle("hidden",state.mode==="rest");
  $("dhikrSection").classList.toggle("hidden",state.mode!=="rest");
  $("modeDescription").textContent=state.mode==="rest"?"وقت للراحة والذكر والسكينة.":"خطوة صغيرة بصدق، تصنع فرقاً كبيراً.";
  $("greeting").textContent=state.mode==="rest"?"نوركِ لا ينقطع بالذكر":"كل صلاة بذرة طمأنينة";
}
function renderAction(){
  if(state.mode==="rest") return;
  const current=getCurrentWindow();
  if(!current){
    $("actionTitle").textContent="استعدّي للصلاة القادمة";
    $("actionText").textContent="لا توجد صلاة في وقتها الآن. خذي نفساً هادئاً وتابعي موعد الصلاة القادمة.";
    $("prayButton").classList.add("hidden");$("outsideWindow").classList.remove("hidden");return;
  }
  $("prayButton").classList.remove("hidden");$("outsideWindow").classList.add("hidden");
  $("actionTitle").textContent=`حان وقت صلاة ${current.name}`;
  $("actionText").textContent=isDone(current.key)?"سجّلتِ هذه الصلاة اليوم، تقبّل الله منكِ.":"حين تؤدين الصلاة، عودي لتثبيت خطوتكِ في الحديقة.";
  $("prayButton").textContent=isDone(current.key)?"تم تسجيل الصلاة ✓":"أديت الصلاة";
  $("prayButton").disabled=isDone(current.key);
}
function renderCountdown(){
  if(state.mode==="rest")return;
  const now=new Date(), current=getCurrentWindow(now), next=getNextPrayer(now);
  const target=current?new Date(now.getFullYear(),now.getMonth(),now.getDate()):next.time;
  if(current) target.setMinutes(Math.round(current.end),0,0);
  $("nextPrayerLabel").textContent=current?"ينتهي وقت الصلاة الحالية":"الصلاة القادمة";
  $("nextPrayerName").textContent=current?current.name:next.name;
  $("countdownCaption").textContent=current?"متبقي على خروج الوقت":"متبقي على دخول الوقت";
  $("countdown").textContent=fmtCountdown(target-now);
}
function renderArchive(){
  const list=$("archiveList");
  $("archiveCount").textContent=`${state.archives.length} حديقة`;
  if(!state.archives.length){list.innerHTML='<p class="muted empty-state">ستظهر حدائقك المكتملة هنا، لتشاهدي أثر خطواتك.</p>';return;}
  list.innerHTML=[...state.archives].reverse().map(a=>`<div class="archive-item">
    <div><strong>حديقة ${dateLabel(a.start)}</strong><small>${dateLabel(a.start)} – ${dateLabel(a.end)} · ${a.count} صلاة</small></div>
    <div class="archive-flowers" aria-label="عدد الصلوات">${"🌸".repeat(Math.min(5,Math.ceil(a.count/5))) || "🌱"}</div>
  </div>`).join("");
}
function renderDhikr(){
  $("dhikrCount").textContent=state.dhikr||0;
  $("dhikrText").textContent=["سبحان الله وبحمده","أستغفر الله وأتوب إليه","اللهم صلّ وسلم على نبينا محمد"][Math.floor((state.dhikr||0)/33)%3];
}
function render(){
  renderHeader();renderPrayerTimes();renderGarden();renderAction();renderArchive();renderDhikr();renderCountdown();
}
function openPrayerModal(){
  const current=getCurrentWindow();if(!current||isDone(current.key))return;
  const phrases=[
    `أؤكد أنني أديت صلاة ${current.name} كاملة`,
    `أشهد أنني أديت صلاة ${current.name} في وقتها`,
    `أقر بصدق أنني أتممت صلاة ${current.name}`
  ];
  const phrase=phrases[Math.floor(Math.random()*phrases.length)];
  $("affirmationPhrase").textContent=phrase;
  $("affirmationInput").value="";$("savePrayerButton").disabled=true;
  $("matchHint").textContent="اكتبي العبارة المطابقة لتفعيل زر الحفظ.";
  $("matchHint").classList.remove("valid");
  $("confirmationModal").dataset.prayer=current.key;
  $("confirmationModal").dataset.phrase=phrase;
  $("confirmationModal").classList.remove("hidden");
  $("affirmationInput").focus();
}
function normalizePhrase(s){return s.trim().replace(/\s+/g," ");}
function savePrayer(){
  const key=$("confirmationModal").dataset.prayer, phrase=$("confirmationModal").dataset.phrase;
  if(!key||normalizePhrase($("affirmationInput").value)!==normalizePhrase(phrase))return;
  if(!state.prayers[today()])state.prayers[today()]={};
  state.prayers[today()][key]=true;save();
  $("confirmationModal").classList.add("hidden");render();
}
function archiveGarden(){
  const entries=Object.entries(state.prayers).filter(([d])=>d>=state.gardenStart&&d<=today());
  const count=entries.reduce((sum,[,p])=>sum+PRAYERS.filter(x=>p?.[x.key]).length,0);
  state.archives.push({start:state.gardenStart,end:today(),count,days:entries.length});
}
function beginRest(){archiveGarden();state.mode="rest";state.dhikr=0;save();$("periodModal").classList.add("hidden");render();}
function endRest(){state.mode="prayer";state.gardenStart=today();save();render();}
function updatePrayerButton(){renderAction();renderPrayerTimes();}

$("prayButton").addEventListener("click",openPrayerModal);
$("closeModal").addEventListener("click",()=>$("confirmationModal").classList.add("hidden"));
$("savePrayerButton").addEventListener("click",savePrayer);
$("affirmationInput").addEventListener("input",()=>{
  const ok=normalizePhrase($("affirmationInput").value)===normalizePhrase($("confirmationModal").dataset.phrase||"");
  $("savePrayerButton").disabled=!ok;
  $("matchHint").textContent=ok?"العبارة مطابقة، يمكنكِ الحفظ.":"العبارة غير مطابقة بعد.";
  $("matchHint").classList.toggle("valid",ok);
});
["paste","drop"].forEach(evt=>$("affirmationInput").addEventListener(evt,e=>e.preventDefault()));
$("modeButton").addEventListener("click",()=>$("periodModal").classList.remove("hidden"));
$("confirmPeriod").addEventListener("click",beginRest);
$("cancelPeriod").addEventListener("click",()=>$("periodModal").classList.add("hidden"));
$("endPeriodButton").addEventListener("click",endRest);
$("tasbeehButton").addEventListener("click",()=>{state.dhikr=(state.dhikr||0)+1;save();renderDhikr();});
$("resetTasbeeh").addEventListener("click",()=>{state.dhikr=0;save();renderDhikr();});

if("serviceWorker" in navigator && location.protocol!=="file:"){
  window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(err=>console.warn("SW registration failed",err)));
}
render();
setInterval(()=>{renderCountdown();updatePrayerButton();},1000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)render();});
})();