import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Killer } from '@nightfall/shared'

// The blade profile is in the YZ plane. A continuous bevel carries highlights
// along the cutting edge. Small metalwork shares one batch.
export function weapon(kind:Killer,texture:T.Texture,normal:T.Texture){
  const root=new T.Group()
  const metal=new T.MeshStandardMaterial({color:0x8a9a9f,metalness:.42,roughness:.31})
  const steel=new T.MeshStandardMaterial({map:texture,normalMap:normal,normalScale:new T.Vector2(.48,.48),
    roughness:.39,metalness:.33,color:0xd2e3ec})
  steel.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 oil=texture2D(map,vMapUv).rgb;
      float age=smoothstep(.05,.56,oil.r-oil.g);
      vec3 patina=mix(vec3(.26,.36,.42)*(.31+oil.r),vec3(.21,.043,.013),age*.85);
      diffuseColor.rgb*=patina+vec3(.18)*smoothstep(.78,.99,abs(normalize(vNormal).y));
    `)
  }
  const spine=new T.MeshStandardMaterial({color:0x645045,map:texture,roughness:.62,metalness:.2})
  const rust=new T.MeshStandardMaterial({color:0x96392b,map:texture,roughness:.72})
  const parts=new Map<T.Material,T.BufferGeometry[]>()
  function add(g:T.BufferGeometry,m:T.Material){
    if(!parts.has(m))parts.set(m,[])
    if(!g.index)g.setIndex(Array.from({length:g.getAttribute('position').count},(_,i)=>i))
    parts.get(m)!.push(g)
  }
  function sweep(points:number[][],radius:number,m:T.Material){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(p[0],p[1],p[2])))
    add(new T.TubeGeometry(path,18,radius,7),m)
  }
  const reaper=kind==='trapper'
  const thin=kind==='veil'
  const split=kind==='riven'
  const width=thin?.057:split?.116:.091
  const length=thin?.86:reaper?.97:1
  const shape=new T.Shape()
  shape.moveTo(0,-width*.63)
  shape.lineTo(.25,-width)
  if(reaper){
    shape.quadraticCurveTo(.94,-width,1.02,.012)
    shape.bezierCurveTo(1.11,.22,.94,.33,.77,.30)
    shape.quadraticCurveTo(1,.17,.84,width*.66)
  }else if(thin){
    shape.bezierCurveTo(.52,-.04,.75,-.086,length,.098)
    shape.quadraticCurveTo(.76,.022,.67,width)
  }else if(split){
    shape.lineTo(.94,-width*1.3)
    shape.lineTo(1.065,-.066)
    shape.lineTo(.92,-.014)
    shape.lineTo(1.04,.093)
    shape.lineTo(.83,width*1.18)
  }else{
    shape.quadraticCurveTo(.95,-.114,1,-.032)
    shape.lineTo(.947,width)
    shape.lineTo(.88,width)
  }
  if(kind==='warden'||split){
    for(let i=0;i<14;i++){
      const y=.836-i*.039
      shape.lineTo(y,width)
      shape.lineTo(y-.02,width-.026)
      shape.lineTo(y-.036,width+.013)
    }
  }else shape.quadraticCurveTo(.58,width*1.4,.27,width)
  shape.lineTo(.13,width*.56)
  shape.lineTo(0,width*.56)
  shape.closePath()
  for(const y of thin?[]:[.37,.51,.65,.79]){
    const hole=new T.Path()
    hole.absarc(y,-width*.13,.019,0,Math.PI*2,true)
    shape.holes.push(hole)
  }
  const main=new T.ExtrudeGeometry(shape,{depth:.019,bevelSegments:2,bevelSize:.005,bevelThickness:.006,curveSegments:10})
  const uv=main.getAttribute('uv')
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*1.7,uv.getY(i)*1.7)
  // Rotate local X into up, local Y into depth.
  main.translate(0,0,-.0095).rotateY(Math.PI/2).rotateX(Math.PI/2)
  add(main,steel)
  for(const s of [-1,1]){
    const x=s*.0165
    const z=width*.69
    sweep([[x,.03,-z*.5],[x,.23,-z],[x,.68,-z],[x,thin?.73:.86,-z*.94]],.008,metal)
    for(let j=0;j<5;j++){
      const y=.05+j*.054
      add(new T.CylinderGeometry(.013,.011,.009,10).rotateZ(Math.PI/2).translate(x*1.56,y,-z*.86),metal)
    }
    if(!thin)sweep([[x,.32,width*.51],[x,.62,width*.7],[x,.82,width*.58]],.004,rust)
  }
  sweep([[0,-.024,-.18],[0,.026,-.095],[0,.023,.108],[0,.088,.16]],.023,metal)
  add(new T.CylinderGeometry(.04,.046,.39,12).translate(0,-.17,0),spine)
  for(let i=0;i<13;i++)add(new T.TorusGeometry(.041,.007,5,12).rotateX(1.48).translate(0,-.021-i*.024,0),rust)
  for(const [material,geos] of parts){
    const geo=mergeGeometries(geos)
    const mesh=new T.Mesh(geo,material)
    mesh.frustumCulled=false
    root.add(mesh)
    for(const part of geos)part.dispose()
  }
  root.scale.setScalar(.81)
  return root
}
