import type {Plot,Vec} from "../contract";
export const GRID_X=[-288,-192,-96,0,96,192,288];
export const GRID_Z=[-336,-240,-144,-48,48,144,240,336];
export const roadWidth=13;
export const shore=(z:number)=>384+11*Math.sin(z/115)+25*Math.sin(z/471);
export function district(x:number,z:number){
  if(x>263)return "Oceanside Beach";
  if(z>390&&x>-280)return "Mangrove Wetlands";
  if(Math.abs(x)>300||z>330||z<-328)return "Highway Loop";
  if(z>138||x<-123)return "Coral Park Suburbs";
  if(z<-47)return "Sunset Neon Strip";
  return "Marina Downtown";
}
const smooth=(a:number,b:number,t:number)=>{const v=Math.max(0,Math.min(1,(t-a)/(b-a)));return v*v*(3-2*v);};
export const central=(x:number,z:number)=>Math.abs(x)<350&&Math.abs(z)<363;
export function ground(x:number,z:number){
  const coast=shore(z)-x;
  if(coast<19)return -3.3+3.3*smooth(-19,19,coast);
  if(central(x,z))return 0;
  const mix=smooth(345,575,Math.max(Math.abs(x),Math.abs(z)));
  if(z>377&&x>-277&&x<275){
    const r=Math.sqrt(((x-75)/171)**2+((z-572)/193)**2);
    return mix*((r<1?-.9+.74*Math.sin(x/38+z/50):.3+.13*Math.sin(z/28))+ Math.min(0,x-263)/800);
  }
  const hills=1.7*Math.sin(x/75)+1.1*Math.cos(z/137)+.45*Math.cos((x-z)/41);
  return hills*mix*smooth(22,112,coast);
}
function loop(x0:number,z0:number,x1:number,z1:number,lane=2.7):readonly Vec[]{
  return [{x:x0+lane,y:0,z:z0+lane},{x:x1-lane,y:0,z:z0+lane},{x:x1-lane,y:0,z:z1-lane},{x:x0+lane,y:0,z:z1-lane}];
}
export const roadLoops=[loop(-288,-336,288,336),loop(-192,-240,192,240),loop(-96,-144,96,144),loop(0,48,192,144),loop(-192,48,-96,240),loop(96,-240,288,-48),loop(-288,-144,-96,48),loop(-96,144,96,336),loop(96,144,288,336)];
export const spawn:Vec={x:24,y:0,z:65};
export const plots:readonly Plot[]=[
  {id:"marina-safehouse",x:43,z:70,name:"Marina Loft",style:"safehouse"},
  {id:"marina-kiosk",x:59,z:28,name:"Drift Coffee",style:"shop",rotation:Math.PI},
  {id:"beach-rental",x:307,z:72,name:"Ocean Terrace Rentals",style:"shop",rotation:Math.PI/2},
  {id:"beach-villa-a",x:328,z:113,name:"Tidal House",style:"villa",rotation:Math.PI/2},
  {id:"beach-villa-b",x:330,z:185,name:"Dune Pavilion",style:"villa",rotation:Math.PI/2},
  {id:"neon-studio",x:34,z:-165,name:"Blue Hour Records",style:"shop"},
  {id:"neon-loft",x:154,z:-78,name:"Neon Suites",style:"safehouse",rotation:Math.PI},
  {id:"neon-arcade",x:-54,z:-174,name:"Afterglow Arcade",style:"shop",rotation:Math.PI},
  {id:"coral-1",x:-179,z:172,name:"Coral House One",style:"villa"},
  {id:"coral-2",x:-132,z:177,name:"Hibiscus Bungalow",style:"villa"},
  {id:"coral-3",x:-65,z:187,name:"Bougainvillea Place",style:"villa",rotation:Math.PI},
  {id:"coral-4",x:-171,z:268,name:"Bayside Cottage",style:"villa"},
  {id:"coral-5",x:-129,z:274,name:"Cypress Lookout",style:"villa"},
  {id:"coral-6",x:-61,z:275,name:"Canal Hideaway",style:"villa",rotation:Math.PI},
  {id:"highway-service",x:-263,z:-264,name:"Loop Service Plaza",style:"shop"},
  {id:"wetland-museum",x:107,z:399,name:"Mangrove Field Station",style:"shop"},
];
export const onRoad=(x:number,z:number,margin=0)=>(
  z>=GRID_Z[0]-margin&&z<=GRID_Z[GRID_Z.length-1]+margin&&GRID_X.some(v=>Math.abs(x-v)<roadWidth/2+margin) ||
  x>=GRID_X[0]-margin&&x<=GRID_X[GRID_X.length-1]+margin&&GRID_Z.some(v=>Math.abs(z-v)<roadWidth/2+margin)
);
export const reserved=(x:number,z:number,r=0)=>plots.some(p=>Math.abs(p.x-x)<20+r&&Math.abs(p.z-z)<23+r)||
  Math.hypot(x-spawn.x,z-spawn.z)<19+r;
