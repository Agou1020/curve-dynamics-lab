import { GRAVITY } from './physics.js'

export const createPath = () => ({
  angle:0, offset:0, outward:0, drift:0, steering:0, hit:false
})

// Vehicle coordinates relative to the road tangent. Positive outward means
// the velocity points away from the centre. Lengths are in metres.
function touchesRail(s,r) {
  const yaw=s.outward-s.drift
  const c=Math.cos(yaw), t=Math.sin(yaw)
  for(const end of [-2.25,2.25]){
    const radial=r+s.offset+end*t+.98*c
    if(Math.hypot(radial,end*c-.98*t)>=12.96+r)return true
  }
  return false
}

export function advancePath(s,r,v,mu,dt){
  if(s.hit||dt<=0||v<=0)return 0
  const limit=mu*GRAVITY/(v*v)
  const over=limit<1/r
  const length=v*dt
  const count=Math.ceil(length/.08)
  const ds=length/count
  const response=1/Math.max(3.3,v*.58)
  for(let i=0;i<count;i++){
    const rho=r+s.offset
    // Critically damped correction of offset and outward velocity. Clamp
    // steering by available lateral acceleration even after grip returns.
    const request=Math.cos(s.outward)/rho + response*response*s.offset + 2*response*Math.sin(s.outward)
    const maxTurn=Math.min(limit,.17)
    const k=Math.max(-maxTurn,Math.min(maxTurn,request))
    const half=k*ds/2
    const chord=half ? ds*Math.sin(half)/half : ds
    const radial=rho+chord*Math.sin(s.outward-half)
    const forward=chord*Math.cos(s.outward-half)
    const sweep=Math.atan2(forward,radial)
    s.angle+=sweep
    s.outward+=sweep-2*half
    s.offset=Math.hypot(radial,forward)-r
    if(!over && Math.abs(s.offset)<.0005 && Math.abs(s.outward)<.0001){
      s.offset=s.outward=0
    }
    const slip=over?Math.min(.29,(1-r*limit)*.42)*(1-Math.exp(-Math.max(0,s.offset)*.85)):0
    const follow=1-Math.exp(-dt/count/.24)
    s.drift+=(slip-s.drift)*follow
    // Point the front tyres toward the travel direction as the rear steps out.
    const target=Math.atan(2.65*(over?1/r:k))-s.drift
    s.steering+=(target-s.steering)*follow
    if(s.offset>9.8 && touchesRail(s,r)){
      s.hit=true
      return (i+1)*ds
    }
  }
  return length
}

// Ackermann steering around a shared instantaneous centre. Left is -X.
export function wheelAngle(steer,x){
  const tangent=Math.tan(steer)
  return Math.atan2(2.65*tangent,2.65+x*tangent)
}
