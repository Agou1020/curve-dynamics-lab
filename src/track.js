import { forest } from './forest'
import * as T from 'three'

const tau = Math.PI*2
export function mesh(parent,geometry,material){
  const obj=new T.Mesh(geometry,material)
  obj.receiveShadow=true
  parent.add(obj)
  return obj
}
export function release(group){
  group.traverse(o=>{
    if(o.isInstancedMesh)o.dispose()
    o.geometry?.dispose()
    o.material?.dispose()
  })
  group.removeFromParent()
}

// One continuous strip per surface. Lane paint is a texture to avoid depth conflicts.
export function track(scene,r,road,grass,atlas,surfaces){
  const group=new T.Group()
  scene.add(group)
  let seed=1729
  function rand(){seed=seed*16807%2147483647;return seed/2147483647}
  function strip(a,b,y,h,color,map=null,repeats=1,scale=1){
    const verts=[],uv=[],idx=[]
    const n=768
    for(let i=0;i<=n;i++){
      const c=Math.cos(tau*i/n),s=-Math.sin(tau*i/n)
      verts.push(a*c,y,a*s,b*c,h,b*s)
      uv.push(i/n*repeats,0,i/n*repeats,scale)
      let j=i*2
      if(i)idx.push(j-2,j-1,j,j,j-1,j+1)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(idx);g.computeVertexNormals()
    return mesh(group,g,new T.MeshStandardMaterial({color,map,side:T.DoubleSide}))
  }
  const lap=Math.round(tau*r/8)
  const asphalt=strip(r-5,r+5,0,0,0xa2b0bd,road,lap)
  Object.assign(asphalt.material,{
    normalMap:surfaces.normal,normalScale:new T.Vector2(.9,.9),
    roughnessMap:surfaces.roughness,roughness:.96
  })
  asphalt.material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 lane=vMapUv;
      float grain=texture2D(roughnessMap,lane*4.).g;
      float edge=min(lane.y,1.-lane.y);
      float apron=1.-smoothstep(.04,.15,edge);
      float aggregate=texture2D(roughnessMap,lane*vec2(2.,1.)).g;
      diffuseColor.rgb*=clamp(.84+.42*(grain-.5)+.33*aggregate,.66,1.28);
      diffuseColor.rgb*=1.-.21*apron;
      float seams=abs(fract(lane.x*4.)-.5);
      if(edge<.048)diffuseColor.rgb*=.69+.31*smoothstep(0.,.025,seams);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.07,.49,.92);
    `)
  }
  strip(r+5,r+14,0,0,0xb4a58b,surfaces.gravel,lap*2,2.25)
  strip(r+14,r+14,0,-.25,0x777777)
  strip(r-5,r-5,0,-.25,0x777777)
  const field=mesh(group,new T.PlaneGeometry(1100,1100),new T.MeshStandardMaterial({map:grass,color:0x4f9049,emissive:0x0d211c}))
  field.rotation.x=-Math.PI/2;field.position.y=-.12
  field.geometry.attributes.uv.array.forEach((v,i,a)=>a[i]=v*110)
  const dummy=new T.Object3D()
  function instances(geo,mat,n,place){
    let obj=new T.InstancedMesh(geo,mat,n)
    obj.castShadow=true
    group.add(obj)
    for(let i=0;i<n;i++){
      dummy.scale.setScalar(1);dummy.rotation.set(0,0,0)
      const color=place(dummy,i,i*tau/n)
      dummy.updateMatrix();obj.setMatrixAt(i,dummy.matrix)
      if(color)obj.setColorAt(i,color)
    }
    return obj
  }
  for(const d of [r-5.65,r+13]){
    const markers=Math.ceil(tau*d/12)
    instances(new T.BoxGeometry(.14,.23,.1),new T.MeshStandardMaterial({color:0x273034}),markers,(o,i,t)=>{
      o.position.set(d*Math.cos(t),.84,-d*Math.sin(t));o.rotation.y=t
    })
    instances(new T.BoxGeometry(.103,.13,.11),new T.MeshBasicMaterial({color:0xffae32}),markers,(o,i,t)=>{
      o.position.set(d*Math.cos(t),.86,-d*Math.sin(t));o.rotation.y=t
    })
    for(const y of [.32,.56]){
      const lower=strip(d-.04,d+.04,y,y+.12,0x77818c)
      const upper=strip(d+.04,d-.04,y+.12,y+.24,0xc7cdd1)
      for(const rail of [lower,upper]){
        rail.castShadow=true
        rail.material.metalness=.57
        rail.material.roughness=.42
      }
    }
    instances(new T.BoxGeometry(.13,.91,.14),new T.MeshStandardMaterial({color:0x656c70}),Math.ceil(tau*d/3),(o,i,t)=>{
      o.position.set(d*Math.cos(t),.31,-d*Math.sin(t));o.rotation.y=t
    })
  }
  forest(group,r,atlas,rand,instances)
  return group
}

export function paintRoad(image){
  const c=document.createElement('canvas');c.width=c.height=1024
  const ctx=c.getContext('2d')
  ctx.drawImage(image,0,0,1024,1024)
  ctx.globalAlpha=.91
  for(let i=0;i<4;i++){
    ctx.fillStyle=i%2?'#dddcd4':'#bc3226'
    for(let y of [0,975])ctx.fillRect(256*i,y,256,49)
  }
  ctx.fillStyle='#eeeae1'
  for(let y of [60,949])ctx.fillRect(0,y,1024,15)
  ctx.fillRect(0,700,414,14)
  return c
}






