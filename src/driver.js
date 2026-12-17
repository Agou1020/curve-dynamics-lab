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
    oval(grip,black,side*.009,-.012,0,.048,.043,.062)
    oval(grip,suit,side*.016,-.043,0,.036,.016,.052)
    oval(grip,black,-side*.027,-.02,.014,.021,.019,.04)
    for(let i=0;i<4;i++){
      oval(grip,black,0,.012,(i-1.5)*.021,.044,.029,.012)
    }
    arms.push({side,shoulder,grip,upper:limb(suit,.063,.075),
      elbow:oval(driver,black,0,0,0,.064,.063,.064),
      sleeve:limb(suit,.044,.06),cuff:limb(black,.044,.049),piping:limb(seam,.05,.051)})
  }
  const hand=V(),joint=V(),wrist=V(),stripe=V()
  return (steer,inside)=>{
    head.visible=!inside
    head.rotation.y=T.MathUtils.clamp(steer*1.8,.025,.21)
    wheel.quaternion.copy(neutral)
    wheel.rotateOnAxis(axis,-steer*7)
    for(const a of arms){
      hand.copy(a.grip.position).applyQuaternion(wheel.quaternion).add(wheel.position)
      hand.x-=x
      joint.set(.234*a.side,.674+.45*(hand.y-.8),-.014+.45*(hand.z+.34))
      a.elbow.position.copy(joint)
      wrist.lerpVectors(joint,hand,.7)
      stripe.lerpVectors(joint,hand,.64)
      span(a.upper,a.shoulder,joint)
      span(a.sleeve,joint,wrist)
      span(a.piping,stripe,wrist)
      span(a.cuff,wrist,hand)
    }
  }
}
