import {clamp, type Vec} from "../contract";
import {createRoute, sampleRoute, type Route} from "./routes";

export function sidewalkRoute(x0:number,z0:number,x1:number,z1:number):Route {
  const edge=(n:number)=>Math.abs(n)>=288?8.8:7.8;
  const left=x0+edge(x0),right=x1-edge(x1),top=z0+edge(z0),bottom=z1-edge(z1);
  const radius=3, points:Vec[]=[];
  for(const [x,z,start] of [[right-radius,top+radius,-Math.PI/2],[right-radius,bottom-radius,0],[left+radius,bottom-radius,Math.PI/2],[left+radius,top+radius,Math.PI]]){
    for(let i=0;i<=6;i++){
      const angle=start+i*Math.PI/12;
      points.push({x:x+radius*Math.cos(angle),y:0,z:z+radius*Math.sin(angle)});
    }
  }
  return createRoute(points)!;
}
export type ResidentMode="walk"|"pause"|"yield";
type Point2=Pick<Vec,"x"|"z">;
export function residentIntent(
  pos:Point2, dir:Point2, player:Point2|null, walkerAhead:boolean, paused:boolean, wet:boolean, pace:number,
):{mode:ResidentMode;pace:number;look:Point2}{
  const dx=(player?.x??pos.x)-pos.x,dz=(player?.z??pos.z)-pos.z;
  const gap=Math.hypot(dx,dz),along=dx*dir.x+dz*dir.z,lateral=Math.abs(dx*dir.z-dz*dir.x);
  if(player&&gap<3.2&&along>-.25&&lateral<1.25){
    return {mode:"yield",pace:gap<2.1?0:pace*.2,look:gap>.15?{x:dx/gap,z:dz/gap}:dir};
  }
  if(walkerAhead)return {mode:"yield",pace:pace*.3,look:dir};
  if(paused)return {mode:"pause",pace:0,look:{x:-dir.z,z:dir.x}};
  return {mode:"walk",pace:pace*(wet?1.24:1),look:dir};
}
export const approach=(value:number,next:number,rate:number,dt:number)=>value+clamp(next-value,-rate*dt,rate*dt);
export function residentPose(route:Route,s:number,reverse:boolean){
  const pos=sampleRoute(route,s),next=sampleRoute(route,s+(reverse?-.56:.56));
  const l=Math.hypot(next.x-pos.x,next.z-pos.z);
  return {...pos,dx:(next.x-pos.x)/l,dz:(next.z-pos.z)/l};
}
