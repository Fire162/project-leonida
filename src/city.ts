import {Euler,Vector3} from "three";
import {clamp,type Context,type World,type System,type Actor,type Vec} from "./contract";
import {createRoute,sampleRoute} from "./city/routes";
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
 const residents=Array.from({length:routes.length?residentCount:0},(_,i)=>{
  const model=resident(i), route=routes[i%routes.length];scene.add(model.root);model.root.visible=false;
  return {i,model,route,s:route.total*mood(i+81),side:i%2===0?1:-1,phase:mood(i+164)*6.28};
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
  for(const r of residents){
   r.model.root.visible=false;
   if(r.i>=Math.round(residentCount*density))continue;
   r.s=(r.s+(1.25+r.i%4*.19)*dt)%r.route.total;
   const p=sampleRoute(r.route,r.s),breathe=Math.sin(elapsed*.73+r.i*1.1)*.25;
   const sidewalk=9.75+breathe;
   let side=r.side;
   const x1=p.x+p.dz*sidewalk*side,z1=p.z-p.dx*sidewalk*side;
   if(world.blocked(x1,z1,.4))side=-side;
   const x=p.x+p.dz*sidewalk*side,z=p.z-p.dx*sidewalk*side;
   if(Math.hypot(x-state.position.x,z-state.position.z)>160||world.blocked(x,z,.3))continue;
   pose(r.model.root,x,z,Math.atan2(p.dx,p.dz));
   const str=Math.sin(elapsed*6+r.phase);
   r.model.bob.position.y=.02+Math.abs(str)*.035;
   r.model.legs[0].rotation.x=str*.46;r.model.legs[1].rotation.x=-str*.46;
   r.model.arms[0].rotation.x=-str*.34;r.model.arms[1].rotation.x=str*.34;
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
   residents.forEach(r=>{if(r.model.root.visible&&r.i%2===0)append("resident"+r.i,"Resident","resident",r.model.root.position,"#dcc9e7");});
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
