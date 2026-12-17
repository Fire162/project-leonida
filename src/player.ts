import * as T from "three";
import {homeId} from "./interiors/home";
import {bounds,clamp,copy,distance,type Context,type System,type Vec,type VehicleKind,type World} from "./contract";
import {personModel,vehicleModel,type VehicleArt} from "./player/models";

const waterline=-1.25;
const isWater=(floor:number)=>floor<waterline-.12;
const normAngle=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const blend=(x:number,y:number,k:number,dt:number)=>T.MathUtils.lerp(x,y,1-Math.exp(-k*dt));
const steer=(x:number,y:number,k:number,dt:number)=>x+normAngle(y-x)*(1-Math.exp(-k*dt));
const v3=(p:Vec)=>new T.Vector3(p.x,p.y,p.z);
const keys=(held:Set<string>, ...list:string[])=>list.some(k=>held.has(k));
const names:Record<VehicleKind,string>={sports:"Sunset GT",patrol:"Harbor Patrol",bike:"Comet Bike",helicopter:"Cloud Hopper",boat:"Lagoon Runner"};
type Vehicle=VehicleArt & {id:string;kind:VehicleKind;p:Vec;yaw:number;speed:number;vy:number};

export function createPlayer(ctx:Context,world:World):System{
 const {state:s,input,scene,bus,camera}=ctx;
 const people=[personModel(0),personModel(1)] as const;people.forEach(a=>scene.add(a.mesh));
 const position=s.position;
 let inside:Vec|null=null, driving:Vehicle|null=null, serial=0, vy=0,lastFall=0,walkSpeed=0, walkPhase=0;
 let yaw=s.heading,pitch=.33, first=false, priorHomeView=false, atHome=false, jumpQueued=false, boxed=0, boardLatch=0, switchTimer=-1,switchStarted=0;
 let switchSource=v3(position),switchCamera=camera.position.clone(), focus=v3(position).add(new T.Vector3(0,1,0));
 const vehicles:Vehicle[]=[];
 const spot=new T.Vector3(),aim=new T.Vector3(),target=new T.Vector3(),look=new T.Vector3();
 const effectGeometry=new T.TorusGeometry(.73,.037,7,31);
 const rings=Array.from({length:6},()=>{
   const mesh=new T.Mesh(effectGeometry,new T.MeshBasicMaterial({color:0xffc879,transparent:true,opacity:0,depthWrite:false}));
   mesh.rotation.x=-Math.PI/2;mesh.visible=false;scene.add(mesh);return {mesh,life:0};
 });
 const lifts=Array.from({length:2},()=>({vx:0,vz:0}));
 const grounded=()=>position.y<=ground(position.x,position.z)+.045;
 function ground(x:number,z:number):number{return inside?inside.y:world.ground(x,z);}
 function open(x:number,z:number,r:number):boolean{
   if(inside&&atHome)return !world.interiorBlocked?.(x,z,r);
   if(inside)return Math.abs(x-inside.x)<=7.45-r&&Math.abs(z-inside.z)<=7.45-r;
   return Math.abs(x)<bounds-r&&Math.abs(z)<bounds-r&&!world.blocked(x,z,r);
 }
 function move(dx:number,dz:number,r:number,fly=false):boolean{
   if(fly){
     const x=clamp(position.x+dx,-bounds+r,bounds-r),z=clamp(position.z+dz,-bounds+r,bounds-r);
     position.x=x;position.z=z;return true;
   }
   // Axis separation means a wall blocks normal velocity without freezing tangential motion.
   let a=false;
   if(dx&&open(position.x+dx,position.z,r)){position.x+=dx;a=true;}
   if(dz&&open(position.x,position.z+dz,r)){position.z+=dz;a=true;}
   return a;
 }
 function save(){
   const a=s.characters[s.active];
   a.position=copy(position);a.heading=s.heading;a.health=s.health;a.stamina=s.stamina;
 }
 function place(p:Vec,heading?:number){
   position.x=p.x;position.y=p.y;position.z=p.z;
   if(heading!==undefined){s.heading=heading;yaw=heading;}
   walkSpeed=0;vy=0;lastFall=0;boxed=0;s.speed=0;
 }
 function snapView(){
   const range=inside?3.2:5.6,lift=inside?2.45:3.1;
   focus.copy(v3(position)).add(new T.Vector3(0,1.15,0));
   if(first)camera.position.set(position.x-Math.sin(yaw)*.13,position.y+1.58,position.z-Math.cos(yaw)*.13);
   else camera.position.set(position.x+Math.sin(yaw)*range,position.y+lift,position.z+Math.cos(yaw)*range);
   if(first)camera.lookAt(position.x-Math.sin(yaw)*6,position.y+1.58,position.z-Math.cos(yaw)*6);
   else camera.lookAt(focus);
 }
 function changeRide(v:Vehicle|null){
   driving=v;s.vehicle=v?.kind??null;
   if(!v){s.speed=0;walkSpeed=0;}
 }
 function spawnVehicle(kind:VehicleKind, silent=false):Vehicle|null{
   if(inside){if(!silent)bus.emit("toast","Go outside before calling a ride.");return null;}
   const r=kind==="helicopter"?1.7:kind==="boat"?1.5:1.22;
   const rawGround=(x:number,z:number)=>world.ground(x,z);
   let x=position.x,z=position.z,found=false;
   for(const d of kind==="boat"?[5.2,8.5,12,16,22,32,45,64,90]:[5.2,8.5,12,16,22,32]){
     const turns=silent?[-Math.PI/3,Math.PI/3,-Math.PI/2,Math.PI/2,0,Math.PI]:[0,Math.PI/2,-Math.PI/2,Math.PI/4,-Math.PI/4,Math.PI,Math.PI*.7,-Math.PI*.7];
     for(const spin of turns){
       const theta=s.heading+spin;
       const xx=position.x-Math.sin(theta)*d,zz=position.z-Math.cos(theta)*d;
       const water=isWater(rawGround(xx,zz));
       if((kind==="boat")!==water)continue;
       if(open(xx,zz,r)&&!vehicles.some(v=>Math.hypot(v.p.x-xx,v.p.z-zz)<3)){
         x=xx;z=zz;found=true;break;
       }
     }
     if(found)break;
   }
   if(!found){if(!silent)bus.emit("toast",kind==="boat"?"Call the boat closer to the coast.":"There isn't room to park a new ride here.");return null;}
   if(vehicles.length>=15){
      const i=vehicles.findIndex(v=>v!==driving);
      if(i>=0){const [old]=vehicles.splice(i,1);scene.remove(old.mesh);s.actors=s.actors.filter(a=>a.id!==old.id);}
   }
   const art=vehicleModel(kind);
   const item:Vehicle={...art,id:"player-ride-"+(++serial),kind,p:{x,y:kind==="boat"?waterline+.06:rawGround(x,z),z},yaw:s.heading,speed:0,vy:0};
   item.mesh.position.copy(v3(item.p));item.mesh.rotation.y=item.yaw;scene.add(item.mesh);vehicles.push(item);
   if(!silent)bus.emit("toast",names[kind]+" is ready. Press F nearby to board.");
   return item;
 }
 function board(){
   if(s.switching||inside)return;
   if(driving){
     const v=driving;
     if(v.kind==="helicopter"&&position.y-world.ground(position.x,position.z)>2){bus.emit("toast","Land before stepping out.");return;}
     const y=v.kind==="boat"?waterline-.35:world.ground(position.x,position.z);
     const tries=[Math.PI/2,-Math.PI/2,Math.PI,0];
     for(const a of tries){
       const x=position.x+Math.sin(v.yaw+a)*2.4,z=position.z+Math.cos(v.yaw+a)*2.4;
       if(open(x,z,.34)){
         v.speed=0;changeRide(null);place({x,y:Math.max(y,world.ground(x,z)),z},v.yaw);
         bus.emit("toast","On foot");return;
       }
     }
     bus.emit("toast","Stop in a clear space to get out.");return;
   }
   const close=vehicles.filter(v=>Math.abs(v.p.y-position.y)<2.7).sort((a,b)=>distance(a.p,position)-distance(b.p,position))[0];
   if(!close||distance(close.p,position)>5.7){bus.emit("toast","Walk up to one of your parked rides.");return;}
   changeRide(close);place(close.p,close.yaw);
   bus.emit("toast",close.kind==="helicopter"?"Shift to climb · Ctrl to descend":names[close.kind]+" · Space to brake");
 }
 function swap(){
   if(!s.playing||s.switching)return;
   if(s.interior){bus.emit("toast","Exit the location before switching.");return;}
   save();if(driving){driving.speed=0;changeRide(null);}
   switchSource=v3(position);switchCamera.copy(camera.position);
   s.active=s.active===0?1:0;const next=s.characters[s.active];
   place(next.position,next.heading);s.health=next.health;s.stamina=next.stamina;s.switching=true;switchTimer=0;switchStarted=performance.now();
   bus.emit("toast","Now exploring as "+next.name);
 }
 const unsub=[
   bus.on("spawn",kind=>{spawnVehicle(kind)}),
   bus.on("switch",()=>swap()),
   bus.on("teleport",p=>{if(driving){driving.speed=0;changeRide(null);}const entering=s.interior===homeId;
     if(entering&&!atHome){priorHomeView=first;first=true;pitch=.26;}
     if(!entering&&atHome)first=priorHomeView;
     atHome=entering;inside=s.interior?copy(p):null;place(p,entering?0:undefined);
     lifts[s.active].vx=0;lifts[s.active].vz=0;
     snapView();}),
   bus.on("respawn",()=>{if(driving){driving.speed=0;changeRide(null);}inside=null;if(atHome)first=priorHomeView;atHome=false;s.interior=null;place(world.spawn,0);s.health=100;s.stamina=100;snapView();save();}),
   bus.on("action",()=>{
     if(!s.playing)return;
     const effect=rings.find(r=>r.life<=0)??rings[0];
     effect.life=.88;effect.mesh.visible=true;effect.mesh.position.set(position.x,position.y+.12,position.z);
     effect.mesh.scale.setScalar(1);
     bus.emit("toast","Stunt pulse");
   })
 ];
 snapView();
 spawnVehicle("sports",true);
 function fixed(dt:number){
   if(!s.playing||s.switching)return;
   const held=input.held;
   const forward=(keys(held,"KeyW","ArrowUp")?1:0)-(keys(held,"KeyS","ArrowDown")?1:0);
   const right=(keys(held,"KeyD","ArrowRight")?1:0)-(keys(held,"KeyA","ArrowLeft")?1:0);
   const shift=keys(held,"ShiftLeft","ShiftRight"), ctrl=keys(held,"ControlLeft","ControlRight","KeyC");
   if(driving){
     const v=driving,copter=v.kind==="helicopter",boat=v.kind==="boat",bike=v.kind==="bike";
     const wet=s.weather==="rain"||s.weather==="storm";
     const max=copter?39:boat?33:bike?31:40;
     v.speed+=forward*(forward>0?14:9)*dt;
     v.speed*=Math.exp(-(forward?.31:1.1)*dt);
     if(keys(held,"Space"))v.speed*=Math.exp(-5.5*dt);
     v.speed=clamp(v.speed,-max*.35,max);
     if(!forward&&Math.abs(v.speed)<.045)v.speed=0;
     const rotation=copter?1.14:(wet?1.21:1.57)*clamp(Math.abs(v.speed)*.145,.09,1);
     if(right&&(!boat||Math.abs(v.speed)>.12))v.yaw-=right*rotation*dt*(v.speed<-.12?-1:1);
     const radius=bike?.48:copter?1.1:1.17;
     let hit=false;
     const dx=-Math.sin(v.yaw)*v.speed*dt,dz=-Math.cos(v.yaw)*v.speed*dt;
     if(boat&&!isWater(world.ground(position.x+dx,position.z+dz))){v.speed*=.78;hit=true;}
     else if((dx||dz)&&!move(dx,dz,radius,copter&&position.y>ground(position.x,position.z)+9)){v.speed*=.71;hit=true;}
     const floor=boat?waterline+.06:ground(position.x,position.z);
     if(copter){
       const lift=shift?8:ctrl?-7:0;
       v.vy=blend(v.vy,lift,5.1,dt);
       position.y=clamp(position.y+v.vy*dt,floor,150);
       if(position.y===floor&&!shift)v.vy=0;
     } else {
       v.vy-=s.gravity*dt;
       position.y+=v.vy*dt;
       if(position.y<=floor){position.y=floor;v.vy=0;}
     }
     if(hit&&Math.abs(v.speed)>13&&boxed===0&&!s.god){s.health=Math.max(1,s.health-Math.abs(v.speed)*.95);boxed=.5;}
     s.heading=v.yaw;s.speed=Math.abs(v.speed);yaw=steer(yaw,v.yaw,2.8,dt);
     v.p=copy(position);v.mesh.position.set(position.x,position.y,position.z);v.mesh.rotation.y=v.yaw;
     for(const wheel of v.wheels)wheel.rotation.x-=v.speed*.028;
     if(v.body){
       v.body.rotation.z=blend(v.body.rotation.z,right*Math.min(.12,Math.abs(v.speed)*.009),7,dt);
       v.body.rotation.x=blend(v.body.rotation.x,forward*.037,5,dt);
     }
     if(bike)v.mesh.rotation.z=blend(v.mesh.rotation.z,-right*Math.min(.33,Math.abs(v.speed)*.02),6,dt);
     s.noise=clamp(s.speed/max,0,1)*.5;s.stamina=clamp(s.stamina+20*dt,0,100);
   }else{
     const groundY=ground(position.x,position.z),water=!inside&&isWater(groundY), wet=water&&position.y<=waterline+.25;
     const crouch=ctrl&&!wet,sprint=shift&&!crouch&&!wet&&s.stamina>1;
     const motion=Boolean(forward||right), movement=lifts[s.active];
     const drive=wet?3:crouch?2.4:sprint?(s.active===0?10.1:9.25):5.6;
     const scale=motion?Math.hypot(forward,right):1;
     const x=-(forward/scale)*Math.sin(yaw)+(right/scale)*Math.cos(yaw);
     const z=-(forward/scale)*Math.cos(yaw)-(right/scale)*Math.sin(yaw);
     if(motion)s.heading=steer(s.heading,Math.atan2(-x,-z),15,dt);
     movement.vx=blend(movement.vx,x*drive,motion?12:17,dt);
     movement.vz=blend(movement.vz,z*drive,motion?12:17,dt);
     if(!move(movement.vx*dt,movement.vz*dt,.31)){movement.vx*=.78;movement.vz*=.78;}
     const bottom=ground(position.x,position.z),surf=isWater(bottom)&&!inside;
     const minY=surf?Math.max(bottom,waterline-.95):bottom;
     if(jumpQueued&&(grounded()||wet)){
       vy=wet?4.1:5.05*(s.superjump?5:1);
       lastFall=0;
     }
     jumpQueued=false;
     if(surf && position.y<waterline){
       const floatAt=Math.max(bottom,waterline-.78);
       vy=blend(vy,(floatAt-position.y)*3.75,8,dt);
     }
     else vy-=s.gravity*dt;
     position.y+=vy*dt;
     if(position.y<=minY){
       lastFall=Math.max(lastFall,Math.abs(vy));
       if(!surf&&lastFall>9.3&&!s.god&&!s.superjump&&boxed===0){s.health=Math.max(0,s.health-(lastFall-8.5)*6);boxed=.5;bus.emit("toast","Hard landing");}
       position.y=minY;vy=0;lastFall=0;
     }
     if(s.health<=0){bus.emit("respawn",undefined);}
     walkSpeed=blend(walkSpeed,motion?Math.hypot(movement.vx,movement.vz):0,11,dt);
     if(walkSpeed<1e-4)walkSpeed=0;
     s.speed=walkSpeed;
     s.noise=motion?(wet?.19:crouch?.05:sprint?.8:.28):0;
     s.stamina=clamp(s.stamina+(sprint&&motion?-18:15)*dt,0,100);
     walkPhase+=walkSpeed*dt*2.1;
   }
   boxed=Math.max(0,boxed-dt);
   s.surface=inside?"Interior":isWater(ground(position.x,position.z))?"Water":world.district(position.x,position.z);
   save();
 }
 function update(dt:number){
   if(s.playing&&!s.switching){
     if(input.pressed.has("Space")&&!driving)jumpQueued=true;
     if(input.pressed.has("KeyF")&&boardLatch<=0){board();boardLatch=.28;}
     if(input.pressed.has("KeyV"))first=!first;
     if(input.lookX||input.lookY){
       yaw-=input.lookX*.00235;pitch=clamp(pitch+input.lookY*.0021,-.14,1.08);
     }
   }
   boardLatch=Math.max(0,boardLatch-dt);
   people.forEach((a,i)=>{
     const c=s.characters[i],active=i===s.active;
     a.mesh.visible=(!active||(!driving&&!first))&&(!s.interior||active);
     a.mesh.position.set(c.position.x,c.position.y,c.position.z);a.mesh.rotation.y=c.heading;
     const moveAmp=active?Math.min(.79,Math.abs(s.speed)*.095):0;
     if(active){
       const crouch=keys(input.held,"ControlLeft","ControlRight","KeyC");
       a.mesh.scale.y=blend(a.mesh.scale.y,crouch?.74:1,13,dt);
     } else a.mesh.scale.y=1;
     a.legs[0].rotation.x=Math.sin(walkPhase)*moveAmp;
     a.legs[1].rotation.x=-a.legs[0].rotation.x;
     a.arms[0].rotation.x=-a.legs[0].rotation.x*.67;
     a.arms[1].rotation.x=-a.arms[0].rotation.x;
     if(active&&isWater(ground(position.x,position.z))&&position.y<waterline+.3)
       {a.arms[0].rotation.z=.54+Math.sin(walkPhase)*.4;a.arms[1].rotation.z=-a.arms[0].rotation.z;}
     else {a.arms[0].rotation.z=.03;a.arms[1].rotation.z=-.03;}
   });
   for(const v of vehicles)if(v.rotor)v.rotor.rotation.y+=dt*(v===driving?22:.6);
   for(const r of rings)if(r.life>0){
     r.life=Math.max(0,r.life-dt);
     r.mesh.scale.setScalar(1+(1-r.life/.88)*4);r.mesh.material.opacity=r.life/.88*.82;r.mesh.visible=r.life>0;
   }
   const tagged=vehicles.map(v=>({id:v.id,position:copy(v.p),name:names[v.kind],kind:"vehicle" as const,color:"#ffd080"}));
   // Publish only our own ride markers, preserving ambient traffic and location providers.
   s.actors=s.actors.filter(a=>!a.id.startsWith("player-ride-")).concat(tagged);
   const eye=driving?1.3:1.58, range=inside?3.2:driving?(driving.kind==="helicopter"?11:8.1):5.8;
   spot.set(position.x,position.y+eye,position.z);
   const backX=Math.sin(yaw),backZ=Math.cos(yaw);
   if(first){target.set(position.x-backX*.12,position.y+eye,position.z-backZ*.12);
      aim.set(position.x-backX*16,position.y+eye-Math.sin(pitch-.26)*11,position.z-backZ*16);}
   else{
     aim.copy(spot).add(new T.Vector3(-backX*.65,-.12,-backZ*.65));
     target.copy(spot).add(new T.Vector3(backX*range*Math.cos(pitch),.27+range*Math.sin(pitch),backZ*range*Math.cos(pitch)));
     const ray=target.clone().sub(spot);
     if(!inside||atHome)for(let i=1;i<=8;i++){
       look.copy(spot).addScaledVector(ray,i/8);
       const occluded=atHome?(look.y>2.72||world.interiorBlocked?.(look.x,look.z,.17)):world.blocked(look.x,look.z,.22)&&look.y<ground(look.x,look.z)+7.5;
       if(occluded){target.copy(spot).addScaledVector(ray,Math.max(.015,(i-.85)/8));break;}
     }
     target.y=Math.max(target.y,ground(target.x,target.z)+.7);
   }
   if(switchTimer>=0){
     // This is a camera transition, not physics. A slow display must not keep
     // the new protagonist locked for several seconds of wall-clock time.
     switchTimer=Math.max(switchTimer+dt,(performance.now()-switchStarted)/1000);
     const t=clamp(switchTimer/1.65,0,1),u=t*t*(3-2*t);
     const peak=Math.sin(t*Math.PI)*(19+Math.min(33,distance(switchSource,position)*.19));
     look.copy(switchCamera).lerp(target,u);look.y+=peak;
     camera.position.copy(look);look.copy(switchSource).lerp(aim,u);camera.lookAt(look);focus.copy(aim);
     if(t>=1){switchTimer=-1;s.switching=false;}
   }else{
     camera.position.lerp(target,1-Math.exp(-(first?20:10)*dt));
     focus.lerp(aim,1-Math.exp(-14*dt));camera.lookAt(focus);
   }
 }
 return {fixed,update,dispose(){
   unsub.forEach(fn=>fn());
   const roots=[...people.map(p=>p.mesh),...vehicles.map(v=>v.mesh),...rings.map(r=>r.mesh)];
   const geos=new Set<T.BufferGeometry>(),mats=new Set<T.Material>();
   for(const root of roots){scene.remove(root);root.traverse(o=>{if(o instanceof T.Mesh){geos.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m);}});}
   geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());
 }};
}
