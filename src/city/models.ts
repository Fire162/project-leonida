import {BoxGeometry,CylinderGeometry,Mesh,MeshStandardMaterial,MeshBasicMaterial,SphereGeometry,TorusGeometry,Group, type Material, type BufferGeometry} from "three";
const wheel=new CylinderGeometry(.34,.34,.29,10).rotateZ(Math.PI/2);
const box=new BoxGeometry(), sphere=new SphereGeometry(.5,9,6), ring=new TorusGeometry(1.7,.036,6,32).rotateX(-Math.PI/2);
const mat=(color:number, roughness=.66, metalness=.05)=>new MeshStandardMaterial({color,roughness,metalness});
const rubber=mat(0x181c25),trim=mat(0x1a273b),windows=mat(0x263f59,.34,.46), stripe=mat(0xe1ecea);
const headlight=new MeshBasicMaterial({color:0xfff2ca}), taillight=new MeshBasicMaterial({color:0xfd3d54});
const aqua=new MeshBasicMaterial({color:0x56f4ff}),violet=new MeshBasicMaterial({color:0xb791ff});
const carColors=[0xfb856a,0x36d3b3,0xffce64,0xc4b5e9,0xf8f4db,0x579df0,0x297f7b].map(c=>mat(c,.42,.16));
const personColors=[0xf9b074,0x52d8c8,0xe98298,0x9a89ed,0xf5c852,0x7bb1ee].map(c=>mat(c));
const skins=[0xf1bf99,0xbc795a,0x875645,0xc78f68,0x9f6857].map(c=>mat(c));
function part(root:Group,m:Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,g:BufferGeometry=box){
 const o=new Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);root.add(o);return o;
}
export function cruiser(i:number,warden:boolean){
 const root=new Group(), paint=warden?trim:carColors[i%carColors.length];
 const variant=i%3;
 const tall=variant===1&&!warden;
 const cabin=tall?.68:.52;
 const body=part(root,paint,0,.57,0,1.83,.51,3.73);
 body.castShadow=warden;
 part(root,trim,0,.38,0,1.91,.22,3.83);
 part(root,windows,0,.86+cabin/2,-.23,1.55,cabin,1.64);
 part(root,paint,0,.9+cabin,-.25,1.48,.095,1.46);
 part(root,paint,0,.84,.99,1.79,.09,.68);
 for(const sign of [-1,1]){
  part(root,rubber,sign*.87,.35,.98,1,1,1,wheel);
  part(root,rubber,sign*.87,.35,-1.12,1,1,1,wheel);
  part(root,headlight,sign*.63,.61,1.88,.36,.11,.06);
  part(root,taillight,sign*.62,.60,-1.88,.36,.10,.06);
  part(root,trim,sign*.89,1.08,.23,.2,.09,.16);
  if(warden)part(root,stripe,sign*.919,.68,0,.04,.14,2.02);
 }
 const lights=warden?[part(root,aqua,-.25,1.55,-.15,.38,.1,.22),part(root,violet,.25,1.55,-.15,.38,.1,.22)]:[];
 let tag:Mesh|undefined;
 if(warden){
  const halo=new MeshBasicMaterial({color:0x62efff,transparent:true,opacity:.62,depthWrite:false});
  tag=part(root,halo,0,.07,0,1,1,1,ring);
 }
 return {root,lights,tag};
}
export function resident(i:number){
 const root=new Group(), shirt=personColors[i%personColors.length],skin=skins[i%skins.length];
 const bob=new Group();root.add(bob);
 part(bob,shirt,0,1.14,0,.49,.62,.29);
 part(bob,skin,0,1.64,.01,.37,.43,.35,sphere);
 part(bob,trim,0,1.76,-.025,.38,.24,.37,sphere);
 if(i%3===0)part(bob,shirt,0,1.74,.19,.29,.05,.23);
 const legs=[-.122,.122].map(x=>{
  const p=new Group();p.position.set(x,.84,0);bob.add(p);
  part(p,trim,0,-.33,0,.16,.62,.17);
  part(p,stripe,0,-.69,.07,.17,.12,.30);
  return p;
 });
 const arms=[-.31,.31].map(x=>{
  const p=new Group();p.position.set(x,1.40,0);bob.add(p);
  part(p,shirt,0,-.105,0,.12,.27,.14);
  part(p,skin,0,-.35,0,.105,.28,.11);
  return p;
 });
 if(i%4===0){part(bob,trim,0,1.19,-.19,.34,.44,.20);}
 return {root,bob,legs,arms};
}
