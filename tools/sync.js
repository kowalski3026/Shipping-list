/* ---------- start (standalone: Supabase sync + Claude proxy) ---------- */
const SUPA_URL="__SUPA_URL__",SUPA_KEY="__SUPA_KEY__";
const HKEY="shopping-household",MKEY="shopping-sync-meta";
function rpc(fn,args){return fetch(SUPA_URL+"/rest/v1/rpc/"+fn,{method:"POST",headers:{"apikey":SUPA_KEY,"Content-Type":"application/json"},body:JSON.stringify(args)}).then(r=>{if(!r.ok)throw new Error("http "+r.status);return r.json();});}
function newCode(){const a=new Uint8Array(15);crypto.getRandomValues(a);return Array.from(a,b=>"abcdefghijkmnpqrstuvwxyz23456789"[b%32]).join("");}
let household=null;
try{const m=/[#&]join=([a-z0-9]{12,40})/.exec(location.hash);if(m){household=m[1];localStorage.setItem(HKEY,household);history.replaceState(null,"",location.pathname);}
  if(!household)household=localStorage.getItem(HKEY);
  if(!household){household=newCode();localStorage.setItem(HKEY,household);}}catch(e){if(!household)household=newCode();}
let meta={},tomb={},sent={},version=0,online=false,pendingRender=false,pushing=false,pushAgain=false;
try{const d=JSON.parse(localStorage.getItem(MKEY)||"null");if(d&&d.h===household){meta=d.meta||{};tomb=d.tomb||{};version=d.v||0;}}catch(e){}
const key=i=>JSON.stringify([i.name,i.qty,i.cat,i.done,i.at]);
function saveMeta(){try{localStorage.setItem(MKEY,JSON.stringify({h:household,meta,tomb,v:version}));}catch(e){}}
function stamp(){ // note which items changed since the last look
  const now=Date.now(),seen={};
  for(const i of state.items){seen[i.id]=1;const k=key(i);if(sent[i.id]!==k){meta[i.id]=now;sent[i.id]=k;delete tomb[i.id];}}
  for(const id in sent){if(!seen[id]){tomb[id]=now;delete meta[id];delete sent[id];}}
  saveMeta();
}
function merge(remote){
  const r=remote&&typeof remote==="object"?remote:{};
  const rItems=Array.isArray(r.items)?r.items:[],rTomb=r.tomb&&typeof r.tomb==="object"?r.tomb:{};
  const byId={},u={};
  for(const x of rItems){const c=cleanItem(x);if(c){byId[c.id]=c;u[c.id]=Number(x.u)||0;}}
  for(const i of state.items){const mu=meta[i.id]||0;if(!(i.id in byId)||mu>u[i.id]){byId[i.id]=i;u[i.id]=mu;}}
  const t={...rTomb};for(const id in tomb){if(!(t[id]>=tomb[id]))t[id]=tomb[id];}
  const cutoff=Date.now()-30*864e5;
  for(const id in t){if(t[id]<cutoff){delete t[id];continue;}if(id in byId&&u[id]<=t[id])delete byId[id];else if(id in byId)delete t[id];}
  const items=Object.values(byId).sort((a,b)=>a.at-b.at);
  const sample=items.length>0&&items.every(i=>/^s\d+$/.test(i.id));
  return {items:items.map(i=>({...i,u:u[i.id]||0})),tomb:t,sample};
}
function canon(d){
  const items=(Array.isArray(d.items)?d.items:[]).map(x=>{const c=cleanItem(x);return c?[c.id,Number(x.u)||0,key(c)]:null;}).filter(Boolean).sort((a,b)=>a[0]<b[0]?-1:1);
  const t=d.tomb&&typeof d.tomb==="object"?Object.keys(d.tomb).sort().map(k=>[k,d.tomb[k]]):[];
  return JSON.stringify([items,t,!!d.sample]);
}
const busyTyping=()=>{const a=document.activeElement;return !!(a&&(a.tagName==="INPUT"||a.tagName==="TEXTAREA")&&(a.id!=="addInput"||a.value));};
function adopt(d){
  const items=d.items.map(cleanItem).filter(Boolean);
  const changed=JSON.stringify(items.map(key))!==JSON.stringify(state.items.map(key));
  state.items=items;state.sample=!!d.sample;tomb=d.tomb;meta={};sent={};
  for(const x of d.items){meta[x.id]=x.u||0;}
  for(const i of state.items)sent[i.id]=key(i);
  saveMeta();writeLocal();
  if(changed){if(busyTyping())pendingRender=true;else render();}
}
const flushRender=()=>{if(pendingRender&&!busyTyping()){pendingRender=false;render();}};
document.addEventListener("focusout",()=>setTimeout(flushRender,50));setInterval(flushRender,1000);
async function sync(){
  if(pushing){pushAgain=true;return;}
  pushing=true;
  try{
    for(let tries=0;tries<4;tries++){
      const got=await rpc("get_list",{p_code:household});
      const row=Array.isArray(got)?got[0]:got;
      const remote=row&&row.data||null,rv=row?Number(row.version)||0:0;
      if(!remote&&!state.items.length&&!Object.keys(tomb).length){loadSample();stamp();}
      const m=merge(remote);
      const same=!!remote&&canon(m)===canon(remote);
      if(same){version=rv;adopt(m);break;}
      const nv=await rpc("save_list",{p_code:household,p_data:m,p_version:rv});
      if(nv!==null&&nv!==undefined&&nv!==false){version=Number(nv)||rv+1;adopt(m);break;}
    }
    online=true;statusIdle();
  }catch(e){online=false;setStatus("Offline. Saved on this phone and will sync later.");}
  pushing=false;
  if(pushAgain){pushAgain=false;sync();}
}
statusIdle=function(){setStatus(online?"Shared and synced":"Saved on this phone");};
const baseCommit=commit;
commit=function(){render();writeLocal();stamp();setStatus("Saving…");clearTimeout(saveTimer);saveTimer=setTimeout(sync,500);};
for(const i of state.items){if(!(i.id in sent)){sent[i.id]=key(i);if(!(i.id in meta))meta[i.id]=0;}}
mode="cloud";
sync();
setInterval(()=>{if(document.visibilityState==="visible"&&!dirtyTyping())sync();},4000);
function dirtyTyping(){return Date.now()-lastTyping<1500;}
let lastTyping=0;document.addEventListener("input",()=>{lastTyping=Date.now();});
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")sync();});
addEventListener("online",sync);

/* share with partner */
$("shareBtn").addEventListener("click",async()=>{
  const url=location.origin+"/#join="+household;
  const text="Join our shopping list. Open this link on your phone, then tap Share and Add to Home Screen.";
  try{if(navigator.share){await navigator.share({title:"Shopping List",text,url});return;}}catch(e){if(e&&e.name==="AbortError")return;}
  try{await navigator.clipboard.writeText(url);toast("Link copied. Send it to your partner.");}catch(e){prompt("Send this link to your partner:",url);}
});

/* Claude through our own server (photo reading and sorting) */
fetch("/api/claude").then(r=>r.ok?r.json():null).then(info=>{
  if(info&&info.ok){
    sampleApi={json:async(prompt,opts)=>{
      opts=opts||{};let image=null;
      if(opts.images&&opts.images[0]){const b=opts.images[0];image={type:b.type||"image/jpeg",data:await new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result).split(",")[1]);fr.onerror=rej;fr.readAsDataURL(b);})};}
      const r=await fetch("/api/claude",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({household,prompt,image,tier:opts.modelTier||"default"})});
      if(r.status===429)throw {code:"rate_limited"};
      if(!r.ok)throw {code:"failed"};
      const j=await r.json();return j.value;
    }};
    canImages=true;photoInput.accept="image/jpeg,image/png,image/webp,image/gif";
  }
  photoTab.setAttribute("aria-disabled","false");photoTab.title="";
  render();
}).catch(()=>{});
/* Free photo import: the phone's own text reader, then Paste a list */
const pasteNow=document.createElement("button");pasteNow.className="btn primary";pasteNow.type="button";pasteNow.textContent="Paste the list";pasteNow.hidden=true;
$("photoActions").prepend(pasteNow);
const claudeLink=document.createElement("a");claudeLink.className="btn";claudeLink.href="https://claude.ai/artifact/DiqWPz55QFirtHQqQahZnw";claudeLink.target="_blank";claudeLink.rel="noopener";claudeLink.textContent="Open the Claude version";claudeLink.hidden=true;claudeLink.style.textDecoration="none";claudeLink.style.color="inherit";
pasteNow.after(claudeLink);
pasteNow.addEventListener("click",()=>{pasteNow.hidden=true;openPaste(true);});
$("photoMsg").style.whiteSpace="pre-line";
photoTab.addEventListener("click",e=>{
  if(canImages)return;
  e.stopImmediatePropagation();e.preventDefault();
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  const android=/Android/.test(navigator.userAgent);
  const steps=ios?"1. Open the photo of your list in Photos.\n2. Tap the Live Text button (the little square with lines) at the bottom right.\n3. Tap Copy All.\n4. Come back here and tap Paste the list."
    :android?"1. Open the photo of your list in Google Photos.\n2. Tap Lens, then Text, then Select all, then Copy.\n3. Come back here and tap Paste the list."
    :"1. Open the photo with your phone's text reader (Live Text on iPhone, Google Lens on Android) and copy the text.\n2. Come back here and tap Paste the list.";
  openPaste(false);photoState(false,steps+"\n\nI'll sort everything into sections for you.\n\nMessy handwriting? Open the Claude version, use its Photo of a list, tap Copy list there, then come back and tap Paste the list.","Copy the text from your photo");
  pasteNow.hidden=false;claudeLink.hidden=false;
},true);
if("serviceWorker" in navigator){navigator.serviceWorker.register("/sw.js").catch(()=>{});}
})();
</script>
