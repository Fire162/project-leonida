import * as T from "three";
import {distance,type Actor,type Context,type System,type Vec,type World,type Plot} from "./contract";
import {buildMarinaLoft,homeBlocked,homeId,homeSpots} from "./interiors/home";
import {facade,room,stationX,signalNames,signalColors,disposeInteriors} from "./interiors/props";

const missions=[
  "Tune the gallery’s calibration lights",
  "Re-sync the studio’s display panels",
  "Calibrate the location’s color beacons",
  "Clear the arcade’s color trial",
];
const actionDistance=2.2;
type Site={plot:Plot; bay:Vec; door:Vec; front:ReturnType<typeof facade>; chamber:ReturnType<typeof room>|null;
  sequence:readonly number[];progress:number;paid:boolean;misses:number;reward:number};

export const roomBay=(i:number):Vec=>({x:2300+96*i,y:0,z:2300});
export function signalOrder(id:string):readonly number[]{
  let sum=17;
  for(let i=0;i<id.length;i++)sum=(sum*31+id.charCodeAt(i))>>>0;
  return [[0,1,2],[1,0,2],[2,0,1],[0,2,1],[2,1,0],[1,2,0]][sum%6];
}
const point=(p:Vec,x=0,z=0):Vec=>({x:p.x+x,y:p.y,z:p.z+z});

export function createInteriors(ctx:Context,world:World):System {
  const group=new T.Group();group.name="Leonida • open interiors";
  ctx.scene.add(group);
  const locs:Site[]=world.plots.map((plot,index)=>{
    const y=world.ground(plot.x,plot.z),front=facade(plot,y,index);
    group.add(front.root);
    return {plot,front,bay:roomBay(index),door:{x:plot.x,y,z:plot.z},chamber:null,
      sequence:signalOrder(plot.id),progress:0,paid:false,misses:0,reward:plot.style==="villa"?450:plot.style==="safehouse"?240:320};
  });
  const baseActors:Actor[]=locs.map(l=>({id:"interior:"+l.plot.id,name:l.plot.name,position:l.door,kind:"poi",color:"#60dec1"}));
  let active:Site|null=null,previousMission=ctx.state.mission||"Explore the coast · E at a marked location";
  let elapsed=0, nextUpdate=0, lastMarkerSite:Site|null|undefined;
  const emit=ctx.bus.emit.bind(ctx.bus);
  let home:ReturnType<typeof buildMarinaLoft>|null=null, lampOn=true;
  const hasHome=(s:Site|null)=>s?.plot.id===homeId;
  const previousBlock=world.interiorBlocked;
  world.interiorBlocked=(x,z,r)=>{
    const s=active;
    if(!s||!hasHome(s))return previousBlock?.(x,z,r)??false;
    return homeBlocked(x-s.bay.x,z-s.bay.z,r);
  };
  const placeAt=(p:Vec,v:{x:number;z:number})=>point(p,v.x,v.z);
  const reach=(a:Vec,b:Vec,r:number)=>Math.abs(a.y-b.y)<1.2&&distance(a,b)<=r;
  function fadeRoom(){
    if(typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    ctx.canvas?.animate?.([{opacity:.25},{opacity:1}],{duration:250,easing:"ease-out"});
  }

  function replaceMarkers(){
    if(lastMarkerSite===active)return;
    lastMarkerSite=active;
    const base=ctx.state.actors.filter(a=>!a.id.startsWith("interior:"));
    const owned:Actor[]=active&&hasHome(active)?([["Front door",homeSpots.door],["Reading lamp",homeSpots.lamp],["Bed",homeSpots.bed]] as const).map(([name,pos],i)=>{
      return {id:"interior:loft:"+i,name,position:placeAt(active!.bay,pos),kind:"poi",color:"#f0cfa0"};
    }):active?[
      {id:"interior:exit",name:"Street exit",position:point(active.bay,0,5.8),kind:"poi",color:"#d4e9ea"},
      ...stationX.map((x,i):Actor=>({id:"interior:signal:"+i,name:signalNames[i],position:point(active!.bay,x,-4.9),
        kind:"poi",color:"#"+signalColors[i].toString(16).padStart(6,"0")})),
    ]:baseActors;
    ctx.state.actors=[...base,...owned];
  }
  function wayOut(s:Site):Vec{
    const a=s.plot.rotation??0;
    const x=s.door.x+Math.sin(a)*2.5, z=s.door.z+Math.cos(a)*2.5;
    return {x,y:world.ground(x,z)+.04,z};
  }
  function enter(s:Site){
    if(active||ctx.state.vehicle||ctx.state.switching)return;
    active=s;s.misses=0;
    if(hasHome(s)){
      home??=buildMarinaLoft(s.bay);group.add(home.g);home.g.visible=true;home.setLamp(lampOn);
      ctx.state.interior=s.plot.id;replaceMarkers();fadeRoom();
      emit("teleport",placeAt(s.bay,homeSpots.entry));emit("arrive",s.plot.name);
      emit("toast","Marina Loft · You're home.");
      updateMission();return;
    }
    if(!s.chamber){s.chamber=room(s.plot,s.bay.x,s.bay.z);group.add(s.chamber.g);}
    s.chamber.g.visible=true;
    ctx.state.interior=s.plot.id;
    replaceMarkers();
    emit("teleport",point(s.bay));emit("arrive",s.plot.name);emit("toast","Inside "+s.plot.name+" · bring the beacons into sync");
    updateMission();
  }
  function exit(teleport:boolean){
    if(!active)return;
    const from=active;
    if(hasHome(from)){if(home)home.g.visible=false;if(teleport)fadeRoom();}
    else if(from.chamber)from.chamber.g.visible=false;
    active=null;
    ctx.state.interior=null;
    replaceMarkers();
    if(teleport){emit("teleport",wayOut(from));emit("arrive",world.district(from.door.x,from.door.z));}
    ctx.state.mission=previousMission;
  }
  function nearby(range=4){
    let found:Site|undefined,best=range;
    for(const s of locs){
      const d=distance(s.door,ctx.state.position);
      if(d<best&&Math.abs(s.door.y-ctx.state.position.y)<3.1){found=s;best=d;}
    }
    return found;
  }
  function updateMission(){
    const p=ctx.state.position;
    if(!active){
      const s=nearby();
      ctx.state.mission=!ctx.state.vehicle&&s?("E · Enter "+s.plot.name):previousMission;
      return;
    }
    const s=active,z=p.z-s.bay.z;
    if(hasHome(s)){
      const hint=reach(p,placeAt(s.bay,homeSpots.door),1.8)?"E · Leave Marina Loft":
        reach(p,placeAt(s.bay,homeSpots.lamp),1.55)?"E · Turn reading lamp "+(lampOn?"off":"on"):
        reach(p,placeAt(s.bay,homeSpots.bed),1.55)?"E · Rest on the bed":"Marina Loft · Explore your home";
      ctx.state.mission=hint;return;
    }
    if(z>3&&Math.abs(p.x-s.bay.x)<2.8) {
      ctx.state.mission="E · Leave "+s.plot.name+" · exit arch";
      return;
    }
    if(s.paid){ctx.state.mission="Job delivered · Exit via the glowing arch";return;}
    if(s.progress===3){ctx.state.mission="Collect the glowing studio token with E";return;}
    ctx.state.mission=missions[locs.indexOf(s)%missions.length]+" · E at "+signalNames[s.sequence[s.progress]]+" ("+(s.progress+1)+"/3)";
  }
  function interact(){
    if(!ctx.state.playing||ctx.state.switching||ctx.state.vehicle)return;
    if(!active){
      const next=nearby();
      if(next){
        if(ctx.state.mission&&!ctx.state.mission.startsWith("E · Enter"))previousMission=ctx.state.mission;
        enter(next);
      }
      return;
    }
    const s=active,p=ctx.state.position;
    if(hasHome(s)){
      if(reach(p,placeAt(s.bay,homeSpots.door),1.8)){exit(true);return;}
      if(reach(p,placeAt(s.bay,homeSpots.lamp),1.55)){
        lampOn=!lampOn;home?.setLamp(lampOn);emit("toast","Reading lamp "+(lampOn?"on":"off"));
      }else if(reach(p,placeAt(s.bay,homeSpots.bed),1.55)){
        ctx.state.health=100;ctx.state.stamina=100;emit("toast","Rested · Health and stamina restored.");
      }
      updateMission();return;
    }
    if(distance(p,point(s.bay,0,5.8))<2.9){exit(true);return;}
    if(s.paid)return;
    if(s.progress>=3) {
      if(distance(p,point(s.bay,0,-1.62))<actionDistance){
        s.paid=true;s.chamber!.prize.visible=false;
        emit("cash",s.reward);
        emit("toast",s.plot.name+" contract delivered · +$"+s.reward);
        updateMission();
      }
      return;
    }
    const pressed=stationX.findIndex(x=>distance(p,point(s.bay,x,-4.9))<actionDistance);
    if(pressed===-1)return;
    if(pressed===s.sequence[s.progress]){
      s.progress++;
      emit("toast",s.progress===3?"Signal complete · collect the studio token":signalNames[pressed]+" beacon in sync");
    }else {
      s.misses++;s.progress=0;
      emit("toast","Out of order. Follow the color shown in the contract.");
      if(s.misses===2)emit("alert",{amount:1,message:"Arcade signal challenge triggered; head back to the promenade to continue.",position:s.door});
    }
    updateMission();
  }
  const cleanup=[ctx.bus.on("interact",interact),ctx.bus.on("respawn",()=>exit(false))];
  replaceMarkers();
  return {
    update(dt){
      elapsed+=dt;nextUpdate-=dt;
      if(nextUpdate<=0){
        nextUpdate=.16;
        for(const s of locs){
          s.front.root.visible=!active&&distance(s.door,ctx.state.position)<280;
          s.front.markerRoot.visible=s.front.root.visible&&distance(s.door,ctx.state.position)<58;
        }
        updateMission();
      }
      if(active?.chamber){
        const s=active,c=s.chamber!;
        c.prize.visible=!s.paid&&s.progress===3;
        c.gem.rotation.y+=dt*1.5;c.gem.position.y=1.16+.11*Math.sin(elapsed*3.5);
        c.signals.forEach((o,i)=>{
          const selected=s.progress<3&&i===s.sequence[s.progress];
          const completed=s.sequence.slice(0,s.progress).includes(i);
          const multiplier=selected?1+.20*Math.sin(elapsed*5):completed?.86:.74;
          o.rotation.y+=dt*(selected?1.5:.38);o.scale.set(.33*multiplier,.42*multiplier,.33*multiplier);
        });
      }
    },
    dispose(){
      cleanup.forEach(fn=>fn());
      ctx.state.actors=ctx.state.actors.filter(a=>!a.id.startsWith("interior:"));
      world.interiorBlocked=previousBlock;home?.dispose();
      disposeInteriors(group);group.removeFromParent();
    },
  };
}
