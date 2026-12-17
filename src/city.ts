import {Euler,Vector3} from "three";
import {clamp,type Context,type World,type System,type Actor,type Vec} from "./contract";
import {createRoute,sampleRoute} from "./city/routes";
import {GRID_X,GRID_Z} from "./world/geography";
import {approach,residentIntent,residentPose,sidewalkRoute} from "./city/residents";
import {cruiser,resident} from "./city/models";
const palette=["#fa937a","#59ddc0","#ffcb62","#bdabfa","#addeff","#63a9ef","#4ba59f"];
const wrapAngle=(n:number)=>Math.atan2(Math.sin(n),Math.cos(n));
const rotate=(heading:number,target:number,speed:number,dt:number)=>heading+clamp(wrapAngle(target-heading),-speed*dt,speed*dt);
const dist=(a:Pick<Vec,"x"|"z">,b:Pick<Vec,"x"|"z">)=>Math.hypot(a.x-b.x,a.z-b.z);
const mood=(i:number)=>((Math.sin(i*58.21+12.57)*7854.142)%1+1)%1;
const trafficCount=22, residentCount=22;
export function createCity(ctx:Context,world:World):System{
 const {scene,bus,state}=ctx;
 const routes=world.roadLoops.map(createRoute).filter(r=>r!==null);
 const traffic=Array.from({length:routes.length?trafficCount:0},(_,i)=>{
  const model=cruiser(i,false),route=routes[i%routes.length],s=(Math.floor(i/routes.length)+.52)*(route.total/Math.ceil(trafficCount/routes.length));
  scene.add(model.root); model.root.visible=false;
  return {i,model,route,s,speed:4+i%5,angle:0,placed:false};
 });
 const residentPlans = [[0,48],[0,-48],[-96,48],[96,48],[0,144],[96,-144],[-96,-144],
   [192,48],[-192,144],[-96,144],[192,-144],[0,-144],[-192,-144],[96,144],[192,144],[-288,-48]];
 const knownSidewalks=residentPlans.map(([x,z])=>sidewalkRoute(x,z,GRID_X[GRID_X.indexOf(x)+1],GRID_Z[GRID_Z.indexOf(z)+1]))
  .filter(route=>Array.from({length:Math.ceil(route.total)},(_,j)=>sampleRoute(route,j)).every(({x,z})=>!world.blocked(x,z,.45)));
 const residents=Array.from({length:knownSidewalks.length?residentCount:0},(_,i)=>{
  const model=resident(i),route=knownSidewalks[i%knownSidewalks.length],reverse=i%4<2;
  const s=i===0?route.total-61.2:route.total*mood(i+81),p=residentPose(route,s,reverse);
  scene.add(model.root);model.root.visible=false;
  return {i,model,route,s,reverse,pace:1.15+mood(i+181)*.83,angle:Math.atan2(p.dx,p.dz),
    speed:0,stride:mood(i+164)*6.28,pause:0,untilPause:5+mood(i+311)*24,mode:"walk" as "walk"|"pause"|"yield"};
 });
 const wardens=Array.from({length:5},(_,i)=>{
  const model=cruiser(i,true);scene.add(model.root);model.root.visible=false;
  return {i,model,active:false,x:0,z:0,heading:0,step:0};
 });
 let elapsed=0,heat=0,remaining=0,tagLock=0,refresh=0,nearest=Infinity,bell=0;
 const target=new Vector3(),orient=new Euler();
 function spawnWarden(i:number){
  if(state.interior)return;
  const w=wardens[i], p=state.position;
  for(let j=0;j<20;j++){
   const a=i*1.34+j*.59+state.heading,r=27+i*6+j%4*4;
   const x=p.x+r*Math.sin(a),z=p.z+r*Math.cos(a),y=world.ground(x,z);
   if(!world.blocked(x,z,1.45)&&Number.isFinite(y)&&y>=-0.5){w.x=x;w.z=z;w.heading=Math.atan2(p.x-x,p.z-z);w.active=true;return;}
  }
 }
 function setWanted(value:number){
  if(!Number.isFinite(value))return;
  const prior=heat;heat=clamp(Math.round(value),0,5);state.wanted=heat;
  if(heat>0){
   // Heat duration is a fixed arcade timer, not a model of police behavior.
   remaining=13+6*heat;
   state.search={...state.position};
   if(heat>prior){for(let i=prior;i<heat;i++)spawnWarden(i);}
  }else{remaining=0;state.search=null;bell=0;}
  for(let i=heat;i<5;i++){wardens[i].active=false;wardens[i].model.root.visible=false;}
  refresh=0;
 }
 const unsub=[
  bus.on("set-wanted",setWanted),
  bus.on("alert",({amount,position})=>{
   if(!Number.isFinite(amount)||amount<=0)return;
   setWanted(heat+amount);
   if(position&&[position.x,position.y,position.z].every(Number.isFinite))state.search={...position};
  }),
  bus.on("respawn",()=>{setWanted(0);tagLock=3;}),
 ];
 function pose(root:ReturnType<typeof cruiser>["root"],x:number,z:number,heading:number){
  const h=world.ground(x,z);
  if(!Number.isFinite(h)){root.visible=false;return;}
  target.set(x,Math.max(h,.02),z);
  root.position.copy(target);orient.set(0,heading,0);root.setRotationFromEuler(orient);
  root.visible=true;
 }
 function update(dt:number){
  if(!state.playing||!Number.isFinite(dt)||dt<=0)return;
  dt=Math.min(.09,dt);
  elapsed+=dt; tagLock=Math.max(0,tagLock-dt);bell=Math.max(0,bell-dt);
  nearest=Infinity;
  const density=Number.isFinite(state.density)?clamp(state.density,0,1):1;
  const weatherFactor=state.weather==="storm"?.68:state.weather==="rain"?.8:1;
  for(const c of traffic){
   const previous=sampleRoute(c.route,c.s),leg=c.route.offsets[previous.index+1]-c.route.offsets[previous.index];
   const atJunction=Math.min(previous.t,1-previous.t)*leg<6;
   const wait=atJunction&&Math.floor(elapsed/6+previous.index+c.i%3)%2!==0;
   let pace=(wait?1.05:10+c.i%5)*weatherFactor;
   // Keep spacing within one loop in the same direction.
   for(const other of traffic){
    if(other===c||other.route!==c.route)continue;
    const gap=(other.s-c.s+c.route.total)%c.route.total;
    if(gap>0&&gap<11)pace=Math.min(pace,Math.max(0,(gap-4.4)*1.5));
   }
   const advance=(state.position.x-previous.x)*previous.dx+(state.position.z-previous.z)*previous.dz;
   if(advance>0&&advance<9&&Math.abs((state.position.x-previous.x)*previous.dz-(state.position.z-previous.z)*previous.dx-2.05)<1.8&&Math.abs(state.position.y-previous.y)<2.5) pace=Math.min(pace,.45+advance*.65);
   c.speed+=(pace-c.speed)*Math.min(1,dt*3.9);
   c.s=(c.s+c.speed*dt)%c.route.total;
   const p=sampleRoute(c.route,c.s),next=sampleRoute(c.route,c.s+3.3);
   const yaw=Math.atan2(next.x-p.x,next.z-p.z);
   c.angle=c.placed?rotate(c.angle,yaw,4.5,dt):yaw;c.placed=true;
   const x=p.x+2.05*Math.cos(c.angle),z=p.z-2.05*Math.sin(c.angle);
   c.model.root.visible=false;
   if(c.i<Math.round(trafficCount*density)&&Math.hypot(x-state.position.x,z-state.position.z)<360)pose(c.model.root,x,z,c.angle);
  }
  const wet=state.weather==="rain"||state.weather==="storm";
  // Snapshot before updating so earlier residents do not get preferential spacing.
  const crowd=residents.map(r=>residentPose(r.route,r.s,r.reverse));
  for(const r of residents){
   r.model.root.visible=false;
   if(r.i>=Math.round(residentCount*density))continue;
   const p=crowd[r.i],player=!state.interior&&Math.abs(state.position.y-world.ground(p.x,p.z))<2.5?state.position:null;
   if(!wet&&r.pause<=0){
    r.untilPause-=dt;
    if(r.untilPause<=0){r.pause=1.9+mood(r.i+Math.floor(elapsed))*3.1;r.untilPause=13+mood(r.i+Math.floor(elapsed+47))*26;}
   }else r.pause=Math.max(0,r.pause-dt*(wet?3:1));
   const ahead=residents.some((o)=>{
    if(o===r||o.route!==r.route||o.i>=Math.round(residentCount*density))return false;
    const other=crowd[o.i],dx=other.x-p.x,dz=other.z-p.z,gap=dx*p.dx+dz*p.dz;
    return gap>0&&gap<1.9&&Math.abs(dx*p.dz-dz*p.dx)<.68&&o.reverse===r.reverse;
   });
   const intent=residentIntent(p,{x:p.dx,z:p.dz},player,ahead,r.pause>0,wet,r.pace);
   r.mode=intent.mode;
   r.speed=approach(r.speed,intent.pace,intent.pace<r.speed?4.8:2.4,dt);
   r.s+=r.speed*dt*(r.reverse?-1:1);
   const q=residentPose(r.route,r.s,r.reverse);
   const sideOffset=.37;
   const x=q.x+q.dz*sideOffset,z=q.z-q.dx*sideOffset;
   const look=r.mode==="walk"?{x:q.dx,z:q.dz}:intent.look;
   r.angle=rotate(r.angle,Math.atan2(look.x,look.z),5,dt);
   r.stride+=r.speed*4.6*dt;
   if(state.interior||Math.hypot(x-state.position.x,z-state.position.z)>165||world.blocked(x,z,.26))continue;
   pose(r.model.root,x,z,r.angle);
   r.model.root.position.y+=.095; // Raised concrete walk surface.
   const movement=clamp(r.speed/1.4,0,1);
   const str=Math.sin(r.stride)*movement;
   r.model.bob.position.y=.014+Math.abs(str)*.035+(1-movement)*Math.sin(elapsed*2.9+r.i)*.008;
   r.model.legs[0].rotation.x=str*.46;r.model.legs[1].rotation.x=-str*.46;
   r.model.arms[0].rotation.x=-str*.34;
   // Pausing characters glance at their wrist; walkers regain a regular stride.
   const rightAim=r.mode==="pause"?-.85+.17*Math.sin(elapsed*2.8+r.i):str*.34;
   r.model.arms[1].rotation.x=approach(r.model.arms[1].rotation.x,rightAim,3.5,dt);
  }
  if(heat&&!state.interior){
   remaining-=dt;
   if(remaining<=0){
    setWanted(0);bus.emit("toast","Arcade patrol round complete · heat cleared");
   }
  }
  for(const w of wardens){
   const root=w.model.root;
   if(w.i>=heat||state.interior){root.visible=false;continue;}
   if(!w.active){w.step-=dt;if(w.step<=0){spawnWarden(w.i);w.step=1;}if(!w.active)continue;}
   const d=dist(w,state.position);
   if(d>175){w.active=false;root.visible=false;continue;}
   const yaw=Math.atan2(state.position.x-w.x,state.position.z-w.z);
   w.heading=rotate(w.heading,yaw,2.4,dt);
   const step=(6.5+heat*.75)*dt;
   const x=w.x+Math.sin(w.heading)*step,z=w.z+Math.cos(w.heading)*step;
   if(!world.blocked(x,z,1.15)){w.x=x;w.z=z;}
   else w.heading+=1.3*dt;
   pose(root,w.x,w.z,w.heading);
   const signal=Math.floor(elapsed*6+w.i)%2===0;
   w.model.lights[0].visible=signal;w.model.lights[1].visible=!signal;
   w.model.tag?.scale.setScalar(1+.07*Math.sin(elapsed*8+w.i));
   nearest=Math.min(nearest,d);
  }
  if(heat&&nearest<3.0&&tagLock<=0&&bell<=0&&!state.god&&!state.interior&&!state.switching&&state.position.y-world.ground(state.position.x,state.position.z)<2.4){
   bell=2;setWanted(0);bus.emit("toast","Tagged! Returning to the promenade.");bus.emit("respawn",undefined);
  }
  refresh-=dt;
  if(refresh<=0){
   refresh=.2;
   const next:Actor[]=state.actors.filter(a=>!a.id.startsWith("city:"));
   const append=(id:string,name:string,kind:Actor["kind"],position:Vec,color:string)=>{
    next.push({id:"city:"+id,name,kind,position:{x:position.x,y:position.y,z:position.z},color});
   };
   traffic.forEach(c=>{if(c.model.root.visible)append("traffic"+c.i,"Shoreline traffic","traffic",c.model.root.position,palette[c.i%palette.length]);});
   wardens.forEach(w=>{if(w.model.root.visible)append("warden"+w.i,"Arcade patroller","warden",w.model.root.position,"#53f2ff");});
   residents.forEach(r=>{if(r.model.root.visible)append("resident"+r.i,r.mode==="yield"?"Resident · yielding":r.mode==="pause"?"Resident · taking a break":"Resident · walking","resident",r.model.root.position,"#dcc9e7");});
   state.actors=next;
  }
 }
 return {update,dispose(){
  unsub.forEach(fn=>fn());
  [...traffic,...wardens,...residents].forEach(a=>scene.remove(a.model.root));
  wardens.forEach(a=>{const material=a.model.tag?.material;if(material&&!Array.isArray(material))material.dispose();});
  state.actors=state.actors.filter(a=>!a.id.startsWith("city:"));
 }};
}
