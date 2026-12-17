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
    o.geometry?.dispose()
    o.material?.dispose()
  })
  group.removeFromParent()
}

// One continuous strip per surface. Lane paint is a texture to avoid depth conflicts.
export function track(scene,r,road,grass){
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
  strip(r-5,r+5,0,0,0xd0d5db,road,lap)
  strip(r+5,r+14,0,0,0xb89264,grass,lap,1.2)
  strip(r+14,r+14,0,-.25,0x777777)
  strip(r-5,r-5,0,-.25,0x777777)
  const field=mesh(group,new T.PlaneGeometry(1100,1100),new T.MeshStandardMaterial({map:grass,color:0x779556}))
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
    for(const y of [.32,.56]){
      strip(d-.04,d+.04,y,y+.12,0x829099).castShadow=true
      strip(d+.04,d-.04,y+.12,y+.24,0xc7cdd1).castShadow=true
    }
    instances(new T.BoxGeometry(.13,.91,.14),new T.MeshStandardMaterial({color:0x656c70}),Math.ceil(tau*d/3),(o,i,t)=>{
      o.position.set(d*Math.cos(t),.31,-d*Math.sin(t));o.rotation.y=t
    })
  }
  // Staggered forest edge, with transparent cutout needles.
  const pine=document.createElement('canvas');pine.width=256;pine.height=512
  const ctx=pine.getContext('2d')
  ctx.fillStyle='#3f362b';ctx.fillRect(123,48,10,464)
  for(let i=0;i<600;i++){
    let y=457-i*.75,x=(rand()-.5)*(35+y*.46)
    ctx.strokeStyle='hsl('+(95+rand()*42)+' 30% '+(12+rand()*21+x*.045)+'%)'
    ctx.lineWidth=1.6;ctx.beginPath()
    for(let j=0;j<34;j++){
      let k=rand(),u=128+x*k,v=y+Math.abs(x)*.38*k
      ctx.moveTo(u,v);ctx.lineTo(u+(rand()-.5)*17,v-6-rand()*19)
    }
    ctx.stroke()
  }
  const map=new T.CanvasTexture(pine);map.colorSpace=T.SRGBColorSpace
  group.userData.pine=map
  const crown=new T.BufferGeometry()
  crown.setAttribute('position',new T.Float32BufferAttribute([
    -.5,0,0,.5,0,0,.42,1,0,-.42,1,0,
    0,0,-.5,0,0,.5,0,1,.42,0,1,-.42
  ],3))
  crown.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1,0,0,1,0,1,1,0,1],2))
  crown.setIndex([0,1,2,0,2,3,4,5,6,4,6,7])
  crown.computeVertexNormals()
  const trees=instances(crown,new T.MeshStandardMaterial({map,alphaTest:.36,side:T.DoubleSide,emissiveMap:map,emissive:0x74806a}),950,(o,i,t)=>{
    const d=i%5===0?(r-12)*Math.sqrt(rand()):r+19+rand()*65
    const h=(i%5===0?4:8)*(1+rand()*1.1)
    o.position.set(d*Math.cos(t),-.25,-d*Math.sin(t))
    o.rotation.y=t+Math.PI/2+(rand()-.5)*1.2;o.scale.set(.5*h,h,1)
    return new T.Color().setScalar(.45+rand()*.65)
  })
  trees.castShadow=true
  for(let i=0;i<2;i++){
    const g=new T.CylinderGeometry(370+i*120,240+i*100,100,192,1,true)
    let pos=g.attributes.position
    for(let j=0;j<pos.count;j++){
      let t=tau*(j%193)/192
      pos.setY(j,pos.getY(j)<0?-5:42+35*i+Math.sin(t*5+i)*23+Math.cos(t*13)*10+rand()*12)
    }
    g.computeVertexNormals()
    mesh(group,g,new T.MeshLambertMaterial({color:i?0x8e9da8:0x586d6d,side:T.DoubleSide,flatShading:true}))
  }
  return group
}

export function paintRoad(image){
  const c=document.createElement('canvas');c.width=c.height=1024
  const ctx=c.getContext('2d')
  ctx.drawImage(image,0,0,1024,1024)
  ctx.globalAlpha=.89
  for(let i=0;i<4;i++){
    ctx.fillStyle=i%2?'#dddcd4':'#bc3226'
    for(let y of [0,975])ctx.fillRect(256*i,y,256,49)
  }
  ctx.fillStyle='#eeeae1'
  for(let y of [60,949])ctx.fillRect(0,y,1024,15)
  ctx.fillRect(0,700,414,14)
  return c
}


