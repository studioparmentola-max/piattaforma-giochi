import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getDatabase, ref, onValue, get, set, update, push, remove, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const $ = (id) => document.getElementById(id);
const esc = (s="") => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = n => `${Number(n||0)} pt`;
const params = new URLSearchParams(location.search);
let uid = null, activeLobby = null, unsub = [], currentUserName = localStorage.getItem("pg_nickname") || "";
let lobbyData = null, playerData = null, masterPinLocal = sessionStorage.getItem("pg_master_pin") || "";

function listen(path, cb){ const u=onValue(ref(db,path),s=>cb(s.val()||{})); unsub.push(u); return u; }
function clearListeners(){unsub.forEach(u=>u());unsub=[];}
function notify(msg, type=""){const el=$("message");if(el){el.textContent=msg;el.className=type;}}
function makeCode(){return Math.random().toString(36).slice(2,7).toUpperCase();}
function slug(s){return String(s||"").trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");}
function lobbyPath(){return `lobbies/${activeLobby}`;}
function setLobby(id){activeLobby=id;localStorage.setItem("pg_lobby",id);}
function lobbyUrl(){return `${location.origin}${location.pathname.replace(/[^/]*$/,"")}utente.html?lobby=${encodeURIComponent(activeLobby)}`;}
function show(el,on=true){if(el)el.classList.toggle("hidden",!on);}
function requireAuth(){return new Promise((resolve,reject)=>{const unsubAuth=onAuthStateChanged(auth,u=>{unsubAuth();if(u){uid=u.uid;resolve(u);}else reject(new Error("Accesso anonimo non riuscito."));});});}
async function boot(){try{await signInAnonymously(auth);const u=await new Promise(resolve=>{const x=onAuthStateChanged(auth,v=>{if(v){x();resolve(v);}})});uid=u.uid;startPage();}catch(e){notify("Errore di collegamento a Firebase: "+e.message,"error");}}
function startPage(){const page=document.body.dataset.page;if(page==="user")initUser();if(page==="master")initMaster();}

function initUser(){
 const fromUrl=params.get("lobby")||localStorage.getItem("pg_lobby")||"";
 if(fromUrl){setLobby(fromUrl);if($("lobby-code"))$("lobby-code").value=fromUrl;show($("join-panel"),false);joinExistingLobby();}
 else{show($("game-panel"),false);}
 $("join-btn")?.addEventListener("click",async()=>{
   const code=$("lobby-code").value.trim().toUpperCase();const name=$("nickname").value.trim();
   if(!code||!name)return notify("Inserisci codice lobby e nickname.","error");
   const snap=await get(ref(db,`lobbies/${code}`));if(!snap.exists())return notify("Lobby non trovata. Controlla il codice.","error");
   currentUserName=name;localStorage.setItem("pg_nickname",name);setLobby(code);show($("join-panel"),false);joinExistingLobby();
 });
 $("buzzer")?.addEventListener("click",reserve);
 $("refresh-lobby")?.addEventListener("click",()=>joinExistingLobby());
}
async function joinExistingLobby(){
 const snap=await get(ref(db,lobbyPath()));if(!snap.exists()){show($("join-panel"));show($("game-panel"),false);return notify("Lobby non trovata. Inserisci un codice valido.","error");}
 lobbyData=snap.val();show($("game-panel"));show($("join-panel"),false);
 const old=await get(ref(db,`${lobbyPath()}/players/${uid}`));
 if(old.exists()){playerData=old.val();currentUserName=playerData.name;localStorage.setItem("pg_nickname",currentUserName);}
 else if(!currentUserName){show($("game-panel"),false);show($("join-panel"));if($("lobby-code"))$("lobby-code").value=activeLobby;return notify("Inserisci un nickname per entrare.","error");}
 else await set(ref(db,`${lobbyPath()}/players/${uid}`),{name:currentUserName,points:0,correct:0,joinedAt:serverTimestamp()});
 listen(lobbyPath(),data=>{lobbyData=data;renderUser();});
}
function renderUser(){
 if(!lobbyData)return;
 $("lobby-title").textContent=lobbyData.name||"Lobby";
 $("lobby-code-label").textContent=activeLobby;
 const p=lobbyData.players?.[uid]||{};playerData=p;
 $("my-name").textContent=p.name||currentUserName;
 $("my-points").textContent=money(p.points);
 const q=lobbyData.queue||{};const myEntry=Object.values(q).find(x=>x.uid===uid);
 const locked=!!myEntry||!!p.pendingAnswer;
 $("buzzer").disabled=locked||lobbyData.status==="paused";
 $("buzzer-label").textContent=myEntry?"SEI IN CODA":p.pendingAnswer?"ATTENDI IL MASTER":"PRENOTATI!";
 $("my-status").textContent=myEntry?"Sei nella coda. Attendi il tuo turno.":p.pendingAnswer?"Il master sta valutando la risposta.":"Quando sai la risposta, premi il pulsante.";
 renderQueue($("user-queue"),q);
 renderRanking($("user-ranking"),lobbyData.players||{});
 renderPrizes($("user-prizes"),lobbyData.prizes||{},lobbyData.redemptions||{},uid);
}
async function reserve(){
 if(!activeLobby||!uid)return;
 const playerRef=ref(db,`${lobbyPath()}/players/${uid}`);
 const snap=await get(playerRef);if(!snap.exists())return;
 const p=snap.val();if(p.pendingAnswer)return;
 const queueRef=ref(db,`${lobbyPath()}/queue`);
 const qSnap=await get(queueRef);const q=qSnap.val()||{};
 if(Object.values(q).some(x=>x.uid===uid))return;
 const entry=push(queueRef);
 await set(entry,{uid,name:p.name,createdAt:serverTimestamp()});
}
function renderQueue(el,q){if(!el)return;const arr=Object.entries(q||{}).sort((a,b)=>a[0].localeCompare(b[0]));el.innerHTML=arr.length?arr.map(([k,v],i)=>`<div class="list-item"><span><b class="rank">${i+1}</b> ${esc(v.name)}</span><span class="badge">${i===0?"IN RISPOSTA":"IN ATTESA"}</span></div>`).join(""):'<p class="muted tiny">La coda è vuota.</p>';}
function renderRanking(el,players){if(!el)return;const arr=Object.values(players||{}).sort((a,b)=>(b.points||0)-(a.points||0));el.innerHTML=arr.length?arr.map((p,i)=>`<div class="list-item"><span><b class="rank">${i+1}</b> ${esc(p.name)}</span><span class="points">${money(p.points)}</span></div>`).join(""):'<p class="muted tiny">Nessun giocatore.</p>';}
function renderPrizes(el,prizes,redemptions,who){
 if(!el)return;const arr=Object.entries(prizes||{});
 el.innerHTML=arr.length?arr.map(([id,p])=>{const mine=Object.values(redemptions||{}).find(r=>r.prizeId===id&&r.uid===who&&r.status==="pending");return `<div class="list-item prize-card"><div><b>${esc(p.name)}</b><div class="muted tiny">${esc(p.description||"")}</div><div class="badge gold">${money(p.cost)} · disponibili: ${Number(p.quantity||0)}</div></div><button class="btn btn-gold btn-small" data-redeem="${esc(id)}" ${mine||Number(p.quantity||0)<=0?"disabled":""}>${mine?"RICHIESTO":"RISCATTA"}</button></div>`}).join(""):'<p class="muted tiny">Il master non ha ancora inserito premi.</p>';
 el.querySelectorAll("[data-redeem]").forEach(b=>b.addEventListener("click",()=>requestRedeem(b.dataset.redeem)));
}
async function requestRedeem(prizeId){
 const p=lobbyData.prizes?.[prizeId],me=lobbyData.players?.[uid];if(!p||!me)return;
 if((me.points||0)<(p.cost||0))return notify("Non hai abbastanza punti per questo premio.","error");
 const existing=Object.values(lobbyData.redemptions||{}).some(r=>r.uid===uid&&r.prizeId===prizeId&&r.status==="pending");if(existing)return;
 await set(push(ref(db,`${lobbyPath()}/redemptions`)),{uid,name:me.name,prizeId,prizeName:p.name,cost:Number(p.cost||0),status:"pending",createdAt:serverTimestamp()});
 notify("Richiesta inviata al master.","success");
}

function initMaster(){
 $("create-lobby")?.addEventListener("click",createLobby);
 $("master-open")?.addEventListener("click",openMasterLobby);
 $("master-pin-save")?.addEventListener("click",()=>{masterPinLocal=$("master-pin").value;sessionStorage.setItem("pg_master_pin",masterPinLocal);notify("PIN salvato in questa sessione.","success");});
 $("add-prize")?.addEventListener("click",addPrize);
 $("create-lobby-name").value="Capodanno 2027";
 const l=params.get("lobby");if(l){setLobby(l);show($("master-entry"),false);openMasterLobby();}
}
async function createLobby(){
 const name=$("create-lobby-name").value.trim();if(!name)return notify("Inserisci il nome della lobby.","error");
 const code=makeCode();const pin=$("create-pin").value.trim()||"2027";
 await set(ref(db,`lobbies/${code}`),{name,createdAt:serverTimestamp(),createdBy:uid,masterPin:pin,status:"active",players:{},queue:{},prizes:{},redemptions:{},settings:{pointsCorrect:1}});
 setLobby(code);masterPinLocal=pin;sessionStorage.setItem("pg_master_pin",pin);
 $("created-code").textContent=code;$("created-link").value=lobbyUrl();show($("created-result"));show($("master-entry"),false);await openMasterLobby();
}
async function openMasterLobby(){
 const code=($("master-code")?.value||activeLobby||"").trim().toUpperCase();const pin=$("master-pin")?.value||masterPinLocal;
 if(!code)return notify("Inserisci il codice lobby.","error");
 const snap=await get(ref(db,`lobbies/${code}`));if(!snap.exists())return notify("Lobby non trovata.","error");
 const data=snap.val();
 if(pin!==String(data.masterPin||""))return notify("PIN master non corretto.","error");
 masterPinLocal=pin;sessionStorage.setItem("pg_master_pin",pin);setLobby(code);show($("master-entry"),false);show($("master-panel"));
 listen(lobbyPath(),d=>{lobbyData=d;renderMaster();});
}
function renderMaster(){
 if(!lobbyData)return;
 $("master-lobby-name").textContent=lobbyData.name||"Lobby";$("master-lobby-code").textContent=activeLobby;
 const q=Object.entries(lobbyData.queue||{}).sort((a,b)=>a[0].localeCompare(b[0]));
 $("queue-count").textContent=q.length;
 const first=q[0];$("first-player").textContent=first?first[1].name:"Nessuno in coda";
 $("master-queue").innerHTML=q.length?q.map(([k,v],i)=>`<div class="list-item"><span><b class="rank">${i+1}</b> ${esc(v.name)}</span><button class="btn btn-ghost btn-small" data-remove="${esc(k)}">Rimuovi</button></div>`).join(""):'<p class="muted tiny">La coda è vuota.</p>';
 $("master-queue").querySelectorAll("[data-remove]").forEach(b=>b.addEventListener("click",()=>remove(ref(db,`${lobbyPath()}/queue/${b.dataset.remove}`))));
 $("master-ranking").innerHTML=Object.entries(lobbyData.players||{}).sort((a,b)=>(b[1].points||0)-(a[1].points||0)).map(([id,p],i)=>`<div class="list-item"><span><b class="rank">${i+1}</b> ${esc(p.name)} <span class="muted tiny">(${p.correct||0} corrette)</span></span><b class="points">${money(p.points)}</b></div>`).join("")||'<p class="muted tiny">Nessun giocatore.</p>';
 $("master-prizes").innerHTML=Object.entries(lobbyData.prizes||{}).map(([id,p])=>`<div class="list-item"><span><b>${esc(p.name)}</b><span class="muted tiny"> · ${money(p.cost)} · q.tà ${p.quantity}</span></span><button class="btn btn-ghost btn-small" data-delprize="${esc(id)}">Elimina</button></div>`).join("")||'<p class="muted tiny">Nessun premio inserito.</p>';
 $("master-prizes").querySelectorAll("[data-delprize]").forEach(b=>b.addEventListener("click",()=>remove(ref(db,`${lobbyPath()}/prizes/${b.dataset.delprize}`))));
 $("redemptions").innerHTML=Object.entries(lobbyData.redemptions||{}).filter(([id,r])=>r.status==="pending").map(([id,r])=>`<div class="list-item"><span><b>${esc(r.name)}</b> · ${esc(r.prizeName)} <span class="muted tiny">(${money(r.cost)})</span></span><span class="row"><button class="btn btn-green btn-small" data-approve="${esc(id)}">Approva</button><button class="btn btn-ghost btn-small" data-reject="${esc(id)}">Rifiuta</button></span></div>`).join("")||'<p class="muted tiny">Nessuna richiesta in attesa.</p>';
 $("redemptions").querySelectorAll("[data-approve]").forEach(b=>b.addEventListener("click",()=>resolveRedemption(b.dataset.approve,true)));
 $("redemptions").querySelectorAll("[data-reject]").forEach(b=>b.addEventListener("click",()=>resolveRedemption(b.dataset.reject,false)));
 $("master-share").value=lobbyUrl();
}
async function resolveCurrent(correct){
 const q=Object.entries(lobbyData.queue||{}).sort((a,b)=>a[0].localeCompare(b[0]));if(!q.length)return notify("La coda è vuota.","error");
 const [key,entry]=q[0],playerRef=ref(db,`${lobbyPath()}/players/${entry.uid}`);
 const pSnap=await get(playerRef);if(!pSnap.exists()){await remove(ref(db,`${lobbyPath()}/queue/${key}`));return;}
 const p=pSnap.val();const points=correct?Number($("points-value").value||lobbyData.settings?.pointsCorrect||1):0;
 const updates={};updates[`${lobbyPath()}/queue/${key}`]=null;
 if(correct){updates[`${lobbyPath()}/players/${entry.uid}/points`]=(p.points||0)+points;updates[`${lobbyPath()}/players/${entry.uid}/correct`]=(p.correct||0)+1;}
 else{updates[`${lobbyPath()}/players/${entry.uid}/pendingAnswer`]=false;}
 await update(ref(db),updates);
 notify(correct?`Risposta corretta: +${points} punti.`:"Risposta sbagliata: il giocatore può riprenotarsi.","success");
}
async function resolveRedemption(id,approve){
 const r=lobbyData.redemptions?.[id];if(!r)return;
 const updates={};updates[`${lobbyPath()}/redemptions/${id}/status`]=approve?"approved":"rejected";
 if(approve){
  const p=lobbyData.players?.[r.uid];const prize=lobbyData.prizes?.[r.prizeId];
  if(!p||!prize||(p.points||0)<r.cost||(prize.quantity||0)<1)return notify("Riscatto non possibile: punti o disponibilità insufficienti.","error");
  updates[`${lobbyPath()}/players/${r.uid}/points`]=(p.points||0)-r.cost;
  updates[`${lobbyPath()}/prizes/${r.prizeId}/quantity`]=(prize.quantity||0)-1;
 }
 await update(ref(db),updates);
}
async function addPrize(){
 const name=$("prize-name").value.trim(),cost=Number($("prize-cost").value||0),quantity=Number($("prize-qty").value||1),description=$("prize-desc").value.trim();
 if(!name||cost<0||quantity<0)return notify("Controlla i dati del premio.","error");
 await set(push(ref(db,`${lobbyPath()}/prizes`)),{name,cost,quantity,description});
 $("prize-name").value="";$("prize-cost").value="";$("prize-qty").value="";$("prize-desc").value="";
}
async function copyText(id){const el=$(id);try{await navigator.clipboard.writeText(el.value);notify("Copiato negli appunti.","success");}catch{el.select();document.execCommand("copy");notify("Copiato.","success");}}

document.addEventListener("click",e=>{
 if(e.target?.id==="correct-btn")resolveCurrent(true);
 if(e.target?.id==="wrong-btn")resolveCurrent(false);
 if(e.target?.id==="copy-user-link")copyText("master-share");
 if(e.target?.id==="copy-created-link")copyText("created-link");
});
boot();
