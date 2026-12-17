import * as T from 'three'

// Reuse the car's curved mirror surfaces, with cropped views of a single rear camera.
function mirrorFaces(root,texture){
  root.updateMatrixWorld(true)
  const chrome=root.getObjectByName('chrome')
  const src=chrome.geometry
  const transform=new T.Matrix4().copy(root.matrixWorld).invert().multiply(chrome.matrixWorld)
  const p=new T.Vector3(),uv=[],indices=[]
  const pos=src.attributes.position
  const selected=[]
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i).applyMatrix4(transform)
    const center=Math.abs(p.x)<.14&&p.y>1.03&&p.y<1.14&&p.z>-.34&&p.z<-.23
    const side=Math.abs(p.x)>.93&&p.y>.794&&p.y<.93&&p.z>-.49&&p.z<-.34
    selected[i]=center||side
    if(center)uv.push(.5-p.x*2.85,.54+(p.y-1.085)*6.2)
    else uv.push(.5-Math.sign(p.x)*.20-(p.x-Math.sign(p.x)*1.03)*2.65,.53+(p.y-.861)*7.2)
  }
  const idx=src.index.array
  for(let i=0;i<idx.length;i+=3){
    if(selected[idx[i]]&&selected[idx[i+1]]&&selected[idx[i+2]])indices.push(idx[i],idx[i+1],idx[i+2])
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',pos);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices)
  const faces=new T.Mesh(g,new T.MeshBasicMaterial({map:texture,color:0xcde0e6,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3}))
  chrome.add(faces)
  return faces
}

export function cockpit(root){
  const badge=document.createElement('canvas')
  badge.width=badge.height=128
  const b=badge.getContext('2d')
  b.fillStyle='#13171a';b.fillRect(0,0,128,128)
  b.strokeStyle='#ffbf3e';b.lineWidth=7
  b.beginPath();b.arc(64,64,58,0,Math.PI*2);b.stroke()
  b.fillStyle='#ffbf3e';b.textAlign='center';b.font='italic bold 54px Arial';b.fillText('ML',61,83)
  const emblem=new T.CanvasTexture(badge)
  emblem.colorSpace=T.SRGBColorSpace
  const hub=new T.Mesh(new T.CircleGeometry(.021,48),new T.MeshBasicMaterial({map:emblem}))
  hub.rotation.x=Math.PI/2
  hub.position.y=-.005
  root.getObjectByName('steering_wheel').add(hub)
  const buffer=new T.WebGLRenderTarget(512,192)
  const rear=new T.PerspectiveCamera(31,512/192,.18,650)
  const mirrors=mirrorFaces(root,buffer.texture)
  const local=new T.Vector3()
  let last=-Infinity,reading=''
  const screen=document.createElement('canvas')
  screen.width=1024;screen.height=384
  const ctx=screen.getContext('2d')
  const tex=new T.CanvasTexture(screen)
  tex.colorSpace=T.SRGBColorSpace
  const panel=new T.Mesh(new T.PlaneGeometry(.368,.138),new T.MeshBasicMaterial({map:tex,alphaTest:.4,toneMapped:false}))
  panel.position.set(-.346,.823,-.611)
  panel.rotation.x=-.18
  root.add(panel)
  function dial(x,r,fraction,number,label){
    ctx.save();ctx.translate(x,192)
    ctx.fillStyle='#0d1116';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill()
    ctx.lineWidth=7;ctx.strokeStyle='#9ea3a9';ctx.stroke()
    for(let i=0;i<=36;i++){
      const a=(.78+i*.04)*Math.PI
      const major=i%6===0
      ctx.save();ctx.rotate(a)
      ctx.fillStyle=i>=31?'#fb4b33':'#e8edf4'
      ctx.fillRect(.77*r,-(major?4:2),r*(major ? .17:.09),major?8:4)
      ctx.restore()
    }
    ctx.textAlign='center';ctx.fillStyle='#ffffff';ctx.font='bold '+Math.floor(r*.47)+'px Arial'
    ctx.fillText(number,0,7,r*1.1)
    ctx.fillStyle='#8be8cf';ctx.font='bold '+Math.floor(r*.22)+'px Arial';ctx.fillText(label,0,r*.34)
    ctx.rotate((.78+Math.min(1,fraction)*1.44)*Math.PI)
    ctx.fillStyle='#ffba2b';ctx.fillRect(.58*r,-7,.39*r,14)
    ctx.restore()
  }
  function update(speed,max){
    const key=speed.toFixed(1)+'/'+max.toFixed(1)
    if(key===reading)return
    reading=key
    ctx.clearRect(0,0,1024,384)
    dial(512,172,speed/120,speed.toFixed(1),'km/h')
    dial(165,111,max/150,max.toFixed(1),'LIMIT')
    dial(859,111,(speed/max)**2,Math.round(100*(speed/max)**2),'LOAD %')
    tex.needsUpdate=true
  }
  return {
    render(renderer,scene,car,now,inside,speed,max){
      mirrors.visible=panel.visible=inside
      if(!inside)return
      update(speed,max)
      if(now-last<50)return
      last=now
      rear.position.set(0,1.16,1.82).applyQuaternion(car.quaternion).add(car.position)
      rear.lookAt(local.set(0,-.72,10).applyQuaternion(car.quaternion).add(rear.position))
      const shadows=renderer.shadowMap.autoUpdate
      car.visible=false
      renderer.shadowMap.autoUpdate=false
      renderer.setRenderTarget(buffer)
      renderer.render(scene,rear)
      renderer.setRenderTarget(null)
      renderer.shadowMap.autoUpdate=shadows
      car.visible=true
    },
    dispose(){emblem.dispose();tex.dispose();buffer.dispose()}
  }
}


