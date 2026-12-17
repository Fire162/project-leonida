import {ACESFilmicToneMapping,CanvasTexture,Mesh,MeshBasicMaterial,PerspectiveCamera,PlaneGeometry,Scene,SRGBColorSpace,WebGLRenderer} from "three";
import {createBus,createClock,initialState} from "./core";
import {createWorld} from "./world";
import {createPlayer} from "./player";
import {createInteriors} from "./interiors";
import {createCity} from "./city";
import {createCampaign} from "./campaign-world";
import {createPhone} from "./phone";
import type {Context,System,Weather} from "./contract";
import {bounds,clamp} from "./contract";
import "./style.css";

const get=<T extends HTMLElement>(id:string)=>document.getElementById(id)! as T;
const game=get("game"),canvas=get<HTMLCanvasElement>("viewport"),hud=get("hud"),intro=get("intro"),start=get<HTMLButtonElement>("start"),
  status=get("status"),help=get("help"),touch=get("touch"),chrome=document.querySelector<HTMLElement>(".gamechrome")!;
const bus=createBus();
let phoneOpen=false;
let helpOpen=false;
let loaded=false;
const input={held:new Set<string>(),pressed:new Set<string>(),lookX:0,lookY:0,capture:false};
const state=initialState();
const clock=createClock();
const resetInput=()=>{input.held.clear();input.pressed.clear();input.lookX=0;input.lookY=0;};
const showHelp=(value:boolean)=>{
  helpOpen=value;help.hidden=!value;resetInput();
  if (value&&document.pointerLockElement)document.exitPointerLock();
  if(value)get<HTMLButtonElement>("close-help").focus();else canvas.focus({preventScroll:true});
};
get("help-button").addEventListener("click",()=>showHelp(true));
get("close-help").addEventListener("click",()=>showHelp(false));
help.addEventListener("click",e=>{if(e.target===help)showHelp(false)});
get("fullscreen").addEventListener("click",()=>{
  const request=document.fullscreenElement ? document.exitFullscreen?.() : game.requestFullscreen?.();
  request?.catch(()=>bus.emit("toast","Fullscreen is unavailable in this browser."));
});
bus.on("phone",open=>{phoneOpen=open;resetInput();if(open&&document.pointerLockElement)document.exitPointerLock();touch.hidden=open||!state.playing;});
bus.on("cash",delta=>{if(Number.isFinite(delta))state.cash=clamp(state.cash+delta,0,999999999);});
bus.on("god",()=>{state.god=!state.god;bus.emit("toast",state.god?"Stunt protection enabled":"Stunt protection off");});
bus.on("superjump",()=>{state.superjump=!state.superjump;bus.emit("toast",state.superjump?"Super jump enabled":"Super jump off");});
bus.on("arrive",message=>{state.feed.unshift(message);state.feed.length=Math.min(12,state.feed.length);});
const usable=()=>state.playing&&!phoneOpen&&!helpOpen;
const movement=new Set(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowLeft","ArrowDown","ArrowRight","Space","ShiftLeft","ShiftRight","ControlLeft","ControlRight","KeyF","KeyV","KeyC"]);
const command=(cmd:string)=>{
  if(cmd==="phone")bus.emit("phone",!phoneOpen);
  if(cmd==="switch")bus.emit("switch",undefined);
  if(cmd==="interact")bus.emit("interact",undefined);
  if(cmd==="action")bus.emit("action",undefined);
};
const typing=(x:EventTarget|null)=>x instanceof HTMLElement&&Boolean(x.closest("input,textarea,select,[contenteditable=true]"));
window.addEventListener("keydown",e=>{
  if(e.defaultPrevented||typing(e.target)||e.metaKey||e.altKey||!state.playing)return;
  if(e.code==="Escape"&&helpOpen){showHelp(false);return;}
  if(e.code==="KeyP"&&!e.repeat&&!helpOpen){e.preventDefault();command("phone");return;}
  if(!usable())return;
  if(e.code==="Tab"&&!e.repeat&&e.target===canvas){e.preventDefault();command("switch");return;}
  if(e.code==="KeyE"&&!e.repeat){e.preventDefault();command("interact");return;}
  if(e.code==="KeyQ"&&!e.repeat){e.preventDefault();command("action");return;}
  if(!movement.has(e.code))return;
  if(e.code==="Space"&&e.target instanceof HTMLButtonElement)return;
  e.preventDefault();if(!e.repeat)input.pressed.add(e.code);input.held.add(e.code);
});
window.addEventListener("keyup",e=>input.held.delete(e.code));
window.addEventListener("blur",()=>{resetInput();clock.reset();});
document.addEventListener("visibilitychange",()=>{resetInput();clock.reset();});
document.addEventListener("pointerlockchange",()=>{input.capture=document.pointerLockElement===canvas;});
document.addEventListener("mousemove",e=>{if(usable()&&input.capture){input.lookX+=e.movementX;input.lookY+=e.movementY;}});
let pointer:{id:number;x:number;y:number}|undefined;
canvas.addEventListener("pointerdown",e=>{
  if(!usable()||e.button!==0)return;
  canvas.focus({preventScroll:true});
  if(input.capture)return;
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove",e=>{
  if(!usable()||input.capture||pointer?.id!==e.pointerId)return;
  input.lookX+=e.clientX-pointer.x; input.lookY+=e.clientY-pointer.y;
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
});
for(const type of ["pointerup","pointercancel","lostpointercapture"] as const)canvas.addEventListener(type,e=>{if(pointer?.id===e.pointerId)pointer=undefined;});
canvas.addEventListener("dblclick",()=>{if(usable()&&!window.matchMedia("(pointer:coarse)").matches)canvas.requestPointerLock?.();});
for(const button of touch.querySelectorAll<HTMLButtonElement>("button")){
  const key=button.dataset.key;
  if(key){
    button.addEventListener("pointerdown",e=>{if(!usable())return;e.preventDefault();button.setPointerCapture(e.pointerId);input.held.add(key);input.pressed.add(key);});
    for(const type of ["pointerup","pointercancel","lostpointercapture"] as const)button.addEventListener(type,()=>input.held.delete(key));
  }
  if(button.dataset.command)button.addEventListener("click",()=>{if(usable())command(button.dataset.command!);});
}
start.addEventListener("click",()=>{
  if(!loaded)return;
  state.playing=true;intro.hidden=true;chrome.hidden=false;touch.hidden=false;
  game.dataset.started="true";canvas.focus({preventScroll:true});
  bus.emit("toast","Welcome to the coast. Find Nia at the amber marker.");
});
async function boot(){
  const renderer=new WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"high-performance"});
  renderer.outputColorSpace=SRGBColorSpace;renderer.toneMapping=ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;
  const scene=new Scene();const camera=new PerspectiveCamera(62,1,.08,3300);
  const small=matchMedia("(pointer:coarse)");
  let redraw=true;
  const resize=()=>{const w=window.innerWidth,h=window.innerHeight;renderer.setPixelRatio(Math.min(devicePixelRatio||1,small.matches?1.15:1.45));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();redraw=true;};
  window.addEventListener("resize",resize);resize();
  const ctx:Context={scene,camera,renderer,bus,state,input,canvas,hud};
  const world=await createWorld(ctx);
  Object.assign(state,initialState(world.spawn));
  bus.on("gravity",value=>{if(Number.isFinite(value)&&value>0){state.gravity=clamp(value,.1,45);world.gravity(state.gravity);}});
  bus.on("weather",(w:Weather)=>{if(["sunny","rain","storm","fog"].includes(w))state.weather=w;});
  bus.on("waypoint", p=>{
    if(p===null){state.waypoint=null;return;}
    if([p.x,p.y,p.z].every(Number.isFinite)){
      state.waypoint={x:clamp(p.x,-bounds,bounds),y:p.y,z:clamp(p.z,-bounds,bounds)};
    }
  });
  const systems:System[]=[world,createInteriors(ctx,world),createPlayer(ctx,world),createCity(ctx,world),createCampaign(ctx,world),createPhone(ctx,world)];
  // Contact shading that does not require rendering a second shadow-map pass.
  const shade=document.createElement("canvas");shade.width=shade.height=64;
  const shadeContext=shade.getContext("2d")!;
  const shadeGradient=shadeContext.createRadialGradient(32,32,2,32,32,30);
  shadeGradient.addColorStop(0,"rgba(0,22,30,.78)");shadeGradient.addColorStop(1,"rgba(0,22,30,0)");
  shadeContext.fillStyle=shadeGradient;shadeContext.fillRect(0,0,64,64);
  const contact=new Mesh(new PlaneGeometry(1,1),new MeshBasicMaterial({map:new CanvasTexture(shade),transparent:true,depthWrite:false}));
  contact.rotation.x=-Math.PI/2;contact.visible=false;scene.add(contact);
  // Start page shows the real coastline behind its text, not a baked mockup.
  camera.position.set(world.spawn.x+38,30,world.spawn.z+54);
  camera.lookAt(world.spawn.x-30,6,world.spawn.z-90);
  function advanceFrame(frame:number){
    clock.advance(frame,dt=>{for(const s of systems)s.fixed?.(dt);});
    for(const s of systems)s.update?.(frame);
  }
  let last=performance.now(),first=true;
  const tick=(now:number)=>{
    const frame=Math.min((now-last)/1000,.10);last=now;
    if(state.playing&&!helpOpen&&!document.hidden){
      advanceFrame(frame);
      const pos=state.position,y=state.interior?0:world.ground(pos.x,pos.z);
      contact.position.set(pos.x,y+.022,pos.z);
      const width=state.vehicle?4.6:1.28;
      contact.scale.set(width,state.vehicle?5.9:1.23,1);
      contact.material.opacity=clamp(.72-Math.max(0,pos.y-y)*.12,.08,.72);
      contact.visible=true;
      redraw=true;
    }else if(first){world.update?.(0);first=false;clock.reset();}
    if(redraw&&!document.hidden){renderer.render(scene,camera);redraw=false;}
    input.pressed.clear();input.lookX=0;input.lookY=0;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  if(new URLSearchParams(location.search).get("qa")==="1"){
    Object.defineProperty(window,"leonidaQA",{value:Object.freeze({
      get state(){return structuredClone(state)},
      get district(){return world.district(state.position.x,state.position.z)},
      frame(){renderer.render(scene,camera);return canvas.toDataURL("image/png");},
      // Exercise held keyboard inputs at a fixed step even on software WebGL.
      advanceUntil(axis:"x"|"z",target:number,tolerance=.8){
        if(!state.playing||!Number.isFinite(target)||(axis!=="x"&&axis!=="z"))return;
        const sign=Math.sign(target-state.position[axis]);
        for(let i=0;i<600&&(target-state.position[axis])*sign>clamp(tolerance,.1,1);i++)advanceFrame(1/60);
      },
    })});
  }
  loaded=true;start.disabled=false;start.textContent="Enter the coast  →";status.textContent="Ready to play. Drag to look around, or double-click the world to capture the mouse.";
  game.dataset.ready="true";
}
void boot().catch(error=>{
  console.error(error);status.textContent="The 3D renderer couldn’t start. Try a browser with WebGL enabled.";
  start.textContent="3D unavailable";game.dataset.ready="error";
});
