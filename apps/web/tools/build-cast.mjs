// Original Nightfall field gear. Run from the repository root with Node.
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { headgear } from './masks.mjs'
import { animations } from './gait.mjs'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { mkdirSync, writeFileSync } from 'node:fs'

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) { this.result = await blob.arrayBuffer(); this.onloadend() }
}

const dir = new URL('../public/models/',import.meta.url)
mkdirSync(dir,{recursive:true})
for(const kind of ['survivor','warden','riven','trapper','veil']){
  const bad = kind !== 'survivor'
  const coat = {survivor:0xb5783a,warden:0x52463b,riven:0x81332a,trapper:0x535b43,veil:0x4e6271}[kind]
  const leather=0x392d26, boot=0x211c1c, black=0x13191c, iron=0x9e9c91, brass=0xcfab6e, band=bad?0x75201c:0xd9c69a
  const parts=[], bones=[]
  function bone(name,parent,x,y,z=0){
    const b=new T.Bone()
    b.name=name
    b.position.set(x,y,z)
    bones.push(b)
    parent?.add(b)
    return b
  }
  const hip=bone('Root',null,0,.92)
  const spine=bone('Chest',hip,0,.13)
  const head=bone('Skull',spine,0,.49,-.02)
  let joint=spine
  function piece(g,x,y,z,color,rz=0,rx=0) {
    if(!g.index) g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
    g.rotateX(rx).rotateZ(rz).translate(x,y,z)
    const tint=new T.Color(color), c=[],idx=[],w=[]
    const surface=[]
    const steel=color===iron||color===brass
    const hide=color===leather||color===boot
    const p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const wear=.91+.09*Math.cos(y*147+x*23)+.064*Math.sin(z*87+y*11)
      const shade=T.MathUtils.clamp(.74+Math.abs(x)*.79+g.attributes.normal.getY(i)*.16,.56,1.15)
      const k=wear*shade
      c.push(tint.r*k,tint.g*k,tint.b*k)
      surface.push(steel?.58:hide?.09:.015,steel?.321:hide?.48:.76)
      const elbow=joint.name.startsWith('Elbow'),knee=joint.name.startsWith('Shin')
      const blend=elbow?.55*T.MathUtils.smoothstep(y,1.025,1.15):knee?.55*T.MathUtils.smoothstep(y,.409,.54):
        joint===spine?.75*(1-T.MathUtils.smoothstep(y,1.01,1.23)):0
      idx.push(bones.indexOf(joint),blend?bones.indexOf(joint.parent):0,0,0)
      w.push(1-blend,blend,0,0)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(c,3))
    g.setAttribute('uv1',new T.Float32BufferAttribute(surface,2))
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(idx,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(w,4))
    parts.push(g)
  }
  function oval(x,y,z,w,h,d,c,rx=0) {piece(new T.SphereGeometry(1,w<.046?9:16,w<.046?6:12).scale(w,h,d),x,y,z,c,0,rx)}
  function box(x,y,z,w,h,d,c,rz=0,rx=0) {
    piece(new RoundedBoxGeometry(w,h,d,1,Math.min(w,h,d)*.18),x,y,z,c,rz,rx)
  }
  function pipe(points,r,c) {
    piece(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),14,r,6),0,0,0,c)
  }
  function ring(x,y,z,r,tint,wire=.004,ry=0){
    piece(new T.TorusGeometry(r,wire,6,18).rotateY(ry),x,y,z,tint)
  }
  function tube(x,y,z,r,height,color,axis='y'){
    const g=new T.CylinderGeometry(r,r,height,14)
    if(axis==='x')g.rotateZ(Math.PI/2)
    if(axis==='z')g.rotateX(Math.PI/2)
    piece(g,x,y,z,color)
  }
  // Tailored elliptical cross sections and creases, ordered hem to collar.
  function fabric(x,z,sections,color,wrinkle=.004){
    const geo=new T.LatheGeometry(sections.map(([y,r])=>new T.Vector2(r,y)),24)
    const pos=geo.attributes.position
    for(let i=0;i<pos.count;i++){
      const [y,r,depth,offset=0]=sections[i%sections.length]
      const a=2*Math.PI*Math.floor(i/sections.length)/24
      const folds=Math.sin(6*a+4.6*y)+.45*Math.cos(11*a+12*y)
      const pinch=Math.sin(65*y+Math.sin(3*a)*2.4)*.69
      const amount=Math.min(wrinkle,r*.22)*(folds+pinch)
      pos.setXYZ(i,Math.sin(a)*(r+amount),y+wrinkle*Math.sin(a*3+y*13),Math.cos(a)*(depth+amount)+offset)
    }
    geo.computeVertexNormals()
    // Average the seam normals so the back of the garment catches a continuous highlight.
    const normal=geo.attributes.normal
    for(let i=0;i<sections.length;i++){
      const j=24*sections.length+i
      const v=new T.Vector3().fromBufferAttribute(normal,i).add(new T.Vector3().fromBufferAttribute(normal,j)).normalize()
      normal.setXYZ(i,v.x,v.y,v.z)
      normal.setXYZ(j,v.x,v.y,v.z)
    }
    piece(geo,x,0,z,color)
  }

  joint=hip
  fabric(0,0,[[bad?.62:.83,.245,.165],[.88,.205,.16],[1,.186,.134],[1.08,.177,.125]],bad?coat:0x273038)
  fabric(0,0,[[1,.2,.149],[1.065,.198,.15]],leather,.001)
  box(0,1.03,-.155,.078,.057,.016,brass)
  if(bad){
    joint=bone('Tail',hip,0,.085,.088)
    const hem=kind==='veil'?.26:kind==='trapper'?.44:.57
    fabric(0,.094,[[hem,.258,.163],[hem+.045,.264,.164],[.74,.238,.152],[.901,.209,.137],[1.019,.188,.116]],coat,.014)
    for(const s of [-1,1]){
      pipe([[s*.125,1,.162],[s*.147,.78,.205],[s*.188,hem,.214]],.009,leather)
      ring(s*.171,.733,.215,.022,brass)
    }
  }
  joint=spine
  fabric(0,0,[[.99,.207,.15],[1.08,.19,.139],[1.10,.201,.154],[1.16,.193,.15],[1.22,.204,.147],[1.32,.222,.157],[1.4,.235,.15],[1.46,.227,.123],[1.52,.11,.095],[1.53,.001,.001]],coat,.006)
  box(0,1.28,-.153,.012,.43,.016,leather)
  for(let j=0;j<6;j++) oval(.019,1.1+j*.065,-.16,.009,.009,.006,brass)
  fabric(0,0,[[1.42,.18,.164],[1.49,.142,.148],[1.57,.16,.16],[1.58,.13,.12]],bad?leather:coat)
  for(const s of [-1,1]){
    box(s*.156,1.289,-.114,.037,.432,.037,leather,s*.12)
    box(s*.157,1.26,-.138,.048,.048,.015,iron)
    box(s*.185,1,.033,.105,.14,.155,leather)
    box(s*.188,1.03,.035,.108,.036,.16,boot)
    box(s*.152,1.39,.115,.062,.248,.056,boot,s*-.14)
  }
  if(!bad){
    // Pack frame and a coil of rescue line ride independently of the shoulders.
    for(const s of [-1,1]){
      pipe([[s*.16,1.17,-.111],[s*.168,1.422,-.131],[s*.147,1.49,.013],[s*.153,1.389,.185]],.026,boot)
      box(s*.17,1.314,-.146,.054,.042,.023,brass)
    }
    joint=bone('Pack',spine,0,.375,.136)
    fabric(0,.19,[[1.04,.065,.04],[1.065,.154,.074],[1.14,.177,.093],[1.34,.184,.092],[1.42,.165,.07],[1.47,.042,.018]],0x59523b)
    box(0,1.198,.275,.28,.207,.068,0x60593f)
    box(0,1.378,.257,.335,.117,.075,leather)
    pipe([[-.14,1.39,.246],[-.105,1.472,.21],[0,1.482,.193],[.105,1.472,.21],[.14,1.39,.246]],.015,boot)
    pipe([[-.113,1.157,.312],[0,1.154,.314],[.114,1.157,.312]],.005,boot)
    for(let k=0;k<11;k++)box(-.095+k*.019,1.129,.312,.009,.002,.003,band)
    box(0,1.266,.311,.24,.02,.008,band)
    for(const s of [-1,1]){
      box(s*.104,1.33,.298,.029,.16,.018,boot)
      box(s*.104,1.318,.31,.035,.035,.012,iron)
      box(s*.18,1.214,.165,.058,.17,.099,0x465151)
    }
    box(0,1.385,.304,.081,.024,.011,band)
    box(0,1.385,.305,.023,.08,.011,band)
    for(const s of [-1,1])pipe([[s*.1,1.08,.314],[s*.135,1.045,.257],[s*.168,.98,.235],[s*.157,.941,.238]],.011,leather)
    // Sewn round medic badge with enamel cross, bedroll, and copper clasps.
    tube(0,1.364,.318,.062,.015,0x992d25,'z')
    ring(0,1.364,.327,.058,band,.004)
    box(0,1.364,.329,.067,.019,.009,0xf4e9c7)
    box(0,1.364,.329,.019,.067,.009,0xf4e9c7)
    tube(0,1.05,.288,.069,.379,0x516667,'x')
    for(const s of [-1,1]){
      ring(s*.192,1.05,.288,.051,0x344245,.007,Math.PI/2)
      ring(s*.195,1.05,.288,.029,0x66807d,.006,Math.PI/2)
      tube(s*.118,1.05,.288,.072,.031,leather,'x')
      box(s*.118,1.057,.362,.037,.034,.009,brass)
      box(s*.118,1.057,.368,.022,.017,.004,boot)
      pipe([[s*.148,1.38,.297],[s*.148,1.264,.332],[s*.144,1.124,.33]],.009,leather)
    }
    for(let k=0;k<4;k++){
      ring(-.16-k*.006,1.225,.28,.063,0xb58450,.006,.95)
    }
    box(.177,1.29,.195,.087,.156,.086,boot)
    tube(.181,1.49,.201,.006,.247,black)
    tube(.181,1.617,.201,.009,.026,iron)
    for(let j=0;j<5;j++)box(.191,1.307+j*.009,.24,.045,.003,.004,iron)
    tube(-.181,1.229,.169,.033,.197,0xb43a22)
    tube(-.181,1.33,.169,.029,.024,iron)
    tube(-.181,1.232,.169,.035,.032,leather)
    joint=spine
    box(.16,1.406,-.152,.075,.075,.05,iron)
    oval(.16,1.406,-.18,.027,.027,.013,0xf9e7ae)
  }else{
    fabric(0,0,[[1.24,.327,.222],[1.36,.315,.211],[1.48,.252,.175],[1.54,.1,.1]],kind==='veil'?coat:leather,.009)
    box(0,1.264,.18,.043,.514,.041,boot,.8)
    for(const s of [-1,1]) for(let j=0;j<5;j++) oval(s*(.09+j*.04),1.308,.194-j*.015,.015,.015,.014,iron)
    pipe([[-.245,1.452,-.115],[-.08,1.313,-.236],[.161,1.108,-.123]],.033,boot)
    if(kind==='warden'){
      for(let i=0;i<6;i++){
        const y=1.212+i*.051
        ring(.105-i*.044,y,-.241+i*.008,.031,i%2?iron:brass,.009,i%2?.83:0)
      }
      tube(-.138,1.151,-.168,.051,.158,brass)
      tube(-.138,1.084,-.168,.06,.018,iron)
      for(const s of [-1,1])tube(s*.157,1.393,.204,.068,.402,iron)
    }
    if(kind==='trapper'){
      for(let k=0;k<6;k++)ring(-.096,1.283,.232+k*.013,.18+.012*Math.sin(k),k%2?leather:iron,.009)
      for(const s of [-1,1])for(let k=0;k<3;k++)ring(s*(.19+.025*k),1.34,-.125,.053,iron,.008,.45*s)
    }
    if(kind==='riven'){
      for(const s of [-1,1])for(let j=0;j<4;j++){
        const x=s*(.185+.037*j)
        pipe([[x,1.335,.154],[x,1.481,.1],[x*1.2,1.686-j*.043,.148]],.021,iron)
        pipe([[x,1.335,-.159],[x,1.459,-.106],[x,1.496,.043]],.014,leather)
      }
    }
    if(kind==='veil'){
      for(let j=0;j<3;j++)fabric(0,0,[[1.155+j*.078,.337,.238],[1.365+j*.05,.317,.215],[1.56,.143,.156]],j%2?0x53616b:coat,.015)
    }
  }
  joint=head
  oval(0,1.62,-.01,.117,.165,.124,black)
  if(!bad || kind==='veil'){
    fabric(0,0,[[1.464,.2,.172,.03],[1.48,.193,.168,.032],[1.496,.181,.15,.048],[1.505,.185,.168,.046],
      [1.528,.161,.144,.044],[1.544,.171,.155,.042],[1.562,.151,.163,.022],[1.581,.143,.158,.022],
      [1.64,.131,.149,.011],[1.703,.131,.151,-.004],[1.743,.124,.149,-.015],
      [1.791,.102,.118,-.028],[1.816,.071,.086,-.032],[1.827,.027,.033,-.028],[1.83,.002,.002,-.028]],coat,.006)
    oval(0,1.638,-.062,.114,.144,.096,black)
    pipe([[-.112,1.536,-.1],[-.129,1.71,-.109],[0,1.807,-.103],[.129,1.71,-.109],[.112,1.536,-.1]],.018,coat)
    for(const s of [-1,1]){
      pipe([[s*.048,1.795,-.103],[s*.052,1.821,.009],[s*.064,1.752,.116],[s*.071,1.63,.135],[s*.072,1.565,.163]],.003,leather)
      pipe([[s*.139,1.54,.105],[s*.079,1.529,.192],[0,1.507,.227]],.009,coat)
    }
    if(!bad){
      pipe([[-.134,1.634,-.035],[-.112,1.647,.105],[0,1.653,.166],[.112,1.647,.105],[.133,1.633,-.035]],.014,boot)
      box(-.018,1.653,.174,.062,.038,.019,iron)
      box(-.018,1.653,.185,.039,.021,.007,boot)
      for(const s of [-1,1])tube(s*.134,1.628,-.006,.054,.028,0x564634,'x')
    }
  }
  headgear(kind,{piece,pipe,ring,tube,oval,box,fabric})

  for(const s of [-1,1]){
    const side=s>0?'R':'L'
    const x=s*.101
    joint=bone('Thigh'+side,hip,x,-.01)
    fabric(x,0,[[.49,.08,.079],[.536,.09,.086],[.54,.084,.089],[.68,.097,.108],[.836,.11,.12],[.926,.102,.111]],bad?leather:0x29353b)
    box(x+s*.074,.694,.01,.064,.147,.13,bad?boot:0x3e4543)
    joint=bone('Shin'+side,joint,0,-.432)
    oval(x,.49,-.014,.085,.09,.087,0x252a2b)
    fabric(x,0,[[.16,.065,.07],[.21,.083,.09],[.24,.074,.08],[.266,.083,.09],[.355,.085,.09],[.45,.077,.08],[.497,.078,.073]],bad?leather:0x29353b)
    joint=bone('Foot'+side,joint,0,-.35)
    oval(x,.091,-.039,.084,.089,.154,boot)
    box(x,.037,-.041,.172,.064,.292,black)
    fabric(x,0,[[.09,.081,.09],[.21,.078,.079],[.225,.087,.082]],boot)
    for(let j=0;j<4;j++)box(x,.136+j*.019,-.084,.106,.009,.024,leather,j%2?.16:-.16)

    const a=s*(bad?.266:.219)
    joint=bone('Arm'+side,spine,a,.374)
    fabric(a,0,[[1.097,.065,.075],[1.121,.084,.095],[1.15,.075,.08],[1.176,.091,.088],[1.21,.083,.084],
      [1.247,.088,.093],[1.28,.079,.084],[1.32,.089,.095],[1.402,.097,.113],[1.453,.082,.097],[1.49,.038,.066],[1.494,.005,.008]],coat,.006)
    fabric(a,0,[[1.29,.094,.099],[1.322,.096,.101]],band,.001)
    fabric(a,0,[[1.278,.091,.098],[1.286,.093,.098]],leather,.001)
    if(!bad){
      box(a+s*.088,1.369,.016,.021,.072,.081,0x933427)
      box(a+s*.102,1.369,.016,.009,.014,.051,band)
      box(a+s*.102,1.369,.016,.009,.051,.014,band)
    }
    joint=bone('Elbow'+side,joint,0,-.311)
    oval(a,1.107,0,.07,.069,.079,coat)
    fabric(a,0,[[.821,.061,.06],[.875,.069,.077],[.89,.064,.063],[.93,.072,.076],[.96,.066,.073],[.981,.084,.086],
      [1.03,.075,.084],[1.064,.085,.089],[1.09,.071,.069],[1.116,.068,.072]],bad?leather:coat,.006)
    fabric(a,0,[[.82,.063,.066],[.866,.066,.067]],boot)
    oval(a,.762,-.01,.054,.088,.061,boot)
    for(let j=0;j<4;j++)oval(a,.707,-.044+j*.024,.035,.046,.014,leather)
    if(s===1 && bad){
      box(a,.735,-.24,.054,.098,.62,iron,0,-.18)
      box(a,.768,-.22,.055,.042,.71,leather,0,-.18)
      for(let j=0;j<12;j++)box(a,.675-j*.008,-.12-j*.038,.029,.043,.029,iron,0,.45)
    }
  }
  const geo=mergeVertices(mergeGeometries(parts))
  // Apply the worn cloth grain in rest space to avoid stretching it along thin pieces.
  for(let i=0;i<geo.attributes.position.count;i++){
    const p=geo.attributes.position
    geo.attributes.uv.setXY(i,p.getX(i)*1.8+p.getZ(i)*.94,p.getY(i)*1.8)
  }
  for(const attribute of ['color','skinWeight','uv1']){
    const a=geo.attributes[attribute]
    geo.setAttribute(attribute,new T.Uint8BufferAttribute(Array.from(a.array,v=>Math.round(255*T.MathUtils.clamp(v,0,1))),a.itemSize,true))
  }
  const mesh=new T.SkinnedMesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.66,metalness:bad?.23:.06}))
  mesh.add(hip)
  mesh.updateMatrixWorld()
  mesh.bind(new T.Skeleton(bones))
  const clips=animations(bones,bad)
  const buffer=await new GLTFExporter().parseAsync(mesh,{binary:true,animations:clips})
  writeFileSync(new URL(kind+'.glb',dir),new Uint8Array(buffer))
  console.log(kind,buffer.byteLength,geo.index.count/3,'triangles')
}
