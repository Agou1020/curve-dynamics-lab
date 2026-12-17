import {skyDome,reflections} from './lighting'
import {createPath,advancePath,wheelAngle} from './path.js'
import {cockpit} from './cockpit'
import React,{useEffect,useRef,useState} from 'react'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {DRACOLoader} from 'three/examples/jsm/loaders/DRACOLoader.js'
import {RGBELoader} from 'three/examples/jsm/loaders/RGBELoader.js'
import {track,mesh,release,paintRoad} from './track'
import {GRAVITY} from './physics'
import {addDriver} from './driver'

const base=import.meta.env.BASE_URL
export default function CurveScene({ radius, speedMs, mu, running, timeScale, showForces, cameraMode, cameraResetToken, resetToken, onSlip, touchOrbit }) {
  const hostRef = useRef(null);
  const liveRef = useRef({ radius, speedMs, mu, running, timeScale, showForces, cameraMode, cameraResetToken, resetToken, onSlip, touchOrbit });
  useEffect(() => {
    liveRef.current = { radius, speedMs, mu, running, timeScale, showForces, cameraMode, cameraResetToken, resetToken, onSlip, touchOrbit };
  }, [radius, speedMs, mu, running, timeScale, showForces, cameraMode, cameraResetToken, resetToken, onSlip, touchOrbit]);
  const [ultra,setUltra]=useState(()=>window.innerWidth>760)
  const quality=useRef(ultra)
  useEffect(()=>{quality.current=ultra},[ultra])
  const turnLabel=useRef(null)
  const curtain=useRef(null)
  const marker=useRef(null)
  const [message,setMessage]=useState('正在載入試車場…')
  useEffect(()=>{
    const host=hostRef.current
    let renderer
    try{renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})}
    catch{setMessage('無法建立 WebGL 2，請開啟瀏覽器硬體加速後重試');return}
    const canvas=renderer.domElement
    host.append(canvas)
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFSoftShadowMap
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=.98
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(44,1,.08,1800)
    skyDome(scene)
    scene.fog=new T.Fog(0xb6ccda,14,195)
    const car=new T.Group(),sun=new T.DirectionalLight(0xffe2bf,4.05)
    sun.castShadow=true
    Object.assign(sun.shadow.camera,{left:-15,right:15,bottom:-15,top:15,near:1,far:95})
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.mapSize.set(host.clientWidth>600?2048:1024,host.clientWidth>600?2048:1024)
    sun.shadow.normalBias=.018;sun.shadow.bias=-.00014
    scene.add(car,sun,sun.target,new T.HemisphereLight(0xbad6ff,0xffdbc0,.54))
    const probe=reflections(renderer,scene,car)
    let high=quality.current
    function fit(){
      const pixels=Math.max(1,host.clientWidth*host.clientHeight)
      camera.aspect=host.clientWidth/Math.max(1,host.clientHeight)
      renderer.setPixelRatio(high?Math.min(2.25,Math.max(1.55,devicePixelRatio),Math.sqrt(3600000/pixels)):Math.min(devicePixelRatio,1.3))
      renderer.setSize(host.clientWidth,host.clientHeight,false)
      camera.updateProjectionMatrix()
    }
    const resize=new ResizeObserver(fit)
    resize.observe(host)
    let dead=false,terrain,model,env,poseDriver,dash
    const decoder=new DRACOLoader().setDecoderPath(base).setDecoderConfig({type:'wasm'})
    const wheels=[]
    new GLTFLoader().setDRACOLoader(decoder).load(base+'car.glb',({scene:root})=>{
      if(dead){release(root);return}
      model=root
      const palette=[0x332428,0xac0810,0x242528,0x555760,0xe3f3ff,0xf47623,0x19191b,0x363639,0x121315,0x242733,0x979599,0x101114,0x17191c,0x191a1d,0xdf3016,0x123973,0xffbb01]
      const materials=new Map()
      root.traverse(o=>{
        if(!o.isMesh)return
        o.castShadow=true;o.receiveShadow=true
        const id=o.material.name
        const index=['Leather_red','Taillight_Glass','plastic_gray','metal_gray','Projector_Glass','Turn_Signal_LED','Leather','Interior_dark','Tires','Glass_Gray','metal_chrome','Carpet','Carbon_Fiber','Interior_light','Body_Color','_0098_DodgerBlue','Ferrari_Yellow'].indexOf(id)
        if(!materials.has(id))materials.set(id,new T.MeshStandardMaterial({color:palette[index]??0x212326,roughness:index===8?.84:.42,metalness:[3,10].includes(index)?.82:.08}))
        o.material=materials.get(id)
      })
      root.getObjectByName('body').material=probe.coat(new T.MeshPhysicalMaterial({color:0xd91409,metalness:.48,roughness:.235,clearcoat:.86,clearcoatRoughness:.14,envMapIntensity:.86}))
      root.getObjectByName('glass').material=probe.coat(new T.MeshPhysicalMaterial({color:0x15202a,metalness:.38,roughness:.085,transparent:true,opacity:.53,side:T.DoubleSide}))
      root.getObjectByName('trim').material=new T.MeshStandardMaterial({color:0x17191e,metalness:.6,roughness:.3})
      for(const key of ['fl','fr','rl','rr']){
        const wheel=root.getObjectByName('wheel_'+key)
        const pivot=new T.Group()
        pivot.position.copy(wheel.position)
        wheel.parent.add(pivot)
        pivot.add(wheel)
        wheel.position.set(0,0,0)
        wheels.push({wheel,pivot,baseRotation:wheel.quaternion.clone(),spin:0})
        root.getObjectByName('rim_'+key).material=new T.MeshStandardMaterial({color:0x8c949b,metalness:.91,roughness:.22})
      }
      root.position.y=-new T.Box3().setFromObject(root,true).min.y

      const lights=root.getObjectByName('lights_red')
      lights.material=new T.MeshPhysicalMaterial({color:0x830207,clearcoat:1,roughness:.19,emissive:0xef0803,emissiveIntensity:.52})
      poseDriver=addDriver(root)
      dash=cockpit(root)
      car.add(root)
      setMessage('')
    },undefined,()=>{if(!dead)setMessage('車輛載入失敗，請重新整理頁面')})
    new RGBELoader().load(base+'light.hdr',t=>{
      if(dead){t.dispose();return}
      t.mapping=T.EquirectangularReflectionMapping
      env=scene.environment=t
      scene.environmentIntensity=.53
      scene.backgroundBlurriness=.045
    })
    function surface(file,paint){
      const tex=new T.TextureLoader().load(base+file,t=>{
        if(paint)t.image=paintRoad(t.image)
        t.needsUpdate=true
      })
      tex.wrapS=tex.wrapT=T.RepeatWrapping
      tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
      return tex
    }
    const road=surface('road.jpg',true),grass=surface('grass.jpg')
    const surfaces={
      normal:surface('asphalt-normal.jpg'),roughness:surface('asphalt-rough.jpg'),
      gravel:surface('gravel.jpg')
    }
    surfaces.normal.colorSpace=surfaces.roughness.colorSpace=T.NoColorSpace
    const atlas=surface('forest.png')
    atlas.anisotropy=2
    atlas.wrapS=atlas.wrapT=T.ClampToEdgeWrapping
    const ao=document.createElement('canvas');ao.width=ao.height=128
    const ctx=ao.getContext('2d'),gradient=ctx.createRadialGradient(64,64,20,64,64,64)
    gradient.addColorStop(0,'#000e');gradient.addColorStop(.65,'#0009');gradient.addColorStop(1,'#0000')
    ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128)
    const shade=mesh(car,new T.PlaneGeometry(3.3,6.3),new T.MeshBasicMaterial({map:new T.CanvasTexture(ao),transparent:true,depthWrite:false}))
    shade.rotation.x=-Math.PI/2;shade.position.y=.017
    for(const x of [-.83,.83])for(const z of [-1.15,1.49]){
      const pad=mesh(car,new T.PlaneGeometry(.68,1.02),shade.material)
      pad.rotation.x=-Math.PI/2;pad.position.set(x,.028,z)
    }
    const marks=Array.from({length:240},()=>{
      const m=mesh(scene,new T.PlaneGeometry(.23,1),new T.MeshBasicMaterial({transparent:true,color:0x120e0c,depthWrite:false}))
      m.rotation.order='YXZ';m.rotation.x=-Math.PI/2;m.visible=false
      return m
    })
    let yaw=0,pitch=.185,zoom=1,drag=null
    const pointers=new Map()
    function gap(){
      const [a,b]=pointers.values()
      return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))
    }
    canvas.onpointerdown=e=>{
      if(e.pointerType==='touch'&&!liveRef.current.touchOrbit)return
      pointers.set(e.pointerId,e)
      canvas.setPointerCapture(e.pointerId);drag=e
    }
    canvas.onpointermove=e=>{
      if(pointers.size===2&&pointers.has(e.pointerId)){
        const before=gap()
        pointers.set(e.pointerId,e)
        zoom=T.MathUtils.clamp(zoom*before/gap(),.72,2)
        return
      }
      if(drag?.pointerId!==e.pointerId)return
      pointers.set(e.pointerId,e)
      yaw-=(e.clientX-drag.clientX)*.008
      pitch=T.MathUtils.clamp(pitch+(e.clientY-drag.clientY)*.006,.04,1.48)
      drag=e
    }
    canvas.onlostpointercapture=e=>{pointers.delete(e.pointerId);drag=pointers.values().next().value}
    canvas.onwheel=e=>{
      if(liveRef.current.cameraMode==='cockpit')return
      e.preventDefault();zoom=T.MathUtils.clamp(zoom*Math.exp(.001*e.deltaY),.72,2)
    }
    const point=new T.Vector3(),target=new T.Vector3(),offset=new T.Vector3()
    const rear=[new T.Vector3(),new T.Vector3()],contact=new T.Vector3()
    let path=createPath()
    let wait=0,last=0,lastUI=-100,mode,token,reset,r,v,mu,mark=0,trail=0,fade=0
    function clearTrack(){
      
      if(terrain)release(terrain)
    }
    let visible=true
    const visibility=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting})
    visibility.observe(host)
    function draw(now){
      if(!visible){last=now;return}
      if(high!==quality.current){high=quality.current;fit()}
      const p=liveRef.current
      const frameStart=last
      const dt=p.running&&model?Math.min((now-last)*.001,.06)*p.timeScale:0
      last=now
      if(p.radius!==r||p.speedMs!==v||p.mu!==mu||p.resetToken!==reset){
        if(p.radius!==r){clearTrack();terrain=track(scene,p.radius,road,grass,atlas,surfaces)}
        if(p.resetToken!==reset){
          path=createPath()
          wait=fade=0
        }
        if(p.radius!==r||p.resetToken!==reset||p.speedMs**2<=p.mu*GRAVITY*p.radius){
          trail=0
          rear.forEach(pt=>pt.setScalar(0))
          if(p.radius!==r||p.resetToken!==reset)marks.forEach(m=>m.visible=false)
        }
        r=p.radius;v=p.speedMs;mu=p.mu;reset=p.resetToken
      }
      if(mode!==p.cameraMode||token!==p.cameraResetToken){
        mode=p.cameraMode;token=p.cameraResetToken;yaw=0;zoom=1;pitch=mode==='overview'?1.03:.185
      }
      const overview=mode==='overview',driver=mode==='cockpit'
      const R=Math.max(r,v*v/(mu*GRAVITY))
      let distance=0
      if(wait>0){
        wait=Math.max(0,wait-(p.running?(now-frameStart)*.001:0))
        fade=1-wait/.45
        if(!wait){
          path=createPath()
          trail=0
          rear.forEach(pt=>pt.setScalar(0))
          marks.forEach(m=>m.visible=false)
        }
      }else{
        distance=advancePath(path,r,v,mu,dt)
        if(path.hit)wait=.45
        fade=Math.max(0,fade-dt*2)
      }
      if(curtain.current)curtain.current.style.opacity=fade
      const slip=Math.max(0,path.offset)
      const heading=path.angle-path.outward
      car.position.set((r+path.offset)*Math.cos(path.angle),0,-(r+path.offset)*Math.sin(path.angle))
      const deficit=1-r/R
      car.rotation.y=heading+path.drift
      const steer=path.steering
      wheels.forEach((w,i)=>{
        const x=w.pivot.position.x
        const turn=i<2?wheelAngle(steer,x):0
        w.pivot.rotation.y=turn
        const ratio=(1+x*Math.tan(steer)/2.65)/Math.cos(turn)
        w.spin=(w.spin-distance*ratio/.355)%(Math.PI*2)
        w.wheel.quaternion.copy(w.baseRotation)
        w.wheel.rotateX(w.spin)
      })
      if(turnLabel.current && (!turnLabel.current.textContent||now-lastUI>85)){
        const left=wheelAngle(steer,-.843)*180/Math.PI
        turnLabel.current.textContent=(left<-.05?'反打右轉 ':left>.05?'向左轉 ':'回正 ')+Math.abs(left).toFixed(1)+'°'
      }
      poseDriver?.(steer,driver)
      for(const m of marks)if(m.visible){
        m.material.opacity-=dt*.23
        if(m.material.opacity<=0)m.visible=false
      }
      // Connect successive wheel contacts rather than stamping tangent rectangles.
      if(R>r){
        trail+=distance
        if(trail>=.28||!rear[0].lengthSq()){
          rear.forEach((prev,i)=>{
            contact.set(i ? .82 : -.82,.023,1.49).applyQuaternion(car.quaternion).add(car.position)
            if(prev.lengthSq()&&trail>=.28&&slip>.035){
              const m=marks[mark++%marks.length]
              m.position.lerpVectors(prev,contact,.5)
              m.rotation.y=Math.atan2(contact.x-prev.x,contact.z-prev.z)
              m.scale.y=contact.distanceTo(prev)+.008
              m.visible=true;m.material.opacity=.64*Math.min(1,deficit*4,slip*3)
            }
            prev.copy(contact)
          })
          trail=0
        }
      }
      if(now-lastUI>85||!p.running){p.onSlip(slip);lastUI=now}
      sun.target.position.copy(car.position);sun.position.copy(car.position).add(offset.set(-26,15,-17))
      scene.fog.near=overview?camera.position.length()+r:12;scene.fog.far=overview?scene.fog.near+410:225
      if(model)model.getObjectByName("glass").visible=!driver
      if(driver){
        point.set(-.346,1.036+(model?.position.y||0),.176).applyQuaternion(car.quaternion).add(car.position)
        target.set(Math.sin(yaw)*8,-1.88-(pitch-.185)*5,-8*Math.cos(yaw)).applyQuaternion(car.quaternion).add(point)
      }else{
        const a=overview?yaw:heading+yaw+.58
        const length=zoom*(overview?(r+16)*2.85:8.5)*Math.max(1,1.28/camera.aspect)
        target.set(0,.77,-.65).applyAxisAngle(camera.up,heading).add(car.position)
        if(overview)target.set(0,0,0)
        point.set(Math.sin(a)*Math.cos(pitch),Math.sin(pitch),Math.cos(a)*Math.cos(pitch)).multiplyScalar(length).add(target)
      }
      if(mode==='tyre'){
        target.set(-.84,.45,-1.15).applyQuaternion(car.quaternion).add(car.position)
        const orbit=car.rotation.y+yaw-2.49
        const dist=2.65*zoom
        point.set(Math.sin(orbit)*dist,Math.sin(pitch)*dist*.68,Math.cos(orbit)*dist).add(target)
      }
      const fov=driver?78:44
      if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
      camera.position.copy(point);camera.lookAt(target)
      probe.update(now,high&&!driver&&!overview&&!!model)
      dash?.render(renderer,scene,car,now,driver,v*3.6,Math.sqrt(mu*GRAVITY*r)*3.6)
      renderer.render(scene,camera)
      if(overview&&marker.current){
        offset.copy(car.position).project(camera)
        marker.current.style.left=(50+50*offset.x)+'%'
        marker.current.style.top=(50-50*offset.y)+'%'
      }
    }
    renderer.setAnimationLoop(draw)
    return ()=>{
      dead=true;renderer.setAnimationLoop(null);resize.disconnect();visibility.disconnect()
      clearTrack();shade.material.map.dispose();release(scene)
      road.dispose();grass.dispose();atlas.dispose();env?.dispose();sun.shadow.dispose()
      Object.values(surfaces).forEach(texture=>texture.dispose())
      probe.dispose()
      dash?.dispose();decoder.dispose();renderer.dispose();canvas.remove()
    }
  },[])
  return <div className={'scene-canvas'+(touchOrbit?' touch-orbit-enabled':'')} ref={hostRef} aria-label="水平圓形彎道試車場">
    <div className="replay-fade" ref={curtain}>碰到外側護欄 · 重新入彎</div>
    <button className="quality-switch" aria-pressed={ultra} title="切換繪圖品質" onClick={()=>setUltra(q=>!q)}>{ultra?'高畫質':'流暢'}</button>
    {cameraMode==='tyre'&&<span className="tyre-readout">左前輪　<b ref={turnLabel}/></span>}
    {message&&<span className="load-car">{message}</span>}
    {cameraMode==='overview'&&<span ref={marker} className="vehicle-marker" />}
    {showForces&&<div className="inset-force">
      <small>車尾視圖 · 左彎</small>
      <b>↑ N</b><span>{speedMs>0?'⟵ '+(speedMs**2/radius>mu*GRAVITY?'側向力':'靜摩擦力')+'  ·  aᶜ':'水平力為零'}　●</span><em>↓ mg</em>
    </div>}
  </div>
}












