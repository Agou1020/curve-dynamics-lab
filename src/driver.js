import * as T from 'three'

// The model faces -Z. All dimensions below are in metres, in vehicle space.
export function addDriver(root){
  const wheel=root.getObjectByName('steering_wheel')
  const neutral=wheel.quaternion.clone()
  const axis=new T.Vector3(0,1,0)
  const x=wheel.position.x
  const driver=new T.Group()
  driver.name='Driver'
  root.add(driver)
  driver.position.x=x
  const fabric=(color,roughness=.78)=>new T.MeshStandardMaterial({color,roughness})
  const suit=fabric(0xc81215),black=fabric(0x10141a),seam=fabric(0xf1eae1)
  const shell=new T.MeshPhysicalMaterial({color:0xf7f8fc,roughness:.23,clearcoat:1})
  const visor=new T.MeshPhysicalMaterial({color:0x0a1c29,metalness:.62,roughness:.13,clearcoat:1})
  const red=fabric(0xf52619,.31)
  const cloth=document.createElement('canvas')
  cloth.width=cloth.height=256
  const ctx=cloth.getContext('2d')
  let seed=407
  for(let i=0;i<256;i++)for(let j=0;j<256;j++){
    seed=seed*16807%2147483647
    const value=Math.floor(92+seed/2147483647*115+((i+j)%4)*15)
    ctx.fillStyle='rgb('+value+','+value+','+value+')'
    ctx.fillRect(i,j,1,1)
  }
  const weave=new T.CanvasTexture(cloth)
  weave.wrapS=weave.wrapT=T.RepeatWrapping
  weave.repeat.set(2,1)
  const suede=color=>new T.MeshStandardMaterial({color,map:weave,bumpMap:weave,bumpScale:.0018,roughness:.94})
  const glove=suede(0x888581),palm=suede(0x3c3b38),sleeve=suede(0x25262a)
  const rim=wheel.getObjectByName('steering_leather')
  if(rim)rim.material=suede(0x393838)
  glove.addEventListener('dispose',()=>weave.dispose())
  const sphere=new T.SphereGeometry(1,32,22)
  function piece(parent,mat,geometry=sphere){
    const m=new T.Mesh(geometry,mat)
    m.castShadow=m.receiveShadow=true
    parent.add(m)
    return m
  }
  function oval(parent,mat,a,b,c,w,h,d){
    const m=piece(parent,mat)
    m.position.set(a,b,c);m.scale.set(w,h,d)
    return m
  }
  const up=new T.Vector3(0,1,0),delta=new T.Vector3()
  function span(m,a,b){
    delta.subVectors(b,a)
    m.position.lerpVectors(a,b,.5)
    m.scale.y=delta.length()
    m.quaternion.setFromUnitVectors(up,delta.normalize())
  }
  function limb(mat,top,bottom,a,b){
    const m=piece(driver,mat,new T.CylinderGeometry(top,bottom,1,16))
    if(a)span(m,a,b)
    return m
  }
  const V=(...args)=>new T.Vector3(...args)
  oval(driver,black,0,.485,.21,.183,.126,.165)
  oval(driver,suit,0,.717,.215,.198,.302,.136).rotation.x=.23
  oval(driver,black,0,.95,.24,.114,.093,.103)
  const head=new T.Group()
  driver.add(head)
  head.position.set(0,1.094,.186)
  oval(head,shell,0,0,0,.131,.145,.156)
  oval(head,black,0,-.088,-.024,.128,.048,.151)
  oval(head,shell,0,-.065,-.04,.131,.063,.155)
  // Curved visor and painted crown bands follow the surface of the helmet.
  function band(mat,from,to,width,scale){
    const g=new T.SphereGeometry(1,48,12,Math.PI*1.5-width/2,width,from,to-from)
    const m=piece(head,mat,g)
    m.scale.set(.131*scale,.145*scale,.156*scale)
    return m
  }
  band(black,1.08,1.82,2.95,1.035)
  band(visor,1.14,1.76,2.86,1.055)
  band(red,.89,1.025,Math.PI*2,1.012)
  band(black,1.033,1.069,Math.PI*2,1.012)
  band(red,1.18,1.42,Math.PI*2-3.04,1.013).rotation.y=Math.PI
  for(const a of [0,Math.PI]){
    band(black,0,.91,.47,1.01).rotation.y=a
    band(red,0,.91,.32,1.02).rotation.y=a
  }
  const arms=[]
  for(const side of [-1,1]){
    oval(head,black,side*.132,-.005,-.021,.01,.026,.026)
    oval(head,seam,side*.141,-.005,-.021,.004,.012,.012)
    const hip=V(.101*side,.46,.17),knee=V(.117*side,.555,-.28)
    limb(black,.073,.085,hip,knee)
    limb(black,.052,.067,knee,V(.10*side,.318,-.6))
    const shoulder=V(.175*side,.864,.197)
    oval(driver,suit,...shoulder.toArray(),.082,.091,.094)
    limb(black,.026,.026,V(.062*side,.56,.078),V(.128*side,.92,.121))
    // Wheel-local grip pivots maintain palm contact through steering changes.
    const grip=new T.Group()
    wheel.add(grip)
    grip.position.set(.17*side,.012,.038)
    oval(grip,palm,side*.009,-.012,0,.046,.042,.061)
    oval(grip,glove,side*.012,-.039,0,.043,.019,.054)
    oval(grip,glove,-side*.026,-.028,.02,.019,.019,.041).rotation.y=-side*.48
    for(let i=0;i<4;i++){
      oval(grip,palm,0,.012,(i-1.5)*.021,.044,.029,.012)
      oval(grip,glove,side*.042,-.022,(i-1.5)*.022,.017,.028,.012)
      oval(grip,palm,side*.024,-.055,(i-1.5)*.019,.018,.003,.002)
    }
    arms.push({side,shoulder,grip,upper:limb(suit,.063,.075),
      elbow:oval(driver,black,0,0,0,.064,.063,.064),
      sleeve:limb(sleeve,.049,.064),cuff:limb(glove,.046,.05),piping:limb(palm,.052,.053),
      band:limb(sleeve,.054,.055),seam:limb(seam,.055,.055)})
  }
  const hand=V(),joint=V(),wrist=V(),stripe=V()
  return (steer,inside)=>{
    head.visible=!inside
    head.rotation.y=T.MathUtils.clamp(steer*1.8,.025,.21)
    wheel.quaternion.copy(neutral)
    wheel.rotateOnAxis(axis,-steer*5.5)
    for(const a of arms){
      hand.copy(a.grip.position).applyQuaternion(wheel.quaternion).add(wheel.position)
      hand.x-=x
      joint.set(.234*a.side,.674+.45*(hand.y-.8),-.014+.45*(hand.z+.34))
      a.elbow.position.copy(joint)
      wrist.lerpVectors(joint,hand,.65)
      stripe.lerpVectors(joint,hand,.50)
      span(a.upper,a.shoulder,joint)
      span(a.sleeve,joint,wrist)
      span(a.piping,stripe,wrist)
      span(a.cuff,wrist,hand)
      stripe.lerpVectors(joint,hand,.59)
      span(a.band,stripe,wrist)
      wrist.lerpVectors(joint,hand,.58)
      span(a.seam,stripe,wrist)
    }
  }
}
