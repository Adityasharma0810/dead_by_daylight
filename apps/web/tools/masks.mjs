import * as T from 'three'

// Fit each strip to the face, tapering from the cheekbones to the chin.
// A section describes height, half-width, and the front and side depths.
export function headgear(kind,{piece,pipe,ring,tube,oval,box,fabric}){
  const charcoal=0x13151a, shadow=0x05080a, leather=0x41312d, iron=0x9e9c91, brass=0xcfab6e
  const bone=0xbeb19a, ash=0x645a4e, rust=0x843123
  const sides=[-1,1]
  function plate(rows,color,sharp=.7){
    const p=[],uv=[],idx=[]
    const slices=24
    for(const [i,[y,r,tip,side,bend=0]] of rows.entries()){
      for(let j=0;j<=slices;j++){
        const t=2*j/slices-1
        const curved=Math.pow(Math.abs(t),1+sharp)
        p.push(r*t,y+bend*curved,-tip+(tip-side)*curved)
        uv.push((t+1)/2,i/(rows.length-1))
        const a=i*(slices+1)+j,b=a+slices+1
        if(i<rows.length-1&&j<slices)idx.push(a,b,a+1,a+1,b,b+1)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(idx)
    g.computeVertexNormals()
    piece(g,0,0,0,color)
  }
  function spike(start,end,r,c){
    const a=new T.Vector3(...start),b=new T.Vector3(...end)
    const delta=b.clone().sub(a)
    const g=new T.ConeGeometry(r,delta.length(),7)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()))
    const mid=a.lerp(b,.5)
    piece(g,mid.x,mid.y,mid.z,c)
  }
  function stud(x,y,z,c=brass,r=.006){oval(x,y,z,r,r,r,c)}
  function lens(x,y,z,r,tint){
    tube(x,y,z,r,.036,leather,'z')
    tube(x,y,z-.019,r*.87,.009,shadow,'z')
    ring(x,y,z-.026,r*.91,iron,.005)
    oval(x,y,z-.021,r*.78,r*.78,.009,tint)
    pipe([[x-r*.64,y+.003,z-.028],[x-r*.46,y+r*.4,z-.032],[x-r*.17,y+r*.56,z-.031]],.002,iron)
  }
  if(kind==='warden'){
    // Steel brow, riveted crown and horizontal inspection slot.
    fabric(0,0,[[1.57,.13,.138],[1.662,.146,.161],[1.775,.143,.154],
      [1.817,.103,.121],[1.837,.054,.064],[1.839,.005,.005]],0x343e40,.002)
    for(const s of sides){
      for(const i of [0,1]){
        const x=s*(.038+i*.062)
        pipe([[x,1.755,-.16+i*.024],[x,1.823-i*.024,-.096],[x,1.837-i*.02,.051],[x,1.672,.14-i*.039]],.01,iron)
      }
      tube(s*.141,1.666,-.028,.058,.023,leather,'x')
      ring(s*.155,1.666,-.028,.046,brass,.006,Math.PI/2)
      for(let i=0;i<4;i++)box(s*.159,1.642+i*.013,-.028,.005,.006,.067,iron)
    }
    plate([[1.492,.063,.185,.134],[1.51,.096,.209,.093],[1.604,.128,.222,.054],[1.726,.145,.183,.021],
      [1.773,.134,.159,.043]],0x535652,.51)
    plate([[1.629,.135,.223,.066,.014],[1.704,.137,.196,.054,.008]],shadow)
    plate([[1.675,.14,.212,.064,.026],[1.7,.146,.208,.05,.025],[1.771,.139,.17,.048,.004]],iron,.63)
    for(const s of sides){
      pipe([[0,1.675,-.215],[s*.071,1.685,-.17],[s*.14,1.703,-.063]],.008,leather)
      pipe([[s*.014,1.659,-.218],[s*.051,1.664,-.192],[s*.093,1.671,-.147]],.004,0xff5321)
      for(let i=0;i<4;i++)stud(s*.096,1.51+i*.038,-.128-i*.002)
      for(let i=0;i<3;i++)stud(s*(.022+.036*i),1.736,-.195+i*.024)
      pipe([[s*.119,1.636,-.11],[s*.091,1.544,-.156],[s*.055,1.494,-.178]],.009,brass)
    }
    plate([[1.508,.056,.208,.177],[1.54,.068,.23,.173],[1.622,.088,.231,.152],[1.643,.07,.223,.166]],charcoal,.15)
    for(let i=-4;i<=4;i++){
      const x=i*.016
      pipe([[x*.68,1.514,-.22+Math.abs(x)*.44],[x,1.595,-.234+Math.abs(x)*.77],[x,1.635,-.227+Math.abs(x)*.73]],.0047,iron)
    }
  }else if(kind==='riven'){
    // A torn leather cowl and a split, asymmetrical forge mask.
    fabric(0,.013,[[1.602,.126,.156],[1.754,.132,.15],[1.788,.113,.122],[1.825,.065,.071],[1.83,.003,.003]],leather,.008)
    for(let i=0;i<6;i++){
      const k=i*.017
      pipe([[-.113+k*.5,1.706+k,-.102],[0,1.741+k*.75,-.147+k*.6],[.115-k*.63,1.742+k,-.07]],.017,i%2?0x684635:ash)
    }
    plate([[1.498,.047,.191,.135],[1.532,.082,.206,.126],[1.613,.118,.204,.078],[1.71,.136,.178,.054],
      [1.75,.129,.158,.058]],shadow)
    plate([[1.66,.132,.218,.084,.068],[1.693,.14,.202,.069,.052],[1.779,.095,.148,.068,-.023],[1.807,.021,.103,.092]],rust,.27)
    plate([[1.485,.044,.203,.159],[1.53,.087,.228,.132],[1.591,.111,.218,.099,.019]],rust,.26)
    for(const s of sides){
      pipe([[s*.024,1.648,-.202],[s*.061,1.666,-.17],[s*.106,1.692,-.114]],.007,0xfb430e)
      pipe([[s*.034,1.623,-.193],[s*.076,1.636,-.165],[s*.126,1.659,-.079]],.017,0x883824)
      for(let i=0;i<5;i++){
        const x=s*(.01+i*.016),z=-.224+i*.013
        spike([x,1.577,z],[x*1.19,1.611+i*.006,z-.016],.009,iron)
      }
      for(let i=0;i<3;i++){
        const y=1.557+i*.044
        spike([s*.091,y,-.135],[s*(.184+i*.015),y+.13,-.09],.023,i===1?iron:0x6a5541)
        stud(s*.096,y,-.15)
      }
    }
    for(let i=0;i<5;i++)box(.013+i*.008,1.694+i*.015,-.2+i*.012,.043,.005,.009,brass,.42)
  }else if(kind==='veil'){
    // A long porcelain face with recessed eye sockets and hairline fractures.
    plate([[1.441,.009,.183,.18],[1.468,.046,.198,.161],[1.516,.074,.201,.136],
      [1.618,.116,.215,.101],[1.692,.115,.188,.12],[1.753,.093,.179,.135],[1.797,.039,.151,.14]],bone,.94)
    for(const s of sides){
      const x=s*.051
      oval(x,1.657,-.185,.038,.022,.012,shadow)
      pipe([[s*.024,1.666,-.208],[s*.056,1.682,-.18],[s*.091,1.681,-.145]],.009,ash)
      for(let i=0;i<3;i++){
        const offset=.043+i*.011
        pipe([[s*offset,1.655,-.197+i*.007],[s*(offset-.005),1.604,-.201+i*.01],
          [s*(offset-.023),1.532+i*.024,-.203+i*.009]],.0035,0x241719)
      }
      pipe([[s*.104,1.732,-.113],[s*.119,1.618,-.095],[s*.076,1.513,-.136],[0,1.44,-.18]],.008,ash)
    }
    spike([0,1.63,-.21],[0,1.567,-.247],.015,bone)
    pipe([[-.064,1.753,-.149],[-.027,1.723,-.18],[-.024,1.709,-.187],[.008,1.687,-.195]],.002,leather)
    pipe([[0,1.492,-.205],[.009,1.518,-.205],[0,1.551,-.21]],.003,shadow)
  }else{
    // Respirator and smoked glass. The groundskeeper wears forked branch tines.
    if(kind==='trapper'){
      fabric(0,.007,[[1.545,.138,.154],[1.664,.15,.162],[1.742,.156,.156],[1.796,.121,.122],[1.817,.02,.03]],0x454d38,.014)
      for(const s of sides){
        pipe([[s*.111,1.683,-.035],[s*.186,1.818,.028],[s*.254,1.966,.105],[s*.236,2.067,.016]],.021,0x715544)
        spike([s*.244,1.94,.083],[s*.335,2.043,-.04],.023,0xb4a47b)
        spike([s*.213,1.882,.041],[s*.16,2.059,-.029],.019,0x986c4b)
        spike([s*.233,2.055,.015],[s*.194,2.109,-.042],.019,bone)
      }
    }
    plate([[1.494,.043,.197,.141],[1.54,.092,.221,.098],[1.654,.133,.184,.059],[1.734,.098,.15,.093]],charcoal)
    for(const s of sides){
      lens(s*.062,1.666,-.169,.054,kind==='trapper'?0x974527:0x36515b)
      tube(s*.084,1.546,-.18,.043,.076,ash,'z')
      ring(s*.084,1.546,-.22,.039,brass,.004)
      for(let j=-2;j<=2;j++)box(s*.084,1.546+j*.011,-.224,.057,.005,.006,shadow)
    }
    tube(0,1.572,-.211,.041,.058,iron,'z')
    ring(0,1.572,-.243,.027,charcoal,.011)
  }
}
