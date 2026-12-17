import type {Vec} from "../contract";
export interface Route { points:Vec[]; offsets:number[]; total:number }
export function createRoute(nodes:readonly Vec[]):Route|null {
 const points:Vec[]=[];
 for(const n of nodes){const last=points.at(-1);if(Number.isFinite(n.x)&&Number.isFinite(n.y)&&Number.isFinite(n.z)&&(!last||Math.hypot(n.x-last.x,n.z-last.z)>0.01))points.push({...n});}
 if(points.length>2&&Math.hypot(points[0].x-points.at(-1)!.x,points[0].z-points.at(-1)!.z)<.01)points.pop();
 if(points.length<3)return null;
 const offsets:number[]=[0];
 for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];offsets.push(offsets[i]+Math.hypot(b.x-a.x,b.z-a.z));}
 return {points,offsets,total:offsets.at(-1)!};
}
export function sampleRoute(route:Route,s:number){
 const {total,points,offsets}=route;
 s=((s%total)+total)%total;
 let index=0;while(index+1<points.length&&offsets[index+1]<=s)index++;
 const a=points[index],b=points[(index+1)%points.length],len=offsets[index+1]-offsets[index];
 const t=(s-offsets[index])/len, dx=(b.x-a.x)/len,dz=(b.z-a.z)/len;
 return {index,t,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,dx,dz};
}
