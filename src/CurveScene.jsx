import React,{useEffect,useRef,useState} from 'react'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {DRACOLoader} from 'three/examples/jsm/loaders/DRACOLoader.js'
import {RGBELoader} from 'three/examples/jsm/loaders/RGBELoader.js'
import {track,mesh,release,paintRoad} from './track'
import {GRAVITY} from './physics'

const base=import.meta.env.BASE_URL
export default function CurveScene({ radius, speedMs, mu, running, timeScale, showForces, cameraMode, cameraResetToken, resetToken, onSlip, touchOrbit }) {
  const hostRef = useRef(null);
  const liveRef = useRef({ radius, speedMs, mu, running, timeScale, showForces, cameraMode, cameraResetToken, resetToken, onSlip, touchOrbit });
  useEffect(() => {
    liveRef.current = { radius, speedMs, mu, running, timeScale, showForces, cameraMode, cameraResetToken, resetToken, onSlip, touchOrbit };
  }, [radius, speedMs, mu, running, timeScale, showForces, cameraMode, cameraResetToken, resetToken, onSlip, touchOrbit]);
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
    renderer.toneMappingExposure=1.02
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(44,1,.08,1800)
    scene.background=new T.Color(0xbddded)
    scene.fog=new T.Fog(0xcadbe4,90,590)
    const car=new T.Group(),sun=new T.DirectionalLight(0xffefd4,2.65)
    sun.castShadow=true
    Object.assign(sun.shadow.camera,{left:-15,right:15,bottom:-15,top:15,near:1,far:95})
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.mapSize.set(1024,1024)
    sun.shadow.normalBias=.026;sun.shadow.bias=-.00022
    scene.add(car,sun,sun.target,new T.HemisphereLight(0xd6eaff,0xffdbbb,.78))
    const resize=new ResizeObserver(()=>{
      camera.aspect=host.clientWidth/Math.max(1,host.clientHeight)
      renderer.setPixelRatio(Math.min(1.65,window.devicePixelRatio))
      renderer.setSize(host.clientWidth,host.clientHeight,false)
      camera.updateProjectionMatrix()
    })
    resize.observe(host)
    let dead=false,terrain,model,env
    const decoder=new DRACOLoader().setDecoderPath(base).setDecoderConfig({type:'wasm'})
    const wheels=[]
    new GLTFLoader().setDRACOLoader(decoder).load(base+'car.glb',({scene:root})=>{
      if(dead){release(root);return}
      model=root
      const palette=[0x332428,0xac0810,0x242528,0x555760,0xe3f3ff,0xf47623,0x19191b,0x363639,0x121315,0x242733,0x979599,0x101114,0x17191c,0x191a1d,0xdf3016,0x123973,0xffbb01]
      const materials=new Map()
      root.traverse(o=>{
        if(!o.isMesh)return
        o.castShadow=true
        const id=o.material.name
        const index=['Leather_red','Taillight_Glass','plastic_gray','metal_gray','Projector_Glass','Turn_Signal_LED','Leather','Interior_dark','Tires','Glass_Gray','metal_chrome','Carpet','Carbon_Fiber','Interior_light','Body_Color','_0098_DodgerBlue','Ferrari_Yellow'].indexOf(id)
        if(!materials.has(id))materials.set(id,new T.MeshStandardMaterial({color:palette[index]??0x212326,roughness:index===8?.84:.42,metalness:[3,10].includes(index)?.82:.08}))
        o.material=materials.get(id)
      })
      root.getObjectByName('body').material=new T.MeshPhysicalMaterial({color:0xf13412,metalness:.54,roughness:.24,clearcoat:1,clearcoatRoughness:.09})
      root.getObjectByName('glass').material=new T.MeshPhysicalMaterial({color:0x16242c,metalness:.32,roughness:.08,transparent:true,opacity:.51,side:T.DoubleSide})
      root.getObjectByName('trim').material=new T.MeshStandardMaterial({color:0x17191e,metalness:.6,roughness:.3})
      for(const key of ['fl','fr','rl','rr']){
        const wheel=root.getObjectByName('wheel_'+key)
        wheels.push(wheel)
        root.getObjectByName('rim_'+key).material=new T.MeshStandardMaterial({color:0x8c949b,metalness:.91,roughness:.22})
      }
      root.position.y=-new T.Box3().setFromObject(root,true).min.y
      car.add(root)
      setMessage('')
    },undefined,()=>{if(!dead)setMessage('車輛載入失敗，請重新整理頁面')})
    new RGBELoader().load(base+'light.hdr',t=>{
      if(dead){t.dispose();return}
      t.mapping=T.EquirectangularReflectionMapping
      env=scene.environment=scene.background=t
      scene.environmentIntensity=.77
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
    const ao=document.createElement('canvas');ao.width=ao.height=128
    const ctx=ao.getContext('2d'),gradient=ctx.createRadialGradient(64,64,20,64,64,64)
    gradient.addColorStop(0,'#000e');gradient.addColorStop(.65,'#0009');gradient.addColorStop(1,'#0000')
    ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128)
    const shade=mesh(car,new T.PlaneGeometry(3.3,6.3),new T.MeshBasicMaterial({map:new T.CanvasTexture(ao),transparent:true,depthWrite:false}))
    shade.rotation.x=-Math.PI/2;shade.position.y=.017
    const marks=Array.from({length:104},()=>{
      const m=mesh(scene,new T.PlaneGeometry(.23,1),new T.MeshBasicMaterial({transparent:true,color:0x120e0c,depthWrite:false}))
      m.rotation.order='YXZ';m.rotation.x=-Math.PI/2;m.visible=false
      return m
    })
    let yaw=0,pitch=.235,zoom=1,drag=null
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
    let angle=0,slipAngle=0,roll=0,wait=0,last=0,lastUI=-100,mode,token,reset,r,v,mu,mark=0,trail=0
    function clearTrack(){
      terrain?.userData.pine.dispose()
      if(terrain)release(terrain)
    }
    let visible=true
    const visibility=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting})
    visibility.observe(host)
    function draw(now){
      if(!visible){last=now;return}
      const p=liveRef.current
      const dt=p.running&&model?Math.min((now-last)*.001,.06)*p.timeScale:0
      last=now
      if(p.radius!==r||p.speedMs!==v||p.mu!==mu||p.resetToken!==reset){
        if(p.radius!==r){clearTrack();terrain=track(scene,p.radius,road,grass)}
        if(p.resetToken!==reset)angle=0
        r=p.radius;v=p.speedMs;mu=p.mu;reset=p.resetToken
        wait=slipAngle=trail=0
        marks.forEach(m=>m.visible=false)
      }
      if(mode!==p.cameraMode||token!==p.cameraResetToken){
        mode=p.cameraMode;token=p.cameraResetToken;yaw=0;zoom=1;pitch=mode==='overview'?1.03:.235
      }
      const overview=mode==='overview',driver=mode==='cockpit'
      const R=Math.max(r,v*v/(mu*GRAVITY))
      let distance=wait>0?0:v*dt
      if(wait>0){wait-=dt;if(wait<=0){slipAngle=0;trail=0;marks.forEach(m=>m.visible=false)}}
      else if(R>r){
        // Constant-speed arc at the available lateral acceleration. End at runoff boundary.
        const end=Math.acos(Math.max(-1,1-((r+10)**2-r*r)/(2*R*(R-r))))
        distance=Math.min(distance,(end-slipAngle)*R)
        slipAngle=Math.min(end,slipAngle+distance/R)
        if(slipAngle>=end-1e-9)wait=1.25
      }else angle+=distance/r
      const x=r-2*R*Math.sin(slipAngle/2)**2,z=-R*Math.sin(slipAngle)
      const slip=Math.max(0,Math.hypot(x,z)-r)
      const heading=angle+slipAngle
      car.position.set(x*Math.cos(angle)+z*Math.sin(angle),0,z*Math.cos(angle)-x*Math.sin(angle))
      car.rotation.y=heading
      roll-=distance/.355
      wheels.forEach((w,i)=>w.rotation.set(roll-Math.PI/2,i<2?Math.atan(2.65/R):0,0,'YXZ'))
      for(const m of marks)if(m.visible){
        m.material.opacity-=dt*.23
        if(m.material.opacity<=0)m.visible=false
      }
      trail+=distance
      if(R>r&&trail>.25){
        for(const side of [-.82,.82]){
          const m=marks[mark++%marks.length]
          m.position.set(side,.024,1.5+trail/2).applyQuaternion(car.quaternion).add(car.position)
          m.rotation.y=heading;m.scale.y=trail+.02;m.visible=true;m.material.opacity=.63
        }
        trail=0
      }
      if(now-lastUI>85){p.onSlip(slip);lastUI=now}
      sun.target.position.copy(car.position);sun.position.copy(car.position).add(offset.set(-18,27,14))
      scene.fog.near=overview?500:90;scene.fog.far=overview?1450:590
      if(model)model.getObjectByName("glass").visible=!driver
      if(driver){
        point.set(-.32,1.045,-.32).applyQuaternion(car.quaternion).add(car.position)
        target.set(Math.sin(yaw)*8,-.8-(pitch-.235)*5,-8*Math.cos(yaw)).applyQuaternion(car.quaternion).add(point)
      }else{
        const a=overview?yaw:heading+yaw+.58
        const length=zoom*(overview?(r+16)*2.85:8.5)*Math.max(1,1.28/camera.aspect)
        target.set(0,.77,-.65).applyQuaternion(car.quaternion).add(car.position)
        if(overview)target.set(0,0,0)
        point.set(Math.sin(a)*Math.cos(pitch),Math.sin(pitch),Math.cos(a)*Math.cos(pitch)).multiplyScalar(length).add(target)
      }
      const fov=driver?70:44
      if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
      camera.position.copy(point);camera.lookAt(target)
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
      road.dispose();grass.dispose();env?.dispose();sun.shadow.dispose()
      decoder.dispose();renderer.dispose();canvas.remove()
    }
  },[])
  return <div className={'scene-canvas'+(touchOrbit?' touch-orbit-enabled':'')} ref={hostRef} aria-label="水平圓形彎道試車場">
    {message&&<span className="load-car">{message}</span>}
    {cameraMode==='overview'&&<span ref={marker} className="vehicle-marker" />}
    {showForces&&<div className="inset-force">
      <small>車尾視圖 · 左彎</small>
      <b>↑ N</b><span>{speedMs>0?'⟵ '+(speedMs**2/radius>mu*GRAVITY?'側向力':'靜摩擦力')+'  ·  aᶜ':'水平力為零'}　●</span><em>↓ mg</em>
    </div>}
  </div>
}
