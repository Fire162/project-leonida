import {CylinderGeometry,Group,Mesh,MeshBasicMaterial,OctahedronGeometry,TorusGeometry} from "three";
import {resident} from "./city/models";
import {canTalk,currentJob,currentStop,progressCampaign,startCampaign,stepCampaign} from "./campaign";
import {distance,type Context,type World,type System} from "./contract";

export function createCampaign(ctx:Context,world:World):System {
 const {scene,state,bus}=ctx;
 const root=new Group();
 const m=new MeshBasicMaterial({color:0xffdd83});
 const ring=new Mesh(new TorusGeometry(1.32,.045,8,32),m);
 ring.rotateX(-Math.PI/2); ring.position.y=.08;
 const diamond=new Mesh(new OctahedronGeometry(.29),m);
 const post=new Mesh(new CylinderGeometry(.09,.14,1.25,8),m);post.position.y=.625;
 root.add(ring,diamond,post); root.visible=false;scene.add(root);
 const contacts=[
  {name:"Nia",x:24,z:60,model:resident(2)},
  {name:"Sol",x:29,z:38,model:resident(5)},
 ];
 contacts.forEach(c=>{scene.add(c.model.root);c.model.root.visible=false;});
 let checkpoint=startCampaign(),phase=0,notice="";
 const target=()=>{
  const stop=currentStop(checkpoint);
  return stop?{x:stop.x,y:world.ground(stop.x,stop.z),z:stop.z}:null;
 };
 const cancel=bus.on("interact",()=>{
  const point=target();
  if(!state.playing||state.vehicle||state.switching||state.interior||!point||!canTalk(state.position,point))return;
  const {state:next,line,reward}=progressCampaign(checkpoint);
  checkpoint=next;
  if(reward)bus.emit("cash",reward);
  notice=line+(reward?" +$"+reward:"");
  bus.emit("toast",notice);
  bus.emit("arrive",notice);
 });
 const suspend=bus.on("respawn",()=>{
  if(checkpoint.left>0){checkpoint={...checkpoint,stop:0,left:0};bus.emit("toast","Courier run reset. Talk to Sol to try again.");}
 });
 return {
  update(dt){
   if(!state.playing)return;
   phase+=dt;
   if(!state.interior){
    const tick=stepCampaign(checkpoint,dt);
    checkpoint=tick.state;
    if(tick.expired)bus.emit("toast","Delivery time expired. Talk to Sol to try again.");
   }
   const job=currentJob(checkpoint),stop=currentStop(checkpoint),point=target();
   const outside=!state.interior,atContact=Boolean(stop?.label.includes(" · "));
   root.visible=outside&&Boolean(point);
   if(point){
    root.position.set(point.x,point.y,point.z);
    const range=distance(state.position,point);
    diamond.position.y=(atContact?2.6:1.62)+.2*Math.sin(phase*3.2);
    diamond.rotation.y=phase*1.75;post.visible=!atContact;
    const onFoot=canTalk(state.position,point)&&!state.vehicle;
    state.contract={
     title:job.name,
     label:stop!.label,
     position:point,
     prompt:onFoot?"E · "+stop!.action:Math.round(range)+" m · "+stop!.label,
     progress:checkpoint.stop+"/"+(job.stops.length-1),
     seconds:checkpoint.left>0?Math.ceil(checkpoint.left):null,
    };
   }else state.contract=null;
   contacts.forEach(({x,z,model},i)=>{
    const range=Math.hypot(state.position.x-x,state.position.z-z);
    model.root.visible=outside&&range<120;
    if(!model.root.visible)return;
    model.root.position.set(x,world.ground(x,z)+.02,z);
    const angle=range<8?Math.atan2(state.position.x-x,state.position.z-z):i===0?0:Math.PI;
    model.root.rotation.y+=Math.atan2(Math.sin(angle-model.root.rotation.y),Math.cos(angle-model.root.rotation.y))*Math.min(1,dt*5);
    model.arms[0].rotation.x=Math.sin(phase*2.6+i)*(range<4?.16:.04);
    model.bob.position.y=.014*Math.sin(phase*2.8+i);
   });
  },
  dispose(){cancel();suspend();scene.remove(root,...contacts.map(c=>c.model.root));m.dispose();ring.geometry.dispose();diamond.geometry.dispose();post.geometry.dispose();state.contract=null;},
 };
}
