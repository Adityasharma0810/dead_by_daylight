import * as T from 'three'

// All lamp halos share one camera-facing instanced quad. Depth testing occludes
// it behind doors and walls. Only changing halos need new instance data.
export function halos(){
  const lights:{node:T.Object3D;color:T.Color}[]=[]
  function glow(x:number,y:number,z:number,color:number,size:number){
    const node=new T.Object3D()
    node.position.set(x,y,z)
    node.scale.setScalar(size)
    lights.push({node,color:new T.Color(color)})
    return node
  }
  function build(root:T.Group){
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        varying vec2 vUv;
        varying vec3 tint;
        varying float mist;
        void main(){
          vUv=uv;
          mist=instanceMatrix[2].z;
          vec4 pos=modelViewMatrix*instanceMatrix[3];
          pos.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
          tint=instanceColor*smoothstep(-31.,-1.,pos.z);
          gl_Position=projectionMatrix*pos;
        }
      `,
      fragmentShader:`
        varying vec2 vUv;
        varying vec3 tint;
        varying float mist;
        void main(){
          float r=length(vUv-.5)*2.;
          float power=pow(max(1.-r,0.),3.3);
          if(mist<0.){
            float t=1.-vUv.y;
            float f=(vUv.x-.5)/(.124+.19*t);
            power=.104*exp(-f*f*2.)*smoothstep(0.,.13,t)*pow(1.-t,1.65);
          }
          gl_FragColor=vec4(tint,.76*power);
          #include <colorspace_fragment>
        }
      `,
    })
    const batch=new T.InstancedMesh(new T.PlaneGeometry(),material,lights.length)
    batch.frustumCulled=false
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    lights.forEach(({color},i)=>batch.setColorAt(i,color))
    root.add(batch)
    const empty=new T.Matrix4().makeScale(0,0,0)
    return ()=>{
      for(let i=0;i<lights.length;i++){
        const node=lights[i]!.node
        node.updateMatrix()
        batch.setMatrixAt(i,node.visible?node.matrix:empty)
      }
      batch.instanceMatrix.needsUpdate=true
    }
  }
  return {glow,build}
}

// A blurred reflection of the ceiling strips, projected along the view vector.
// This costs a single tiled grime sample and avoids a second scene render.
export function wetTile(material:T.MeshStandardMaterial,grime:T.Texture){
  material.onBeforeCompile=shader=>{
    shader.uniforms.weathering={value:grime}
    shader.vertexShader='varying vec3 floorPos;\n'+shader.vertexShader.replace(
      '#include <worldpos_vertex>','#include <worldpos_vertex>\n floorPos=(modelMatrix*vec4(transformed,1.)).xyz;')
    shader.fragmentShader='varying vec3 floorPos; uniform sampler2D weathering;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 stain=texture2D(weathering,floorPos.xz*.216).rgb;
        float patchiness=smoothstep(.075,.49,dot(stain,vec3(.3,.55,.15)));
        diffuseColor.rgb*=mix(vec3(.33,.30,.26),vec3(1.16,1.14,1.1),patchiness);
      `)
      .replace('#include <opaque_fragment>',`
        vec3 eyeRay=floorPos-cameraPosition;
        vec2 mirrored=floorPos.xz+eyeRay.xz*3.42/max(.5,-eyeRay.y);
        mirrored+=(stain.rg-.3)*1.28;
        float i=clamp(floor((mirrored.y+15.5)/7.),0.,3.);
        vec2 d=(mirrored-vec2(0.,-12.+7.*i))*vec2(.69,.35);
        float gleam=1./(1.+dot(d,d));
        vec3 color=mod(i,2.)<.5?vec3(.30,.76,1.):vec3(1.,.095,.043);
        float hall=1.-smoothstep(2.6,5.,abs(floorPos.x));
        outgoingLight+=color*gleam*gleam*(.06+patchiness*.28)*hall;
        #include <opaque_fragment>
      `)
  }
}
