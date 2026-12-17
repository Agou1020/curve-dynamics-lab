import * as T from 'three'

const tau=Math.PI*2
const edges=[3,345,768,1147,1533]
function fir(type,planes){
  const pos=[],uv=[],indices=[]
  const u=edges[type]/1536,v=edges[type+1]/1536
  for(let i=0;i<planes;i++){
    const a=i*Math.PI/planes,x=.5*Math.cos(a),z=.5*Math.sin(a),k=4*i
    pos.push(-x,0,-z,x,0,z,x,1,z,-x,1,-z)
    uv.push(u,.004,v,.004,v,.999,u,.999)
    indices.push(k,k+1,k+2,k,k+2,k+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}

export function forest(group,r,atlas,rand,instances){
  // Interior clearing, then three staggered ridgelines measured from the outside rail.
  const ridges=[[57,16],[110,37],[184,69]]
  const elevation=(t,d)=>{
    const s=d-r-14
    if(s<0)return -.16
    let height=-.23
    ridges.forEach(([mid,h],i)=>{
      const crest=mid+5*Math.sin(7*t+i)+4*Math.cos(13*t)
      const shape=.88+.32*Math.cos(5*t+2*i)+.23*Math.sin(9*t-i)+.08*Math.cos(31*t+i)
      height+=h*shape*Math.exp(-(((s-crest)/(mid*.235))**2))
    })
    return height
  }
  const positions=[],colors=[],indices=[]
  const n=384,steps=65
  for(let j=0;j<=steps;j++){
    const d=r+14+4*j
    for(let i=0;i<=n;i++){
      const t=tau*i/n,y=elevation(t,d)
      positions.push(d*Math.cos(t),y,-d*Math.sin(t))
      const c=new T.Color(0x25483c).multiplyScalar(.48+rand()*.46+Math.min(1,y/40)*.6)
      colors.push(c.r,c.g,c.b)
      const k=j*(n+1)+i
      if(j&&i)indices.push(k-n-2,k-1,k,k-n-2,k,k-n-1)
    }
  }
  const hills=new T.BufferGeometry()
  hills.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  hills.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  hills.setIndex(indices);hills.computeVertexNormals()
  const mountain=new T.Mesh(hills,new T.MeshLambertMaterial({vertexColors:true,emissive:0x112725,side:T.DoubleSide}))
  mountain.receiveShadow=true;group.add(mountain)

  // Group trees by species and distance. Only trackside trees need a shadow pass.
  const buckets=Array.from({length:8},()=>[])
  function plant(d,t,h,near){
    const type=Math.floor(rand()*4)
    buckets[type+(near?0:4)].push([d,t,h])
  }
  for(let i=0;i<Math.ceil((r-9)*2.1+(r-9)**2*.045);i++){
    const t=i*2.39996,d=(r-10)*Math.sqrt(rand())
    const h=(5+rand()*10)*(.91+.22*Math.sin(4*t))
    plant(d,t,h,true)
  }
  for(let i=0;i<Math.ceil(tau*r/1.6);i++){
    const t=i*2.39996
    plant(r+18+rand()*17,t,6+rand()*11,true)
    plant(Math.max(1,r-8-rand()*6),t,1.2+rand()*3,true)
  }
  for(let i=0;i<Math.ceil(tau*(r+19)/2.7);i++){
    const t=i*2.39996
    plant(r+16+rand()*4,t,1+rand()*4,true)
  }
  for(const [layer,[mid]] of ridges.entries()){
    const count=Math.ceil(tau*(r+mid)/2.2)
    for(let i=0;i<count;i++){
      const t=i*2.39996
      const spread=i%3===0?.66:.24
      plant(r+14+mid+5*Math.sin(t*7+layer)+4*Math.cos(13*t)-(rand()-.18)*mid*spread,t,8+rand()*13,false)
    }
  }
  buckets.forEach((batch,i)=>{
    if(!batch.length)return
    const near=i<4
    const mat=new T.MeshStandardMaterial({
      map:atlas,alphaTest:near ? .43:.31,side:T.DoubleSide,roughness:1,
      emissiveMap:atlas,emissive:0x688789,color:0x88b3ae
    })
    const grove=instances(fir(i%4,near?3:1),mat,batch.length,(o,j)=>{
      const [d,t,h]=batch[j]
      o.position.set(d*Math.cos(t),elevation(t,d)-.045*h,-d*Math.sin(t))
      o.rotation.y=t+Math.PI*.5+(rand()-.5)*(near?2:.6)
      o.rotation.z=(rand()-.5)*.075
      const width=(.38+rand()*.19)*h
      o.scale.set(width,h,width)
      return new T.Color().setScalar(.68+.66*rand())
    })
    grove.castShadow=near
    grove.receiveShadow=near
  })
  // Clumps of bent grass with shaded roots, outside the driving and runoff zones.
  const blades=new T.BufferGeometry(),p=[],c=[]
  for(let i=0;i<23;i++){
    const x=rand()-.5,z=rand()-.5,a=rand()*tau
    const u=.035*Math.cos(a),v=.035*Math.sin(a)
    p.push(x-u,0,z-v,x+u,0,z+v,x+v*6,.22+rand()*.5,z-u*6)
    c.push(.05,.09,.03,.08,.11,.03,.36,.46,.17)
  }
  blades.setAttribute('position',new T.Float32BufferAttribute(p,3))
  blades.setAttribute('color',new T.Float32BufferAttribute(c,3))
  const verge=instances(blades,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}),Math.ceil(42*r),(o,i)=>{
    const t=i*2.39996,d=i%3?r-6-rand()*4:r+14.6+rand()*3
    o.position.set(d*Math.cos(t),-.15,-d*Math.sin(t))
    o.rotation.y=t;o.scale.set(1.3,.35+rand()*.75,1.3)
    return new T.Color().setScalar(.26+rand()*.55)
  })
  verge.castShadow=false
}

