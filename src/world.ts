import * as T from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import type {Context, Vec, World} from "./contract";
import {bounds,clamp} from "./contract";
import {district,ground as floor,GRID_X,GRID_Z,onRoad,plots,reserved,roadLoops,roadWidth,shore,spawn} from "./world/geography";

const TAU=2*Math.PI;
const random=(seed:number)=>()=>{seed=Math.imul(seed,1664525)+1013904223|0;return(seed>>>0)/4294967296;};
const hash=(a:number,b:number)=>((Math.imul(a|0,43_758_545)^Math.imul(b|0,225_356_017))>>>0);
type Geo="box"|"cone"|"trunk"|"leaf"|"sphere";
type Material="solid"|"concrete"|"road"|"glass"|"emissive"|"foliage";
type Cell={root:T.Group;detail:Map<string,{geo:Geo;material:Material;objects:{matrix:T.Matrix4;color:T.Color}[]}>};
interface Obstacle {x:number;z:number;w:number;d:number;r:number}
const terrainColor=(x:number,z:number,y:number)=>{
  const coast=shore(z)-x;
  if(coast<15||y<-1)return new T.Color(0x57a79d);
  if(coast<72)return new T.Color(0xcfb784).lerp(new T.Color(0xead8ac),clamp((coast-16)/58,0,1));
  if(z>399&&x>-280&&x<275)return new T.Color(y<0?0x60896b:0x7a9863);
  if(x<-103||z>140||Math.abs(z)>345)return new T.Color(0x7c996a);
  return new T.Color(0xaeb092);
};
const terrainVS=`varying vec3 vDirection; void main(){vDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const skyFS=`uniform vec3 zenith,horizon,sunColor,sunDirection;uniform float daylight;varying vec3 vDirection;
void main(){vec3 d=normalize(vDirection);float h=clamp(d.y,0.,1.);vec3 c=mix(horizon,zenith,pow(h,.54));
float sd=max(0.,dot(d,sunDirection));c+=sunColor*(pow(sd,36.)*.28+smoothstep(.99972,.99993,sd)*2.1);
vec3 s=floor(d*532.);float stars=step(.9978,fract(sin(dot(s,vec3(123.1,329.7,77.4)))*43758.54));
c+=stars*(1.-daylight)*smoothstep(.02,.15,h)*vec3(.42,.53,.70);
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
const waterVS=`uniform float t;varying vec2 p;varying vec3 world;
void main(){vec3 w=(modelMatrix*vec4(position,1.)).xyz;p=w.xz;w.y+=sin(w.x*.12+t*1.8)*.14+cos(w.z*.19+w.x*.11-t*1.1)*.09;world=w;
gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
const waterFS=`uniform float t,daylight, storm;uniform vec3 fogColor;varying vec2 p;varying vec3 world;
void main(){float coast=384.+11.*sin(p.y/115.)+25.*sin(p.y/471.);float depth=smoothstep(0.,125.,p.x-coast-4.);
float w=sin(p.x*.31+p.y*.21-t*1.3)*sin(p.y*.49+t*.9)+sin(p.x*.77-p.y*.12+t*1.4)*.32;
float shoreline=1.-smoothstep(2.,12.,abs(p.x-coast+6.));
float foam=shoreline*smoothstep(.52,.92,sin((p.x-coast)*.52-t*2.5+w*.8))*.42;
vec3 c=mix(vec3(.06,.53,.44),vec3(.015,.20,.31),depth);c+=vec3(.17,.24,.22)*max(w-.48,0.)*.65;
c=mix(c,vec3(.66,.79,.74),foam);c*=mix(.17,1.,daylight)*mix(1.,.66,storm);
float df=length(cameraPosition-world);c=mix(c,fogColor,1.-exp(-df*df*.00000052));
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export async function createWorld(ctx:Context):Promise<World>{
  const {scene,state,bus,camera}=ctx;
  const island=new T.Group();island.name="Leonida terrain and landmarks";scene.add(island);
  const cells=new Map<string,Cell>();
  const obstacles=new Map<string,Obstacle[]>();
  const bucket=(x:number,z:number)=>`${x},${z}`;
  function addObstacle(o:Obstacle){
    const radius=Math.hypot(o.w,o.d)/2;
    for(let x=Math.floor((o.x-radius)/64);x<=Math.floor((o.x+radius)/64);x++){
      for(let z=Math.floor((o.z-radius)/64);z<=Math.floor((o.z+radius)/64);z++){
        const key=bucket(x,z),data=obstacles.get(key)??[];data.push(o);obstacles.set(key,data);
      }
    }
  }
  const geometries:Record<Geo,T.BufferGeometry>={
    box:new T.BoxGeometry(1,1,1),cone:new T.ConeGeometry(.5,1,6),trunk:new T.CylinderGeometry(.42,.5,1,7),leaf:new T.ConeGeometry(.5,1,5),sphere:new T.IcosahedronGeometry(.5,1),
  };
  const materials:Record<Material,T.MeshStandardMaterial>={
    solid:new T.MeshStandardMaterial({roughness:.75}),concrete:new T.MeshStandardMaterial({roughness:.87}),road:new T.MeshStandardMaterial({roughness:.84}),
    glass:new T.MeshStandardMaterial({metalness:.13,roughness:.25}),emissive:new T.MeshStandardMaterial({roughness:.55,emissive:0xbccff0,emissiveIntensity:.18}),
    foliage:new T.MeshStandardMaterial({roughness:.89}),
  };
  const temp=new T.Object3D(),col=new T.Color();
  const cellSize=250;
  function cell(x:number,z:number){
    const ix=Math.floor((x+bounds)/cellSize),iz=Math.floor((z+bounds)/cellSize);
    const key=bucket(ix,iz);
    if(!cells.has(key)){
      const root=new T.Group();root.name=`Cell ${ix},${iz}`;
      root.userData={x:ix*cellSize-bounds+125,z:iz*cellSize-bounds+125};
      island.add(root);cells.set(key,{root,detail:new Map()});
    }
    return cells.get(key)!;
  }
  function part(x:number,y:number,z:number,w:number,h:number,d:number,c:T.ColorRepresentation,material:Material="solid",geo:Geo="box",ry=0,rz=0,rx=0){
    const group=cell(x,z);
    const key=material+"/"+geo;
    let batch=group.detail.get(key);
    if(!batch){batch={material,geo,objects:[]};group.detail.set(key,batch);}
    temp.position.set(x,y,z);temp.rotation.set(rx,ry,rz);temp.scale.set(w,h,d);temp.updateMatrix();
    batch.objects.push({matrix:temp.matrix.clone(),color:col.set(c).clone()});
  }

  const terrainMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.95});
  for(let ix=0;ix<16;ix++)for(let iz=0;iz<16;iz++){
    const cx=ix*cellSize-bounds+125,cz=iz*cellSize-bounds+125;
    const lod=new T.LOD();
    lod.position.set(cx,0,cz);
    for(const [N,distance] of [[30,0],[15,315],[5,585],[1,870]]){
      const g=new T.PlaneGeometry(cellSize,cellSize,N,N);
      g.rotateX(-Math.PI/2);
      const p=g.attributes.position;const colors=new Float32Array(p.count*3);
      for(let i=0;i<p.count;i++){
        const x=p.getX(i)+cx,z=p.getZ(i)+cz,y=floor(x,z);
        p.setY(i,y-.045);
        const v=terrainColor(x,z,y);
        // Restrained, continuous mottling; coordinates agree across adjacent tiles.
        v.multiplyScalar(.955+.028*Math.sin(x*.116+z*.21)+.019*Math.sin(z*.08-x*.036));
        v.toArray(colors,i*3);
      }
      g.setAttribute("color",new T.BufferAttribute(colors,3));g.computeVertexNormals();
      const object=new T.Mesh(g,terrainMat);object.receiveShadow=true;
      lod.addLevel(object,distance,.035);
    }
    cell(cx,cz).root.add(lod);
  }

  function road(x1:number,z1:number,x2:number,z2:number,w=roadWidth,color=0x374652){
    const x=(x1+x2)/2,z=(z1+z2)/2,len=Math.hypot(x1-x2,z1-z2);const a=Math.atan2(x2-x1,z2-z1);
    const sx=Math.cos(a),sz=-Math.sin(a),ux=Math.sin(a),uz=Math.cos(a);
    const y=floor(x,z)+.038;
    part(x,y-.015,z,w,.12,len,color,"road","box",a);
    for(const k of [-1,1]){
      part(x+k*sx*(w/2+1.3),y+.005,z+k*sz*(w/2+1.3),2.43,.135,len,0xbcc0b3,"concrete","box",a);
      part(x+k*sx*(w/2-.56),y+.05,z+k*sz*(w/2-.56),.13,.022,len,0x9c9b83,"concrete","box",a);
    }
    for(let d=-len/2+10;d<len/2-8;d+=10){
      part(x+d*ux,y+.054,z+d*uz,.18,.012,4.3,0xe9bd73,"concrete","box",a);
    }
  }
  for(const x of GRID_X)for(let i=0;i<GRID_Z.length-1;i++)road(x,GRID_Z[i],x,GRID_Z[i+1],Math.abs(x)===288?15:13);
  for(const z of GRID_Z)for(let i=0;i<GRID_X.length-1;i++)road(GRID_X[i],z,GRID_X[i+1],z,Math.abs(z)>=336?15:13);
  for(const x of GRID_X)for(const z of GRID_Z){
    part(x,.049,z,13,.1,13,0x394751,"road");
    for(const dir of [-1,1])for(let stripe=0;stripe<6;stripe++){
      const d=(stripe-2.5)*1.26;
      part(x+d,.116,z+dir*7.9,.54,.012,2.0,0xd6d8cb,"concrete");
      part(x+dir*7.9,.116,z+d,2,.012,.54,0xd6d8cb,"concrete");
    }
  }

  function palm(x:number,z:number,size:number,seed:number){
    const y=floor(x,z),r=random(seed),h=6.9*size;const tilt=(r()-.5)*.34;
    part(x,y+h*.47,z,.44*size,h,.44*size,0x8d7453,"solid","trunk",0,tilt);
    const px=x-Math.sin(tilt)*h*.46;const cy=y+h*.91;
    for(let i=0;i<8;i++){
      const a=(i+r()*.21)*TAU/8,l=(2.3+r()*.7)*size;
      const color=[0x5a984f,0x396d48,0x7dac57,0x6b9c58][i%4];
      const xx=px+Math.cos(a)*l*.48,zz=z+Math.sin(a)*l*.48;
      part(xx,cy-.15*size,zz,.63*size,l,.2*size,color,"foliage","leaf", -a,1.28);
      part(xx+Math.cos(a)*l*.4,cy-.47*size,zz+Math.sin(a)*l*.4,.55*size,l*.71,.14*size,color,"foliage","leaf",-a,1.85);
    }
  }

  function lamp(x:number,z:number,side=1){
    const y=floor(x,z),c=0x394757;
    part(x,y+2.7,z,.13,5.4,.13,c,"solid","trunk");
    part(x+side*.67,y+5.3,z,1.45,.1,.1,c);
    part(x+side*1.3,y+5.21,z,.58,.12,.32,0xe8d1a3,"emissive");
  }
  for(const x of [-192,-96,0,96,192,288])for(let z=-316;z<335;z+=20){
    if(GRID_Z.some(q=>Math.abs(q-z)<10))continue;
    for(const side of [-1,1]){
      const xx=x+side*8.4;
      if(reserved(xx,z,2))continue;
      if((z/20|0)%2)lamp(xx,z,-side); else palm(xx,z,.66+(hash(xx,z)%7)*.055,hash(xx,z));
    }
  }

  function building(x:number,z:number,w:number,d:number,h:number,seed:number){
    const y=floor(x,z),r=random(seed);
    const strip=district(x,z)==="Sunset Neon Strip",tall=h>26;
    const hue=strip?[0xd2b1b7,0xdcc6a5,0x9cabba,0xbe9db3]:[0xa3afad,0xb6b1a5,0xa5bcc0,0xccb9a6];
    const body=hue[Math.floor(r()*4)],glass=strip?0x485773:0x4d6f80,roof=0xa5ab9d;
    part(x,y+.02,z,w+4.3,.14,d+3.6,0xacaea5,"concrete");
    part(x,y+h/2,z,w,h,d,body);
    part(x,y+h+.35,z,w+1,.8,d+1,roof);
    addObstacle({x,z,w,d,r:0});
    if(tall){
      part(x,y+h+2.1,z,w*.54,3.8,d*.61,0x9ba9ac);
      part(x+w*.17,y+h+4.5,z,.25,4,.25,0x657786);
      for(const edge of [-1,1]){
        for(let yy=3;yy<h-1;yy+=3.6){
          part(x,y+yy,z+edge*(d*.5+.018),w*.87,1.66,.054,glass,"glass");
          part(x+edge*(w*.5+.018),y+yy,z,.054,1.66,d*.84,glass,"glass");
        }
        for(let n=-1;n<=1;n++) {
          part(x+n*w*.27,y+h*.5,z+edge*(d*.5+.07),.43,h,.09,0x8d9eaa);
          part(x+edge*(w*.5+.07),y+h*.5,z+n*d*.27,.09,h,.43,0x8d9eaa);
        }
      }
    }else{
      for(const k of [-1,1])for(let n=-1;n<=1;n++){
        part(x+n*w*.26,y+Math.min(2.45,h*.59),z+k*(d/2+.031),w*.17,Math.min(1.95,h*.52),.08,glass,"glass");
        if(h>7)part(x+n*w*.26,y+5.6,z+k*(d/2+.031),w*.16,1.35,.084,glass,"glass");
      }
      part(x,y+Math.min(3.5,h*.74),z+d*.54,w*.84,.2,1.55,strip?0x82628f:0x687f75);
      if(strip){
        part(x-w*.31,y+h*.63,z+d*.50+.12,w*.42,.25,.18,0xf68cc8,"emissive");
        part(x+w*.32,y+h*.46,z+d*.50+.12,.18,h*.48,.18,0x74e6dc,"emissive");
      }else{
        part(x,y+h+.38,z,w*.55,1.13,d*.60,0x9d6f5c,"solid","cone",Math.PI*.25);
      }
      const xx=x+w/2+3;
      if(!reserved(xx,z,2))palm(xx,z,.7,seed^3541);
    }
  }
  for(let ci=0;ci<GRID_X.length-1;ci++)for(let cj=0;cj<GRID_Z.length-1;cj++){
    const x0=GRID_X[ci],z0=GRID_Z[cj];const r=random(hash(ci,cj)+151010);
    for(let ix=0;ix<2;ix++)for(let iz=0;iz<2;iz++){
      const x=x0+24+ix*48+(r()-.5)*7,z=z0+25+iz*46+(r()-.5)*7;
      const centralCity=x>-125&&x<189&&z>=-48&&z<120;
      const strip=z>-220&&z<-48&&x>-145&&x<230;
      const w=centralCity?17+r()*10:13+r()*8,d=centralCity?16+r()*11:11+r()*9;
      if(reserved(x,z,Math.max(w,d)/2-4))continue;
      if(r()<.14){
        part(x,.04,z,28,.12,26,0x85a477,"foliage");
        for(let i=0;i<3;i++)palm(x-9+i*9,z+7,.73+r()*.28,hash(x+i,z));
        continue;
      }
      const h=centralCity?24+r()*51:strip?7+r()*7:4+r()*4;
      building(x,z,w,d,h,hash(x,z));
    }
  }
  // Building reservations use the entrance conventions also consumed by the interiors module.
  for(const p of plots){
    const r=p.rotation??0;addObstacle({x:p.x-7*Math.sin(r),z:p.z-7*Math.cos(r),w:13,d:11,r});
  }

  // Grand beach promenade, striped boardwalk planks, lifeguard kiosks and pier.
  part(336,.04,0,9,.12,613,0xa7a08d,"concrete");
  for(let z=-296;z<=295;z+=7){
    if(!reserved(339,z,1)){
      part(337,.105,z,7.1,.08,3.09,0xb3a78f,"concrete");
      if(z%4===0)palm(344,z,.65+(hash(344,z)%4)*.05,hash(344,z));
    }
  }
  for(let i=0;i<12;i++){
    const z=-268+i*46,x=shore(z)-27;
    part(x,.1,z,4,.17,4,0xc79e7a,"concrete");
    part(x,1.36,z,.08,2.47,.08,0xebe2cb,"solid","trunk");
    part(x,2.47,z,4.35,.79,4.35,[0x5da7b8,0xe77e8a,0xe0ba63][i%3],"solid","cone");
    part(x+.85,.41,z+1.25,.7,.18,1.8,0xe1c39b);
  }
  for(let i=0;i<33;i++){
    const x=348+i*3.3,z=-30;
    part(x,.29,z,3.24,.3,6.4,0x9f8b73,"concrete");
    part(x,.83,z-3.25,3.24,.12,.13,0x6e7e83);part(x,.83,z+3.25,3.24,.12,.13,0x6e7e83);
    if(i%4===0){part(x,-1.3,z-2.6,.4,2.9,.4,0x788a83,"solid","trunk");part(x,-1.3,z+2.6,.4,2.9,.4,0x788a83,"solid","trunk");}
  }
  // Wetland botanical clusters, boardwalk marker banks and the barrier-island dune line.
  const landscape=random(775217);
  for(let i=0;i<375;i++){
    const x=-1430+landscape()*1780,z=-1470+landscape()*3470;
    if(floor(x,z)<-.55||onRoad(x,z,6)||reserved(x,z,5)||(Math.abs(x)<290&&Math.abs(z)<335))continue;
    if(landscape()>.63)palm(x,z,.53+landscape()*.65,i+4820);
    else {
      const y=floor(x,z),h=1.4+landscape()*2.8;
      part(x,y+h*.46,z,.21,h,.23,0x827755,"solid","trunk");
      for(let k=0;k<3;k++)part(x+(k-1)*.78,y+h*.7+k*.21,z-.8+landscape()*1.5,2.25+landscape(),1.25+landscape(),2.6,[0x5d8a5a,0x507953,0x669157][k],"foliage","sphere");
    }
  }

  const signs:T.Texture[]=[];
  function sign(x:number,z:number,label:string,kicker:string,accent:string,angle=0,scale=1){
    const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=256;
    const c=canvas.getContext("2d"); if(!c)return;
    c.fillStyle="#112735";c.fillRect(0,0,1024,256);
    c.fillStyle=accent;c.fillRect(13,15,10,227);c.fillRect(1001,15,10,227);
    c.strokeStyle="#527b82";c.lineWidth=3;c.strokeRect(24,15,976,226);
    c.font="600 35px system-ui";c.fillStyle="#97c6c7";c.textAlign="center";c.fillText(kicker,512,72,920);
    c.font="800 82px system-ui";c.fillStyle="#fff2d2";c.fillText(label,512,177,920);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;signs.push(texture);
    const y=floor(x,z);
    const geo=new T.PlaneGeometry(13*scale,3.25*scale),mat=new T.MeshBasicMaterial({map:texture});
    const panel=new T.Mesh(geo,mat),back=new T.Mesh(geo,mat);
    panel.rotation.y=angle;panel.position.set(x,y+5.3*scale,z);
    back.rotation.y=angle+Math.PI;back.position.set(x-Math.sin(angle)*.03,y+5.3*scale,z-Math.cos(angle)*.03);
    cell(x,z).root.add(panel,back);
    for(const sign of [-1,1])part(x+Math.cos(angle)*5.25*scale*sign,y+2.3*scale,z-Math.sin(angle)*5.25*scale*sign,.26,4.6*scale,.26,0x45596b,"solid","trunk");
  }
  sign(35,55,"MARINA DISTRICT","WELCOME TO LEONIDA","#fbc287",Math.PI,.73);
  sign(322,-42,"OCEANSIDE","BOARDWALK  /  BEACH","#66d5cb",Math.PI/2);
  sign(40,-155,"AFTERGLOW","SUNSET STRIP","#e48cc7");
  sign(-191,281,"CORAL PARK","RESIDENTIAL DISTRICT","#b7cf87",Math.PI/2);
  sign(113,376,"MANGROVE RESERVE","BOARDWALK & FIELD STATION","#9dd6a6");
  sign(-270,-298,"LEONIDA LOOP","COASTAL HIGHWAY","#8fbad5");
  // Spawn plaza, planted edges, benches, ramped outdoor steps and the marina fountain.
  part(25,.012,65,30,.11,23,0xb2b7ad,"concrete");
  for(const x of [13,37]){
    part(x,.13,68,4.8,.25,5.8,0xa2b290,"concrete");
    part(x,.26,68,4.5,.08,5.5,0x789d68,"foliage");
    palm(x,68,1,hash(x,68));
    part(x,.53,72,3.2,.13,.68,0x7c7270);
    part(x,.77,72.23,3.2,.4,.13,0x7c7270);
  }
  part(25,.23,75,3.8,.45,3.8,0x869f9d,"concrete","trunk");
  part(25,.47,75,3.44,.07,3.44,0x68adac,"glass","trunk");
  part(25,.66,75,.41,.45,.41,0x99a6a5,"concrete","trunk");

  for(const cell of cells.values())for(const group of cell.detail.values()){
    const mesh=new T.InstancedMesh(geometries[group.geo],materials[group.material],group.objects.length);
    group.objects.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
    mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();
    cell.root.add(mesh);
  }
  for(const g of cells.values())g.detail.clear();

  const hemi=new T.HemisphereLight(0xc2e9fa,0x647373,1.5),sun=new T.DirectionalLight(0xffdabb,2.1);
  const fill=new T.DirectionalLight(0xc2ddff,.18);fill.position.set(-10,-1,-9);
  island.add(hemi,sun,fill);
  const fog=new T.FogExp2(0xadcfcd,.00072);scene.fog=fog;
  scene.background=new T.Color(0xa1c5ce);
  const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{
    zenith:{value:new T.Color(0x2f78b7)},horizon:{value:new T.Color(0xbfe1db)},
    sunColor:{value:new T.Color(0xffca89)},sunDirection:{value:new T.Vector3(.5,.6,.4).normalize()},daylight:{value:1},
  },vertexShader:terrainVS,fragmentShader:skyFS});
  const sky=new T.Mesh(new T.SphereGeometry(Math.min(1850,camera.far*.86),32,20),skyMat);sky.frustumCulled=false;sky.renderOrder=-10;
  island.add(sky);
  const waterMat=new T.ShaderMaterial({depthWrite:true,uniforms:{daylight:{value:1},t:{value:0},storm:{value:0},fogColor:{value:fog.color}},vertexShader:waterVS,fragmentShader:waterFS});
  const waterGeo=new T.PlaneGeometry(4400,4600,135,145);waterGeo.rotateX(-Math.PI/2);
  const water=new T.Mesh(waterGeo,waterMat);water.position.set(750,-1.25,0);island.add(water);
  const rainRand=random(503960);const N=780;
  const rainSeed=Array.from({length:N},()=>({x:rainRand()*86-43,y:rainRand()*35,z:rainRand()*86-43,v:23+rainRand()*19}));
  const drops=new Float32Array(N*6);const dropGeo=new T.BufferGeometry();
  const dropBuffer=new T.BufferAttribute(drops,3);dropBuffer.setUsage(T.DynamicDrawUsage);dropGeo.setAttribute("position",dropBuffer);
  const rainMat=new T.LineBasicMaterial({color:0xadd0de,transparent:true,opacity:0,depthWrite:false});
  const rain=new T.LineSegments(dropGeo,rainMat);rain.frustumCulled=false;island.add(rain);

  // Rapier owns dynamic harbor prop motion. The player uses the same gravity scalar
  // and a local kinematic controller; this demonstration is not a whole-city rigid-body sim.
  let rigid:RAPIER.World|undefined;
  const moving:{mesh:T.Mesh;body:RAPIER.RigidBody;initial:Vec}[]=[];
  try{
    await RAPIER.init();
    rigid=new RAPIER.World({x:0,y:-Math.abs(state.gravity||9.81),z:0});
    const pad=rigid.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(12,-.1,97));
    rigid.createCollider(RAPIER.ColliderDesc.cuboid(8,.1,8),pad);
    for(let i=0;i<4;i++){
      const mesh=new T.Mesh(geometries.box,materials.solid.clone());
      (mesh.material as T.MeshStandardMaterial).color.set([0xd8ac74,0xa48662,0x7f9a93,0x97a9a6][i]);
      const x=9+i*1.3,z=96+i*.55,y=1.2+i*.5;
      mesh.position.set(x,y,z);mesh.scale.set(.82,.82,.82);island.add(mesh);
      const body=rigid.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,y,z));
      rigid.createCollider(RAPIER.ColliderDesc.cuboid(.41,.41,.41).setRestitution(.27),body);
      body.setAngvel({x:i*.18,y:i*.12,z:-i*.21},true);
      moving.push({mesh,body,initial:{x,y,z}});
    }
  }catch{/* The deterministic kinematic world remains usable if WASM is unavailable. */}

  function gravity(number:number){
    if(!rigid||!Number.isFinite(number))return;rigid.gravity={x:0,y:-Math.abs(number),z:0};
    for(const {body,initial} of moving){body.setTranslation(initial,true);body.setLinvel({x:0,y:0,z:0},true);body.wakeUp();}
  }
  function blocked(x:number,z:number,r:number){
    if(state.interior)return false;
    if(Math.abs(x)+r>bounds||Math.abs(z)+r>bounds)return true;
    const pad=Math.max(0,r),known=new Set<Obstacle>();
    for(let ix=Math.floor((x-pad)/64);ix<=Math.floor((x+pad)/64);ix++)
      for(let iz=Math.floor((z-pad)/64);iz<=Math.floor((z+pad)/64);iz++)
        for(const o of obstacles.get(bucket(ix,iz))??[]) {
          if(known.has(o))continue;known.add(o);
          const dx=x-o.x,dz=z-o.z,s=Math.sin(o.r),c=Math.cos(o.r);
          const u=Math.max(0,Math.abs(c*dx-s*dz)-o.w/2),v=Math.max(0,Math.abs(s*dx+c*dz)-o.d/2);
          if(Math.hypot(u,v)<=pad)return true;
        }
    return false;
  }
  let t=0,visibilityClock=100,lastInterior:boolean|null=null,weatherBlend=0,wetness=0,fogBlend=.00072,lastGravity=state.gravity;
  const daySky=new T.Color(0x2f80c5),nightSky=new T.Color(0x081426),dayFog=new T.Color(0xbdcfc8),nightFog=new T.Color(0x303956),stormFog=new T.Color(0x7e96a5),goldFog=new T.Color(0xefa483),warm=new T.Color(0xffbe83),white=new T.Color(0xffe8c8);
  const offWeather=bus.on("weather",w=>{state.weather=w;});const offGravity=bus.on("gravity",value=>{gravity(value);lastGravity=value;});
  function update(dt:number){
    t+=dt;state.time=((state.time||0)+(state.playing ? dt:0)+1440)%1440;
    const inside=Boolean(state.interior);
    if(inside!==lastInterior){island.visible=!inside;scene.fog=inside?null:fog;lastInterior=inside;visibilityClock=100;}
    if(inside)return;
    visibilityClock+=dt;
    if(visibilityClock>.22){
      visibilityClock=0;
      const x=camera.position.x,z=camera.position.z;
      for(const {root} of cells.values()){
        const d=Math.hypot(root.userData.x-x,root.userData.z-z);
        // Dormant cells are excluded from rendering; visible terrain also uses four distance LODs.
        root.visible=d<1230;
      }
    }
    const theta=(state.time-360)*TAU/1440,above=Math.sin(theta);
    const light=clamp((above+.19)*3.55,.13,1),gold=clamp(1-Math.abs(above)*2.5,0,1)*light;
    const weather=state.weather;
    weatherBlend+=((weather==="storm"?.9:weather==="rain"?.58:weather==="fog"?.3:0)-weatherBlend)*Math.min(1,dt*1.4);
    wetness+=((weather==="rain"||weather==="storm"?1:0)-wetness)*Math.min(1,dt*1.9);
    const flash=weather==="storm"&&(typeof matchMedia==="undefined"||!matchMedia("(prefers-reduced-motion: reduce)").matches)?Math.max(0,(t%14.1-13.93)*5.5):0;
    fogBlend+=((weather==="fog"?.0026:.00072+weatherBlend*.0009)-fogBlend)*Math.min(1,dt*1.45);
    fog.density=fogBlend;
    fog.color.copy(nightFog).lerp(dayFog,light).lerp(goldFog,gold*.46).lerp(stormFog,weatherBlend*.8);
    (scene.background as T.Color).copy(fog.color);
    sky.position.copy(camera.position);
    const uniforms=skyMat.uniforms;
    uniforms.zenith.value.copy(nightSky).lerp(daySky,light*(1-weatherBlend*.65));
    uniforms.horizon.value.copy(fog.color);
    uniforms.daylight.value=light;
    uniforms.sunColor.value.copy(warm).lerp(white,1-gold).multiplyScalar(light*(1-weatherBlend*.93));
    uniforms.sunDirection.value.set(Math.cos(theta)*.88,Math.max(-.23,above),-.39).normalize();
    sun.position.copy(uniforms.sunDirection.value).multiplyScalar(250);
    sun.intensity=2.28*light*(1-weatherBlend*.79)+flash*2.4;
    sun.color.copy(white).lerp(warm,gold*.79);
    hemi.intensity=.58+light*.94+flash*.7;fill.intensity=.2+(1-light)*.32;
    materials.road.roughness=.90-wetness*.44;
    materials.glass.roughness=.32-wetness*.19;
    materials.emissive.emissiveIntensity=.10+Math.max(0,1-light)*.48;
    waterMat.uniforms.t.value=t;waterMat.uniforms.daylight.value=light;waterMat.uniforms.storm.value=weatherBlend;
    rain.visible=wetness>.015;rainMat.opacity=wetness*(weather==="storm"?.53:.33);
    if(rain.visible){
      rain.position.set(camera.position.x,camera.position.y-5,camera.position.z);
      for(let i=0;i<N;i++){
        const {x,y,z,v}=rainSeed[i];const yy=((y-t*v)%35+35)%35;
        drops.set([x+yy*.075,yy,z, x+yy*.075+.09,yy+.65,z+.04],i*6);
      }
      dropBuffer.needsUpdate=true;
    }
  }
  function fixed(dt:number){
    if(!rigid||state.interior)return;
    if(state.gravity!==lastGravity){gravity(state.gravity);lastGravity=state.gravity;}
    rigid.timestep=Math.min(.05,Math.max(1/240,dt));rigid.step();
    for(const {mesh,body} of moving){
      const p=body.translation(),q=body.rotation();
      mesh.position.set(p.x,p.y,p.z);mesh.quaternion.set(q.x,q.y,q.z,q.w);
    }
  }
  const world:World={
    ground:(x,z)=>state.interior?0:floor(x,z),blocked,district,roadLoops,plots,spawn:{...spawn},gravity,
    landing:(p)=>!blocked(p.x,p.z,.4),
    fixed,update,dispose(){
      offWeather();offGravity();rigid?.free();
      for(const texture of signs)texture.dispose();
      const seen=new Set<T.Material|T.BufferGeometry>();
      island.traverse(obj=>{
        if(!(obj instanceof T.Mesh||obj instanceof T.LineSegments))return;
        if(!seen.has(obj.geometry)){obj.geometry.dispose();seen.add(obj.geometry);}
        const mats=Array.isArray(obj.material)?obj.material:[obj.material];
        for(const m of mats)if(!seen.has(m)){m.dispose();seen.add(m);}
      });
      island.removeFromParent();
    }
  };
  update(0);return world;
}
