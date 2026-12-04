let data = [];
let authToken = sessionStorage.getItem("pkkmcasAdminToken") || "";
let selectedId = null, pendingAction = null, editingItemId = null, unlocked = false;
const $ = id => document.getElementById(id);

/* ===== Welcome animation ===== */
let entered = false, cardsShown = false;
const enterQueue = [];
function whenEntered(fn){ entered ? fn() : enterQueue.push(fn); }
(function welcome(){
  const el = $("intro");
  const finish = () => { entered = true; document.body.classList.add("entered"); enterQueue.splice(0).forEach(f => f()); };
  if(!el){ finish(); return; }
  const title = $("introTitle");
  title.setAttribute("aria-label", "PKKMCAS College");
  "PKKMCAS COLLEGE".split("").forEach((ch, i) => {
    const s = document.createElement("span");
    s.textContent = ch === " " ? "\u00A0" : ch;
    s.setAttribute("aria-hidden", "true");
    s.style.animationDelay = (0.3 + i * 0.07) + "s";
    title.appendChild(s);
  });
  document.body.classList.add("intro-lock");
  let closed = false;
  const close = () => {
    if(closed) return; closed = true;
    el.classList.add("done");
    document.body.classList.remove("intro-lock");
    finish();
    setTimeout(() => el.remove(), 900);
  };
  el.addEventListener("click", close);
  setTimeout(close, 4200);
})();

/* ===== Helpers ===== */
const TEAMS = {"1":"1st Team (First Year)","2":"2nd Team (Second Year)","3":"3rd Team (Third Year)"};
const teamLabel = g => TEAMS[g] || "";
const pts = (item, p) => Number(item[p + "Score"] ?? ({first:5, second:3, third:1}[p]));
function esc(s){ return String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

async function persist(){
  if(!authToken){ alert("Please unlock admin access again."); return; }
  try {
    const response = await fetch("/api/data", {
      method: "PUT",
      headers: {"Content-Type":"application/json", "Authorization":"Bearer " + authToken},
      body: JSON.stringify({items:data})
    });
    if(response.status === 401){ authToken=""; sessionStorage.removeItem("pkkmcasAdminToken"); unlocked=false; alert("Admin session expired. Please unlock again."); return; }
    if(!response.ok) throw new Error("Save failed");
    renderScoreboard();
  } catch(error) {
    alert("Could not save to the shared database. Check your internet connection and try again.");
  }
}

/* ===== Scoreboard with count-up ===== */
const shown = {"1":0,"2":0,"3":0};
function countTo(el, id, to){
  const from = shown[id]; shown[id] = to;
  if(from === to && el.textContent){ el.textContent = to + " points"; return; }
  whenEntered(() => {
    const t0 = performance.now();
    (function step(now){
      const p = Math.min(1, (now - t0) / 900);
      el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))) + " points";
      if(p < 1) requestAnimationFrame(step);
    })(t0);
  });
}
function renderScoreboard(){
 const groups=[["1","1st Team","First Year"],["2","2nd Team","Second Year"],["3","3rd Team","Third Year"]];
 const totals={"1":0,"2":0,"3":0};
 data.forEach(item=>["first","second","third"].forEach(place=>{
   const g=item[place+"Group"], p=pts(item,place);
   if(g && totals[g]!==undefined && item[place]) totals[g]+=Number.isFinite(p)?p:0;
 }));
 const box=$("teamScores");
 if(!box.children.length){
   box.innerHTML=groups.map(([id,title,year],i)=>`<div class="place pop" style="animation-delay:${i*0.15}s"><div class="medal">🏆</div><strong>${title} (${year})</strong><div class="winner" data-score="${id}"></div></div>`).join("");
 }
 groups.forEach(([id])=>countTo(box.querySelector(`[data-score="${id}"]`), id, totals[id]));
}

function askPassword(action){ pendingAction=action; $("password").value=""; $("passwordError").textContent=""; $("passwordModal").style.display="flex"; $("password").focus(); }
function authorized(action){ if(unlocked){action();return;} askPassword(action); }

/* ===== Item cards (show first place name, group and points) ===== */
function renderItems(){
 const grid=$("itemsGrid");
 if(!data.length){grid.innerHTML='<div class="empty"><h3>No arts items added yet</h3><p>Use “Edit / Manage” to add your first item.</p></div>';return;}
 const animate=!cardsShown; cardsShown=true;
 grid.innerHTML=data.map((item,i)=>{
   const team=teamLabel(item.firstGroup);
   const lead=item.first
     ? `<div class="lead"><span class="lead-medal">🥇</span><div><b>${esc(item.first)}</b><small>${team?esc(team)+" • ":""}${pts(item,"first")} points</small></div></div>`
     : `<div class="lead pending">Result not announced yet</div>`;
   return `<div class="item-card${animate?" enter":""}" style="${animate?`animation-delay:${(i*0.09).toFixed(2)}s`:""}">
   <button class="item-open" data-open-id="${esc(item.id)}"><span class="tag">Arts item</span><h3>${esc(item.name)}</h3>${lead}</button>
   <button class="delete-item" data-delete-id="${esc(item.id)}">🗑 Delete item</button>
  </div>`;
 }).join("");
 grid.querySelectorAll("[data-open-id]").forEach(btn=>btn.addEventListener("click",()=>{const id=btn.dataset.openId;openItem(id);const it=data.find(x=>x.id===id);if(it)celebrate(it);}));
 grid.querySelectorAll("[data-delete-id]").forEach(btn=>btn.addEventListener("click",()=>{
   const id=btn.dataset.deleteId;
   authorized(()=>{
     const item=data.find(x=>x.id===id);
     if(!item)return;
     if(!confirm(`Delete "${item.name}" and its saved results? This cannot be undone.`))return;
     data=data.filter(x=>x.id!==id);
     persist();
     if(selectedId===id)showHome();else renderItems();
   });
 }));
}

function openItem(id, animate=true){
 selectedId=id; const item=data.find(x=>x.id===id); if(!item)return;
 $("home").style.display="none"; $("results").style.display="block"; $("selectedTitle").textContent=item.name;
 $("resultForm").style.display="none";
 $("podiums").innerHTML=[["🥇","FIRST PLACE",item.first,"first"],["🥈","SECOND PLACE",item.second,"second"],["🥉","THIRD PLACE",item.third,"third"]].map(([medal,label,name,p],i)=>{
   const team=teamLabel(item[p+"Group"]);
   return `<div class="place${animate?" pop":""}" style="animation-delay:${i*0.15}s"><div class="medal">${medal}</div><strong>${label}</strong><div class="winner">${name?esc(name):"Not announced"}</div><div>${team?esc(team):""}</div><div>${name?pts(item,p)+" points":""}</div></div>`;
 }).join("");
}

/* ===== Celebration pop-up with confetti ===== */
let confettiRaf=0;
function startConfetti(){
  const cv=$("confetti"),ctx=cv.getContext("2d"),dpr=window.devicePixelRatio||1;
  cancelAnimationFrame(confettiRaf);
  if(window.matchMedia("(prefers-reduced-motion:reduce)").matches)return;
  const W=window.innerWidth,H=window.innerHeight;
  cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
  const colors=["#f4c66a","#ff6b8a","#6bd6ff","#9cff8a","#c79bff","#ffffff"];
  const ps=Array.from({length:160},()=>({x:Math.random()*W,y:-20-Math.random()*H*.6,vx:(Math.random()-.5)*3,vy:2+Math.random()*4,s:5+Math.random()*7,r:Math.random()*6.28,vr:(Math.random()-.5)*.3,c:colors[Math.random()*colors.length|0]}));
  const t0=performance.now();
  (function frame(now){
    ctx.clearRect(0,0,W,H);let alive=0;
    ps.forEach(p=>{p.x+=p.vx+Math.sin(p.y/30);p.y+=p.vy;p.r+=p.vr;
      if(p.y<H+20){alive++;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.r);ctx.fillStyle=p.c;ctx.fillRect(-p.s/2,-p.s/3,p.s,p.s*.6);ctx.restore();}});
    if(alive&&now-t0<8000)confettiRaf=requestAnimationFrame(frame);else ctx.clearRect(0,0,W,H);
  })(t0);
}
function celebrate(item){
  const has=!!item.first, team=teamLabel(item.firstGroup), box=$("celebrate");
  $("celItem").textContent=item.name;
  $("celLabel").textContent=has?"🥇 First place":"Result";
  $("celName").textContent=has?item.first:"Not announced yet";
  $("celGroup").textContent=has?(team||"Group not set"):"The winner will appear here soon.";
  $("celPoints").textContent=has?pts(item,"first")+" points":"";
  box.classList.toggle("pending",!has);box.classList.add("show");$("celClose").focus();
  if(has)startConfetti();
}
function closeCelebration(){
  cancelAnimationFrame(confettiRaf);
  const cv=$("confetti");cv.getContext("2d").clearRect(0,0,cv.width,cv.height);
  $("celebrate").classList.remove("show");
}

function showHome(){ $("results").style.display="none";$("home").style.display="block";renderItems(); }
$("topEdit").onclick=()=>authorized(()=>{
 $("managePanel").style.display="block"; $("itemName").value=""; editingItemId=null; $("formTitle").textContent="Add an Arts Item"; $("saveItem").textContent="Add item";
 $("managePanel").scrollIntoView({behavior:"smooth"});
});
$("saveItem").onclick=()=>{
 const name=$("itemName").value.trim(); if(!name){alert("Please enter an arts item name.");return;}
 if(editingItemId){const it=data.find(x=>x.id===editingItemId);if(it)it.name=name;}
 else data.push({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),name,first:"",second:"",third:""});
 persist(); $("managePanel").style.display="none";renderItems();
};
$("cancelManage").onclick=()=>{$("managePanel").style.display="none";};
$("backHome").onclick=showHome;
$("editResults").onclick=()=>authorized(()=>{
 const item=data.find(x=>x.id===selectedId); if(!item)return;
 ["first","second","third"].forEach((p,i)=>{ $(p).value=item[p]||""; $(p+"Group").value=item[p+"Group"]||""; $(p+"Score").value=item[p+"Score"] ?? [5,3,1][i]; });
 $("resultForm").style.display="block";$("resultForm").scrollIntoView({behavior:"smooth"});
});
$("saveResults").onclick=()=>{
 const item=data.find(x=>x.id===selectedId);if(!item)return;
 ["first","second","third"].forEach((p,i)=>{item[p]=$(p).value.trim(); item[p+"Group"]=$(p+"Group").value; item[p+"Score"]=Math.max(0,Number($(p+"Score").value)||0); if(!item[p])item[p+"Group"]="";});
 persist();openItem(selectedId);
};
$("cancelResults").onclick=()=>$("resultForm").style.display="none";
$("celClose").onclick=closeCelebration;
$("celebrate").addEventListener("click",e=>{if(e.target.id==="celebrate")closeCelebration();});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeCelebration();});
$("unlock").onclick=async()=>{
 $("unlock").disabled=true;
 try {
   const response = await fetch("/api/login", {
     method:"POST", headers:{"Content-Type":"application/json"},
     body:JSON.stringify({password:$("password").value})
   });
   const result = await response.json();
   if(response.ok && result.token){
     authToken=result.token;
     sessionStorage.setItem("pkkmcasAdminToken", authToken);
     unlocked=true; $("passwordModal").style.display="none";
     const fn=pendingAction; pendingAction=null; if(fn)fn();
   } else {
     $("passwordError").textContent="Incorrect password. Please try again.";
   }
 } catch(error) {
   $("passwordError").textContent="Could not connect. Please try again.";
 } finally { $("unlock").disabled=false; }
};
$("password").addEventListener("keydown",e=>{if(e.key==="Enter")$("unlock").click();});
$("closeModal").onclick=()=>{$("passwordModal").style.display="none";pendingAction=null;};

async function refreshSharedData(){
  try {
    const response = await fetch("/api/data", {cache:"no-store"});
    if(!response.ok) throw new Error("Could not load shared data");
    const result = await response.json();
    data = Array.isArray(result.items) ? result.items : [];
    renderItems(); renderScoreboard();
    if(selectedId && $("results").style.display==="block" && $("resultForm").style.display!=="block") openItem(selectedId, false);
  } catch(error) {
    $("itemsGrid").innerHTML='<div class="empty"><h3>Unable to load results</h3><p>Please check your internet connection and refresh.</p></div>';
  }
}
refreshSharedData();
setInterval(refreshSharedData, 5000);
