import { bounds, type State,type World,type Vec } from "../contract";
const kinds={traffic:"#c9e0e8",resident:"#a2f5b7",warden:"#ff777a",poi:"#ffd69b",vehicle:"#78e5ff"};
type View={x:number,z:number,span:number};
export function viewFor(state:State,large:boolean,wide=false):View{
 if(state.interior==="marina-safehouse")return {x:state.position.x,z:state.position.z,span:large?24:18};
 return wide?{x:0,z:0,span:bounds*2}:{x:state.position.x,z:state.position.z,span:large?650:260};
}
export function worldAt(canvas:HTMLCanvasElement,event:MouseEvent,view:View){
 const box=canvas.getBoundingClientRect();
 return {x:view.x+(event.clientX-box.left-box.width/2)*view.span/box.width,y:0,z:view.z+(event.clientY-box.top-box.height/2)*view.span/box.width};
}
export function drawMap(canvas:HTMLCanvasElement,state:State,world:World,large:boolean,wide=false){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const dpr=Math.min(2,devicePixelRatio||1);
 if(canvas.width!==Math.round(w*dpr))canvas.width=Math.round(w*dpr);
 if(canvas.height!==Math.round(h*dpr))canvas.height=Math.round(h*dpr);
 const g=canvas.getContext("2d");if(!g)return;
 const view=viewFor(state,large,wide),s=w/view.span;
 const px=(x:number)=>w/2+(x-view.x)*s,pz=(z:number)=>h/2+(z-view.z)*s;
 const dot=(p:Vec,fill:string,size:number)=>{const x=px(p.x),y=pz(p.z);if(x<-6||x>w+6||y<-6||y>h+6)return;g.fillStyle=fill;g.beginPath();g.arc(x,y,size,0,Math.PI*2);g.fill();};
 g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
 g.fillStyle="#14363a";g.fillRect(0,0,w,h);
 if(!state.interior){
 g.fillStyle="#14536a";g.fillRect(Math.max(0,px(405)),0,w,h);
 g.fillStyle="#194452";g.fillRect(0,Math.max(0,pz(430)),Math.max(0,px(405)),h);
 }
 const spacing=wide?250:48, startX=Math.floor((view.x-view.span/2)/spacing)*spacing,startZ=Math.floor((view.z-h/2/s)/spacing)*spacing;
 g.beginPath();g.strokeStyle="#a1d3cb1d";g.lineWidth=1;
 for(let x=startX;x<view.x+view.span/2;x+=spacing){g.moveTo(px(x),0);g.lineTo(px(x),h);}
 for(let z=startZ;z<view.z+h/2/s;z+=spacing){g.moveTo(0,pz(z));g.lineTo(w,pz(z));}
 g.stroke();
 for(const route of world.roadLoops){
   if(route.length<2)continue;
   g.beginPath();g.moveTo(px(route[0].x),pz(route[0].z));
   for(const p of route.slice(1))g.lineTo(px(p.x),pz(p.z));
   g.closePath();g.lineJoin="round";g.strokeStyle="#08191b";g.lineWidth=Math.max(2,18*s);g.stroke();
   g.strokeStyle="#819c95";g.lineWidth=Math.max(1,9*s);g.stroke();
 }
 if(state.search&&state.wanted>0){
   g.fillStyle="#fb718528";g.strokeStyle="#ff7c82b6";g.lineWidth=1;
   g.beginPath();g.arc(px(state.search.x),pz(state.search.z),Math.max(8,45*s),0,2*Math.PI);g.fill();g.stroke();
 }
 for(const plot of world.plots)dot({x:plot.x,y:0,z:plot.z},plot.style==="safehouse"?"#8de4b2":"#f8d28e",2.3);
 for(const a of state.actors)dot(a.position,a.color||kinds[a.kind],a.kind==="warden"?3.3:a.kind==="vehicle"?2.7:a.id.startsWith("interior:loft:")?3.4:1.6);
 if(state.contract&&!state.interior){
   const p=state.contract.position,x=px(p.x),y=pz(p.z);
   if(x>=4&&x<=w-4&&y>=4&&y<=h-4){
     g.save();g.translate(x,y);g.rotate(Math.PI/4);g.fillStyle="#ffdd83";g.strokeStyle="#183233";
     g.fillRect(-3,-3,6,6);g.strokeRect(-3,-3,6,6);g.restore();
   }
 }
 if(state.waypoint){
   g.strokeStyle="#fbd480";g.lineWidth=2;g.setLineDash([5,4]);g.beginPath();
   g.moveTo(px(state.position.x),pz(state.position.z));g.lineTo(px(state.waypoint.x),pz(state.waypoint.z));g.stroke();
   g.setLineDash([]);dot(state.waypoint,"#ffc97b",4);
 }
 g.save();g.translate(px(state.position.x),pz(state.position.z));g.rotate(-state.heading);
 g.beginPath();g.moveTo(0,-8);g.lineTo(5,6);g.lineTo(0,3);g.lineTo(-5,6);g.closePath();
 g.fillStyle="#effffa";g.fill();g.strokeStyle="#062328";g.lineWidth=1;g.stroke();g.restore();
 g.font="bold 10px system-ui";g.fillStyle="#e6f6ee";g.fillText("N",w/2-3,12);
}
