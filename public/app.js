const tracks = [
 {id:"chill-spectre",title:"The Spectre",artist:"Alan Walker",file:"chill-spectre.mp3",duration:"3:26",tag:"CHILL",cover:"c1"},
 {id:"chill-heroes",title:"Heroes Tonight",artist:"Janji, Johnning",file:"chill-heroes.mp3",duration:"3:28",tag:"NCS RELEASE",cover:"c2"},
 {id:"chill-feelgood",title:"Feel Good",artist:"Syn Cole",file:"chill-feelgood.mp3",duration:"3:02",tag:"NCS RELEASE",cover:"c3"},
 {id:"sky-high",title:"Sky High",artist:"Elektronomia",file:"Elektronomia - Sky High [NCS Release].mp3",duration:"3:56",tag:"NCS RELEASE",cover:"c4"},
 {id:"blank",title:"Blank",artist:"Disfigure",file:"Disfigure - Blank [NCS Release].mp3",duration:"3:29",tag:"NCS RELEASE",cover:"c5"}
];
const $ = s => document.querySelector(s);
const audio=$("#audio");
let current=null, view="all", user=null, playlist=[], authMode="login", commentTrack=null;
const enc = s => encodeURIComponent(s);
async function api(path, options={}) {
 const res=await fetch("/api/"+path,{...options,headers:{"content-type":"application/json",...(options.headers||{})},credentials:"same-origin"});
 const data=await res.json().catch(()=>({}));
 if(!res.ok) throw new Error(data.error||"Something went wrong.");
 return data;
}
function fmt(seconds){if(!Number.isFinite(seconds))return "0:00";return Math.floor(seconds/60)+":"+String(Math.floor(seconds%60)).padStart(2,"0")}
function trackById(id){return tracks.find(t=>t.id===id)}
function renderTracks(){
 const q=$("#search").value.toLowerCase();
 const visible=tracks.filter(t=>(view!=="playlist"||playlist.includes(t.id))&&(t.title+" "+t.artist).toLowerCase().includes(q));
 $("#track-list").innerHTML=visible.map((t,i)=>`<article class="track-row"><span class="track-index">${String(i+1).padStart(2,"0")}</span><div class="cover ${t.cover}">♫</div><div class="track-meta"><b>${t.title}</b><span>${t.artist}</span></div><span class="track-tag">${t.tag}</span><div class="track-actions"><button class="icon-btn ${playlist.includes(t.id)?"saved":""}" data-save="${t.id}" title="${playlist.includes(t.id)?"Remove from":"Add to"} playlist" aria-label="Toggle playlist">${playlist.includes(t.id)?"♥":"♡"}</button><button class="icon-btn" data-comment="${t.id}" title="Comments" aria-label="Comments">☰</button></div><button class="row-play" data-play="${t.id}" aria-label="Play ${t.title}">${current?.id===t.id&&!audio.paused?"Ⅱ":"▶"}</button></article>`).join("");
 $("#empty-state").classList.toggle("hidden",visible.length>0);
 $("#track-count").textContent=String(visible.length).padStart(2,"0");
}
function setView(next){view=next;document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===view));$("#page-title").textContent=view==="all"?"ALL TRACKS":"YOUR PLAYLIST";$("#list-heading").innerHTML=(view==="all"?"All tracks":"Your playlist")+' <span id="track-count">05</span>';renderTracks()}
function setNow(t){current=t;$("#now-title").textContent=t.title;$("#now-artist").textContent=t.artist;$("#mini-cover").className="mini-cover "+t.cover;$("#play").textContent="Ⅱ";$("#duration").textContent=t.duration;renderTracks()}
function playTrack(id){const t=trackById(id);if(!t)return;if(current?.id===id){if(audio.paused)audio.play();else audio.pause();return}current=t;audio.src="/audio/"+enc(t.file);audio.play().catch(()=>{});setNow(t)}
function updatePlay(){const playing=!audio.paused;$("#play").textContent=playing?"Ⅱ":"▶";renderTracks()}
function openAuth(mode="login"){authMode=mode;$("#auth-modal").classList.remove("hidden");document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x.dataset.auth===mode));$("#modal-title").innerHTML=mode==="login"?"Your sound<br><em>starts here.</em>":"Make it<br><em>your space.</em>";$("#auth-submit").innerHTML=(mode==="login"?"Sign in":"Create account")+' <span>→</span>';$("#auth-message").textContent="";$("#password").value=""}
function closeAuth(){$("#auth-modal").classList.add("hidden")}
function updateAccount(){const signed=!!user;$("#user-label").textContent=signed?"@"+user.username:"";$("#auth-open").classList.toggle("hidden",signed);$("#logout-btn").classList.toggle("hidden",!signed)}
async function loadUser(){try{const d=await api("me");user=d.user;if(user){const p=await api("playlist");playlist=p.tracks}}catch{}updateAccount();renderTracks()}
async function toggleSave(id){if(!user){openAuth();return}try{if(playlist.includes(id)){await api("playlist/"+id,{method:"DELETE"});playlist=playlist.filter(x=>x!==id)}else{await api("playlist",{method:"POST",body:JSON.stringify({trackId:id})});playlist.push(id)}renderTracks()}catch(e){alert(e.message)}}
async function openComments(id){if(!user){openAuth();return}commentTrack=id;const t=trackById(id);$("#comments-title").innerHTML=`${t.title} <em>conversation.</em>`;$("#comments-modal").classList.remove("hidden");$("#comment-message").textContent="";$("#comment-text").value="";await loadComments()}
async function loadComments(){try{const d=await api("comments/"+commentTrack);$("#comments-list").innerHTML=d.comments.length?d.comments.map(c=>`<div class="comment"><b>@${escapeHtml(c.username)}</b><time>${new Date(c.created_at+"Z").toLocaleString()}</time><p>${escapeHtml(c.body)}</p></div>`).join(""):'<div class="no-comments">No comments yet. Start the conversation.</div>'}catch(e){$("#comments-list").textContent=e.message}}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
$("#track-list").addEventListener("click",e=>{const p=e.target.closest("[data-play]"),s=e.target.closest("[data-save]"),c=e.target.closest("[data-comment]");if(p)playTrack(p.dataset.play);if(s)toggleSave(s.dataset.save);if(c)openComments(c.dataset.comment)});
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.view)));
$("#search").addEventListener("input",renderTracks);
$("#play").addEventListener("click",()=>{if(!current)playTrack(tracks[0].id);else if(audio.paused)audio.play();else audio.pause()});
$("#prev").addEventListener("click",()=>{const i=tracks.findIndex(t=>t.id===current?.id);playTrack(tracks[(i<=0?tracks.length-1:i-1)].id)});
$("#next").addEventListener("click",()=>{const i=tracks.findIndex(t=>t.id===current?.id);playTrack(tracks[(i+1)%tracks.length].id)});
audio.addEventListener("play",updatePlay);audio.addEventListener("pause",updatePlay);audio.addEventListener("ended",()=>{const i=tracks.findIndex(t=>t.id===current?.id);playTrack(tracks[(i+1)%tracks.length].id)});
audio.addEventListener("timeupdate",()=>{if(audio.duration){$("#seek").value=audio.currentTime/audio.duration*1000;$("#elapsed").textContent=fmt(audio.currentTime);$("#duration").textContent=fmt(audio.duration)}});
$("#seek").addEventListener("input",()=>{if(audio.duration)audio.currentTime=Number($("#seek").value)/1000*audio.duration});
$("#volume").addEventListener("input",()=>audio.volume=Number($("#volume").value));audio.volume=.8;
$("#auth-open").addEventListener("click",()=>openAuth());$("#auth-close").addEventListener("click",closeAuth);
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>openAuth(b.dataset.auth)));
$("#auth-form").addEventListener("submit",async e=>{e.preventDefault();const button=$("#auth-submit");button.disabled=true;$("#auth-message").textContent="";try{const data={username:$("#username").value,password:$("#password").value};const d=await api(authMode==="login"?"login":"register",{method:"POST",body:JSON.stringify(data)});user=d.user;const p=await api("playlist");playlist=p.tracks;updateAccount();renderTracks();closeAuth()}catch(err){$("#auth-message").textContent=err.message}finally{button.disabled=false}});
$("#logout-btn").addEventListener("click",async()=>{try{await api("logout",{method:"POST"});user=null;playlist=[];updateAccount();renderTracks()}catch(e){alert(e.message)}});
$("#comments-close").addEventListener("click",()=>$("#comments-modal").classList.add("hidden"));
$("#comment-form").addEventListener("submit",async e=>{e.preventDefault();try{await api("comments",{method:"POST",body:JSON.stringify({trackId:commentTrack,body:$("#comment-text").value})});$("#comment-text").value="";$("#comment-message").textContent="Comment posted.";await loadComments()}catch(err){$("#comment-message").textContent=err.message}});
$("#auth-modal").addEventListener("click",e=>{if(e.target.id==="auth-modal")closeAuth()});$("#comments-modal").addEventListener("click",e=>{if(e.target.id==="comments-modal")$("#comments-modal").classList.add("hidden")});
$("#credits-list").innerHTML=tracks.map(t=>`<div class="credit-row"><span><b>${t.title}</b> — ${t.artist}</span><span>${t.id==="chill-spectre"?"User-supplied audio · rights need verification":"NCS release · artist credit"}</span></div>`).join("");
loadUser();
