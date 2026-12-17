import type { Context, System, Weather, World } from "./contract";
import { bounds, clamp } from "./contract";
import { CHEATS,findCheat } from "./phone/cheats";
import { createAudio } from "./phone/audio";
import { drawMap,viewFor,worldAt } from "./phone/map";
import "./phone.css";

const icons:Record<string,string>={map:"◎",journal:"≋",bank:"＄",switch:"⇄",dial:"⋮",settings:"◌"};
const weatherLabels:Record<Weather,string>={sunny:"Clear",rain:"Rain",storm:"Storm",fog:"Fog"};
const compactMoney=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0});
const formatCash=(v:number)=>compactMoney.format(Number.isFinite(v)?v:0);
export function createPhone(ctx:Context,world:World):System {
 const {state,bus}=ctx;
 const root=document.createElement("div");root.className="ln-hud";root.dataset.testid="leonida-hud";root.hidden=true;
 root.innerHTML=`
  <section class="ln-tag" aria-label="Current district">
   <p><span class="ln-live-dot"></span> LEONIDA / FREE ROAM</p><strong data-hud="district">Coastal City</strong>
   <span class="ln-tag-sub" data-hud="district-time"></span>
  </section>
  <section class="ln-status" aria-label="Player status">
   <div class="ln-status-top"><div><small>ACTIVE CHARACTER</small><strong data-hud="character"></strong></div><span data-hud="cash"></span></div>
   <div class="ln-bars"><span>HP</span><meter data-meter="hp" min="0" max="100" value="100" aria-label="Health"></meter>
    <span>STA</span><meter data-meter="stamina" min="0" max="100" value="100" aria-label="Stamina"></meter></div>
   <div class="ln-heat"><span data-hud="wanted" aria-label="Patrol stars"></span><span data-hud="heat-label"></span></div>
   <p class="ln-status-foot"><span data-hud="speed"></span><span data-hud="gravity"></span></p>
  </section>
  <section class="ln-nav" aria-label="Navigation">
   <div class="ln-mini-wrap"><canvas class="ln-mini" aria-label="World minimap" data-testid="minimap"></canvas><span class="ln-mini-border"></span></div>
   <div class="ln-nav-actions"><button type="button" data-action="open" aria-label="Open phone"><span>▤</span> Phone <kbd>P</kbd></button>
   <div class="ln-way-readout" data-hud="waypoint" hidden></div></div>
  </section>
  <aside class="ln-contract" data-hud="contract" hidden><small data-hud="contract-title"></small><strong data-hud="contract-prompt"></strong></aside>
  <section class="ln-objective" aria-label="Current objective"><span class="ln-objective-icon">↗</span><div><b>OBJECTIVE</b><span data-hud="mission"></span></div></section>
  <div data-hud="toast" class="ln-toast" role="status" aria-live="polite" hidden></div>
  <div data-hud="backdrop" class="ln-backdrop" hidden></div>
  <section class="ln-phone" data-testid="phone" aria-label="Leonida phone" role="dialog" aria-modal="true" tabindex="-1" hidden>
    <div class="ln-phone-top"><div><b>LEONIDA</b><small> COASTAL NETWORK</small></div><button data-action="close" aria-label="Close phone" type="button">×</button></div>
    <div class="ln-phone-status"><small data-hud="clock"></small><span aria-hidden="true">● ◒ ▰</span></div>
    <nav class="ln-apps" aria-label="Phone apps">
     ${Object.entries({map:"Map",journal:"Journal",bank:"Wallet",switch:"Crew",dial:"Dialer",settings:"Settings"}).map(([key,label])=>`<button type="button" data-app="${key}" aria-pressed="${key==="map"}"><span aria-hidden="true">${icons[key]}</span>${label}</button>`).join("")}
    </nav>
    <div class="ln-app-view">
     <section data-page="map"><h2>Navigation</h2><p>Tap the map or a location to set a waypoint.</p><canvas class="ln-big-map" tabindex="0" aria-label="Navigation map. Use location buttons below as keyboard alternatives." data-testid="phone-map"></canvas>
      <div class="ln-actions"><button data-action="wide">Island view</button><button data-action="clear-waypoint">Clear pin</button></div><div class="ln-locations"></div></section>
     <section data-page="journal" hidden><h2>City journal</h2><p class="ln-current-job" data-hud="phone-mission"></p><ol class="ln-feed"></ol></section>
     <section data-page="bank" hidden><h2>Wallet</h2><p class="ln-bank-amount" data-hud="bank"></p><p>Shared by both characters. Complete objectives to earn more.</p></section>
     <section data-page="switch" hidden><h2>Your crew</h2><p>Swap characters without losing your progress.</p><div class="ln-crew"></div><button class="ln-primary" data-action="switch">Switch character</button></section>
     <section data-page="dial" hidden><h2>Arcade dialer</h2><form class="ln-dial-form" autocomplete="off"><label for="leonida-code">Code or keyword</label><input id="leonida-code" type="text" maxlength="24" placeholder="#6666#" autocomplete="off" spellcheck="false" data-testid="cheat-code"><button class="ln-primary" type="submit" data-testid="submit-cheat">Run code</button></form>
      <div class="ln-pad"></div><details class="ln-codebook"><summary>Arcade codebook</summary><ul></ul></details>
     </section>
     <section data-page="settings" hidden><h2>Island settings</h2><p>Change the island conditions or turn on synthetic engine sounds.</p>
      <div class="ln-actions ln-weather">${Object.entries(weatherLabels).map(([k,v])=>`<button type="button" data-weather="${k}">${v}</button>`).join("")}</div>
      <div class="ln-actions"><button data-action="audio" aria-pressed="false">Sound: off</button><button data-action="radio">Radio: off</button><button data-action="photo">Take screenshot</button></div>
      <p class="ln-hint">Keyboard codes work only while the game canvas is focused. Use the dialer on touch devices.</p>
     </section>
    </div>
  </section>`;
 ctx.hud.append(root);
 const d=<T extends HTMLElement=HTMLElement>(sel:string)=>root.querySelector<T>(sel)!;
 const hud=(k:string)=>d('[data-hud="'+k+'"]');
 const mini=d<HTMLCanvasElement>(".ln-mini"), big=d<HTMLCanvasElement>(".ln-big-map");
 const phone=d<HTMLElement>(".ln-phone"),backdrop=hud("backdrop"),toast=hud("toast");
 const input=d<HTMLInputElement>(".ln-dial-form input");
 const audio=createAudio();
 let active="map",open=false,wide=false,priorFocus:HTMLElement|null=null,time=0,last=0,typed="",typedAt=0,timer=0,previousFeed="";
 const cleanups:(()=>void)[]=[];
 const set=(node:HTMLElement,value:string)=>{if(node.textContent!==value)node.textContent=value;};
 function pushToast(message:string){
   clearTimeout(timer);
   toast.hidden=false;set(toast,message);audio.ping();
   timer=window.setTimeout(()=>{toast.hidden=true;},2800);
 }
 function app(name:string){
   active=name;
   root.querySelectorAll<HTMLElement>("[data-page]").forEach(n=>{n.hidden=n.dataset.page!==name;});
   root.querySelectorAll<HTMLElement>("[data-app]").forEach(n=>n.setAttribute("aria-pressed",String(n.dataset.app===name)));
   d(".ln-app-view").scrollTop=0;
   if(name==="map")drawMap(big,state,world,true,wide);
 }
 function toggle(show:boolean){
   if(show===open)return;
   if(show&&!state.playing)return;
   open=show;
   phone.hidden=!show;backdrop.hidden=!show;
   if(show){
     priorFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
     ctx.input.held.clear();ctx.input.pressed.clear();typed="";
     app(active);phone.focus({preventScroll:true});
   }else{
     const focused=priorFocus&&root.contains(priorFocus)&&!phone.contains(priorFocus)?priorFocus:ctx.canvas;
     focused.focus({preventScroll:true});priorFocus=null;
   }
 }
 const listen=<K extends keyof import("./contract").Events>(key:K,fn:(data:import("./contract").Events[K])=>void)=>{
   cleanups.push(bus.on(key,fn));
 };
 listen("phone",toggle);
 listen("toast",pushToast);
 const dialFeedback=document.createElement("p");dialFeedback.className="ln-dial-feedback";dialFeedback.setAttribute("aria-live","polite");
 d(".ln-dial-form").after(dialFeedback);
 function cheat(raw:string){
   const found=findCheat(raw);
   if(!found){set(dialFeedback,"Unknown code. Open the codebook to see available effects.");return false;}
   found.apply(bus);set(dialFeedback,found.title);bus.emit("toast",found.title);return true;
 }
 const codebook=d(".ln-codebook ul");
 for(const item of CHEATS){
   const li=document.createElement("li"),button=document.createElement("button");
   button.type="button";button.textContent=item.code+" · "+item.title;
   button.addEventListener("click",()=>{input.value=item.code;input.focus();});
   li.append(button);codebook.append(li);
 }
 for(const symbol of ["1","2","3","4","5","6","7","8","9","*","0","#"]){
   const key=document.createElement("button");key.type="button";key.textContent=symbol;
   key.setAttribute("aria-label","Dial "+symbol);key.addEventListener("click",()=>{input.value=(input.value+symbol).slice(0,24);});
   d(".ln-pad").append(key);
 }
 const del=document.createElement("button");del.type="button";del.textContent="⌫";del.setAttribute("aria-label","Delete last digit");del.addEventListener("click",()=>{input.value=input.value.slice(0,-1);});d(".ln-pad").append(del);
 const loc=d(".ln-locations");
 for(const p of world.plots.slice(0,20)){
   const button=document.createElement("button");button.type="button";button.textContent=p.name;button.title="Set waypoint to "+p.name;
   button.addEventListener("click",()=>{bus.emit("waypoint",{x:p.x,y:world.ground(p.x,p.z),z:p.z});bus.emit("toast","Waypoint · "+p.name);drawMap(big,state,world,true,wide);});
   loc.append(button);
 }
 d(".ln-dial-form").addEventListener("submit",e=>{e.preventDefault();if(cheat(input.value))input.value="";});
 big.addEventListener("click",e=>{
   const p=worldAt(big,e,viewFor(state,true,wide));
   p.x=clamp(p.x,-bounds+4,bounds-4);p.z=clamp(p.z,-bounds+4,bounds-4);p.y=world.ground(p.x,p.z);
   bus.emit("waypoint",p);bus.emit("toast","Custom waypoint set");drawMap(big,state,world,true,wide);
 });
 root.addEventListener("click",e=>{
   const target=e.target instanceof Element?e.target.closest<HTMLButtonElement>("button"):null;
   if(!target)return;
   const {app:name,action,weather}=target.dataset;
   if(name){app(name);return;}
   if(weather&&Object.hasOwn(weatherLabels,weather)){bus.emit("weather",weather as Weather);return;}
   switch(action){
    case "open":bus.emit("phone",true);break;
    case "close":bus.emit("phone",false);break;
    case "switch":bus.emit("switch",undefined);bus.emit("phone",false);break;
    case "wide":wide=!wide;set(target,wide?"District view":"Island view");drawMap(big,state,world,true,wide);break;
    case "clear-waypoint":bus.emit("waypoint",null);drawMap(big,state,world,true,wide);break;
    case "audio":{const on=audio.toggle();set(target,on?"Sound: on":"Sound: off");target.setAttribute("aria-pressed",String(on));break;}
    case "radio":{set(target,"Radio: "+audio.cycle());break;}
    case "photo":{
      try{
        ctx.renderer.render(ctx.scene,ctx.camera);
        const el=document.createElement("a");el.download="leonida-postcard.png";el.href=ctx.canvas.toDataURL("image/png");el.click();
        bus.emit("toast","Postcard saved");
      }catch{bus.emit("toast","This browser couldn't save the postcard");}
      break;
    }
   }
 });
 backdrop.addEventListener("click",()=>bus.emit("phone",false));
 phone.addEventListener("keydown",e=>{
   if(e.key!=="Tab")return;
   const controls=[...phone.querySelectorAll<HTMLElement>("button:not([disabled]), input, summary, [tabindex='0']")].filter(el=>el.getClientRects().length);
   if(!controls.length)return;
   const first=controls[0],end=controls[controls.length-1];
   if(e.shiftKey&&(document.activeElement===first||document.activeElement===phone)){e.preventDefault();end.focus();}
   else if(!e.shiftKey&&document.activeElement===end){e.preventDefault();first.focus();}
 });
 function keyCheat(e:KeyboardEvent){
   if(open&&e.key==="Escape"){e.preventDefault();bus.emit("phone",false);return;}
   if(open||!state.playing||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
   const active=document.activeElement;
   if(active!==ctx.canvas&&document.pointerLockElement!==ctx.canvas){typed="";return;}
   if(e.target instanceof Element&&e.target.closest("input,textarea,select,[contenteditable=true]"))return;
   if(!/^[a-z]$/i.test(e.key))return;
   const now=performance.now();
   if(now-typedAt>900)typed="";typedAt=now;
   const key=e.key.toUpperCase(), prefix=typed+key;
   if(typed&&CHEATS.some(c=>c.text.startsWith(prefix))){
     // Do not let P/E/F in an actively typed code open another system.
     if(!["W","A","S","D"].includes(key))e.preventDefault();
     typed=prefix;
   }else typed=CHEATS.some(c=>c.text.startsWith(key))?key:"";
   const found=CHEATS.find(c=>typed===c.text);
   if(found){e.preventDefault();typed="";cheat(found.text);}
 }
 addEventListener("keydown",keyCheat,true);
 const crewNodes=state.characters.map((ch,i)=>{
   const row=document.createElement("div");row.className="ln-character";
   const title=document.createElement("strong"),label=document.createElement("span");
   title.textContent=ch.name;row.append(title,label);d(".ln-crew").append(row);
   return {row,label,i};
 });
 const stars=hud("wanted");
 function update(dt:number){
   root.hidden=!state.playing;
   audio.update(state);
   if(!state.playing)return;
   time+=dt;if(time-last<.075)return;last=time;
   const district=state.interior?(world.plots.find(plot=>plot.id===state.interior)?.name??"Indoors"):world.district(state.position.x,state.position.z);
   const minute=Math.floor(((state.time%1440)+1440)%1440), hourText=String(Math.floor(minute/60)).padStart(2,"0")+":"+String(minute%60).padStart(2,"0");
   set(hud("district"),district);set(hud("district-time"),weatherLabels[state.weather]+" · "+hourText);
   set(hud("clock"),hourText);set(hud("character"),state.characters[state.active].name);
   set(hud("cash"),formatCash(state.cash));set(hud("bank"),formatCash(state.cash));
   const contract=state.contract;
   hud("contract").hidden=!contract||!!state.interior||!phone.hidden;
   if(contract){
     set(hud("contract-title"),contract.title.toUpperCase()+" · "+contract.progress+(contract.seconds!==null?" · "+contract.seconds+"s":""));
     set(hud("contract-prompt"),contract.prompt);
   }
   set(hud("mission"),state.mission||"Explore the waterfront");
   set(hud("phone-mission"),contract&&!state.interior?contract.title+" · "+contract.prompt:state.mission||"Explore the waterfront");
   const heat=Number.isFinite(state.wanted)?Math.round(clamp(state.wanted,0,5)):0;
   set(stars,"★".repeat(heat)+"☆".repeat(5-heat));stars.dataset.heat=String(heat);stars.setAttribute("aria-label",heat+" of 5 patrol stars");
   set(hud("heat-label"),heat?"Arcade patrol":"Free roam");
   const health=d<HTMLMeterElement>('[data-meter="hp"]'),stamina=d<HTMLMeterElement>('[data-meter="stamina"]');
   health.value=state.health;stamina.value=state.stamina;
   set(hud("speed"),state.vehicle?Math.round(Math.abs(state.speed)*3.6)+" km/h":"ON FOOT");
   set(hud("gravity"),state.gravity.toFixed(2)+" m/s²");
   const waypoint=hud("waypoint");waypoint.hidden=!state.waypoint;
   if(state.waypoint)set(waypoint,Math.round(Math.hypot(state.position.x-state.waypoint.x,state.position.z-state.waypoint.z))+" m to pin");
   drawMap(mini,state,world,false);
   if(open&&active==="map")drawMap(big,state,world,true,wide);
   if(open&&active==="switch")for(const {row,label,i} of crewNodes){row.classList.toggle("active",i===state.active);set(label,i===state.active?"Active":"Available");}
   if(open&&active==="settings")root.querySelectorAll<HTMLElement>("[data-weather]").forEach(n=>n.setAttribute("aria-pressed",String(n.dataset.weather===state.weather)));
   if(open&&active==="journal"){
      const feed=state.feed.slice(0,10);
      const next=feed.join("\u0000");
      if(next!==previousFeed||!d(".ln-feed").childElementCount){
        previousFeed=next;
        const rows=(feed.length?feed:["No city updates yet."]).map(item=>{const li=document.createElement("li");li.textContent=item;return li;});
        d(".ln-feed").replaceChildren(...rows);
      }
   }
 }
 return {update,dispose(){for(const off of cleanups)off();clearTimeout(timer);removeEventListener("keydown",keyCheat,true);audio.dispose();root.remove();}};
}
