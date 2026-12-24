// Original Nightfall field gear. Run from the repository root with Node.
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mkdirSync, writeFileSync } from 'node:fs'

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) { this.result = await blob.arrayBuffer(); this.onloadend() }
}

const dir = new URL('../public/models/',import.meta.url)
mkdirSync(dir,{recursive:true})
for(const kind of ['survivor','warden','riven','trapper','veil']){
  const bad = kind !== 'survivor'
  const coat = {survivor:0x94613b,warden:0x382e2b,riven:0x743426,trapper:0x434735,veil:0x3a4352}[kind]
  const leather=0x392d26, boot=0x211c1c, black=0x13191c, iron=0x817265, brass=0xb28f53, band=bad?0x75201c:0xd9c69a
  const parts=[], bones=[], poses={}
  function bone(name,parent,x,y,z=0){
    const b=new T.Bone()
    b.name=name
    b.position.set(x,y,z)
    poses[name]=new T.Vector3(x,y,z)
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
    const p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const wear=.83+.14*Math.cos(p.getY(i)*144+p.getX(i)*19)+.08*Math.sin(p.getZ(i)*76)
      c.push(tint.r*wear,tint.g*wear,tint.b*wear)
      idx.push(bones.indexOf(joint),0,0,0)
      w.push(1,0,0,0)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(c,3))
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(idx,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(w,4))
    parts.push(g)
  }
  function oval(x,y,z,w,h,d,c,rx=0) {piece(new T.SphereGeometry(1,12,9).scale(w,h,d),x,y,z,c,0,rx)}
  function box(x,y,z,w,h,d,c,rz=0,rx=0) {
    piece(new RoundedBoxGeometry(w,h,d,1,Math.min(w,h,d)*.18),x,y,z,c,rz,rx)
  }
  function pipe(points,r,c) {
    piece(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),14,r,6),0,0,0,c)
  }
  // Tailored elliptical cross sections and creases, ordered hem to collar.
  function fabric(x,z,sections,color,wrinkle=.004){
    const geo=new T.LatheGeometry(sections.map(([y,r])=>new T.Vector2(r,y)),18)
    const pos=geo.attributes.position
    for(let i=0;i<pos.count;i++){
      const [y,r,depth,offset=0]=sections[i%sections.length]
      const f=1+wrinkle*Math.sin(39*y+50*pos.getX(i)+12*pos.getZ(i))/r
      pos.setXYZ(i,pos.getX(i)*f,y,pos.getZ(i)*f*depth/r+offset)
    }
    geo.computeVertexNormals()
    piece(geo,x,0,z,color)
  }

  joint=hip
  fabric(0,0,[[bad?.62:.83,.245,.165],[.88,.205,.16],[1,.186,.134],[1.08,.177,.125]],bad?coat:0x273038)
  fabric(0,0,[[1,.2,.149],[1.065,.198,.15]],leather,.001)
  box(0,1.03,-.155,.078,.057,.016,brass)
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
    box(.16,1.406,-.152,.075,.075,.05,iron)
    oval(.16,1.406,-.18,.027,.027,.013,0xf9e7ae)
  }else{
    fabric(0,0,[[1.24,.327,.222],[1.36,.315,.211],[1.48,.252,.175],[1.54,.1,.1]],kind==='veil'?coat:leather,.009)
    box(0,1.264,.18,.043,.514,.041,boot,.8)
    for(const s of [-1,1]) for(let j=0;j<5;j++) oval(s*(.09+j*.04),1.308,.194-j*.015,.015,.015,.014,iron)
  }
  joint=head
  const mask=kind==='veil'?0xa19c8a:kind==='riven'?0x8b3a27:iron
  oval(0,1.62,-.01,.117,.165,.124,black)
  if(!bad || kind==='veil'){
    fabric(0,0,[[1.464,.194,.174,.036],[1.498,.187,.172,.057],[1.521,.184,.165,.029],
      [1.54,.164,.159,.042],[1.575,.166,.169,.022],[1.652,.148,.171,.005],
      [1.741,.144,.158,-.006],[1.793,.117,.129,-.018],[1.83,.07,.079,-.016],[1.842,.002,.002]],coat,.007)
    oval(0,1.638,-.076,.127,.147,.116,black)
    pipe([[-.112,1.536,-.1],[-.129,1.71,-.109],[0,1.807,-.103],[.129,1.71,-.109],[.112,1.536,-.1]],.018,coat)
    pipe([[0,1.807,-.103],[0,1.844,.012],[0,1.792,.124],[0,1.73,.164],[0,1.655,.18],[0,1.57,.196]],.004,leather)
    for(const s of [-1,1])pipe([[s*.139,1.54,.105],[s*.079,1.529,.192],[0,1.507,.227]],.008,coat)
  } else {
    oval(0,1.675,-.01,.142,.164,.151,boot)
    fabric(0,-.013,[[1.68,.148,.16],[1.71,.148,.16]],leather,0)
    for(const x of [-.078,0,.078])pipe([[x,1.62,-.143],[x,1.77,-.12],[x,1.819,0],[x,1.7,.124]],.017,iron)
  }
  oval(0,1.626,-.148,.102,.125,.067,bad?mask:0x785743)
  oval(0,1.58,-.168,.09,.077,.071,bad?mask:black)
  for(const s of [-1,1]){
    oval(.043*s,1.666,-.208,.037,.02,.01,black)
    oval(.043*s,1.667,-.218,.015,.006,.005,bad?0xfd4027:0x989384)
    if(bad){
      for(let j=0;j<5;j++)oval(s*.074,1.58+.025*j,-.196,.007,.007,.008,brass)
      if(kind==='trapper')pipe([[.1*s,1.69,0],[.174*s,1.84,.02],[.232*s,1.99,.022],[.207*s,2.1,.04]],.02,0xc4ab82)
      if(kind==='riven')pipe([[.06*s,1.56,-.22],[.108*s,1.57,-.23],[.134*s,1.68,-.265]],.014,0xd6c8a4)
    }
    if(!bad || kind==='trapper') oval(.074*s,1.561,-.217,.044,.044,.041,iron)
  }
  for(let j=-3;j<=3;j++) box(j*.016,1.579,-.239+Math.abs(j)*.003,.008,.061,.006,black)

  for(const s of [-1,1]){
    const side=s>0?'R':'L'
    const x=s*.118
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

    const a=s*.245
    joint=bone('Arm'+side,spine,a,.374)
    fabric(a,0,[[1.097,.065,.075],[1.121,.084,.095],[1.15,.075,.08],[1.176,.091,.088],[1.21,.083,.084],
      [1.247,.088,.093],[1.28,.079,.084],[1.32,.089,.095],[1.402,.097,.113],[1.453,.082,.097],[1.49,.038,.066],[1.494,.005,.008]],coat,.006)
    fabric(a,0,[[1.29,.094,.099],[1.322,.096,.101]],band,.001)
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
  const geo=mergeGeometries(parts)
  // Apply the worn cloth grain in rest space to avoid stretching it along thin pieces.
  for(let i=0;i<geo.attributes.position.count;i++){
    const p=geo.attributes.position
    geo.attributes.uv.setXY(i,p.getX(i)*1.8+p.getZ(i)*.94,p.getY(i)*1.8)
  }
  const mesh=new T.SkinnedMesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.66,metalness:bad?.23:.06}))
  mesh.add(hip)
  mesh.updateMatrixWorld()
  mesh.bind(new T.Skeleton(bones))
  const clips=[]
  for(const [name,duration] of Object.entries({Idle:2.6,Walk:1.04,Run:.68,Crouch:1.12,Attack:.62,Hit:.6,Interact:1.2,Down:2,Escape:1})){
    const times=Array.from({length:17},(_,i)=>i*duration/16)
    const tracks=[]
    for(const bone of bones){
      const rotations=[],positions=[]
      for(let i=0;i<times.length;i++){
        const u=i/16,t=2*Math.PI*u, wave=Math.sin(t),beat=Math.sin(Math.PI*u)
        const n=bone.name,s=n.endsWith('R')?1:-1
        const run=name==='Run', low=name==='Crouch', down=name==='Down'
        const stride=run?.82:name==='Walk'?.49:low?.33:0
        let rx=0,ry=0,rz=0
        if(n==='Root'){
          const p=poses.Root
          positions.push(0,down?.23:p.y-(low?.36:0)+Math.abs(Math.cos(t))*stride*.073+wave*.008,0)
          rx=down?-1.45:0
          ry=wave*stride*.16
        }
        if(n==='Chest'){
          rx=low?-.5:run?-.34:bad?-.16:-.04
          ry=-wave*stride*.4
          if(name==='Hit')rx+=beat*.54
          if(name==='Attack') {ry-=beat*.75;rx-=beat*.4}
          if(name==='Interact')rx=-.39+wave*.059
        }
        if(n==='Skull'){rx=low?.42:run?.24:.07;ry=wave*.09}
        if(n.startsWith('Thigh'))rx=s*wave*stride+(low?1.03:.16*stride)
        if(n.startsWith('Shin'))rx=-(low?1.58:0)-Math.max(0,s*Math.cos(t))*stride*1.4
        if(n.startsWith('Foot'))rx=low?.51:0
        if(n.startsWith('Arm')){
          rz=s*.114
          rx=-s*wave*stride*.82-(run?.48:.1)
          if(name==='Interact')rx=.92+s*.18*wave
          if(name==='Attack'&&s>0){rx=2.65*Math.sin(Math.PI*Math.min(1,u*1.55));rz=.14+beat*.44}
          if(name==='Escape'){rx=beat*2;rz=s*beat*.6}
        }
        if(n.startsWith('Elbow'))rx=run?1.36:name==='Interact'?.8-s*wave*.28:name==='Attack'?.44:bad?.16:.36
        rotations.push(...new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)).toArray())
      }
      tracks.push(new T.QuaternionKeyframeTrack(bone.name+'.quaternion',times,rotations))
      if(positions.length)tracks.push(new T.VectorKeyframeTrack('Root.position',times,positions))
    }
    clips.push(new T.AnimationClip(name,duration,tracks).optimize())
  }
  const buffer=await new GLTFExporter().parseAsync(mesh,{binary:true,animations:clips})
  writeFileSync(new URL(kind+'.glb',dir),new Uint8Array(buffer))
  console.log(kind,buffer.byteLength,geo.index.count/3,'triangles')
}
