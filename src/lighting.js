import * as T from 'three'

// Directional sky with high cirrus, aerial perspective and a warm solar aureole.
export function skyDome(scene) {
  const material = new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader:`
      varying vec3 direction;
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 x){
        vec2 i=floor(x), f=fract(x);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 ray=normalize(direction);
        float h=max(0.,ray.y);
        float solar=max(0.,dot(ray,normalize(vec3(-26.,15.,-17.))));
        vec3 air=mix(vec3(.91,1.02,1.08),vec3(.085,.29,.6),smoothstep(0.,.75,pow(h,.64)));
        vec2 st=ray.xz/(h+.15)*vec2(2.1,3.6);
        float clouds=.53*noise(st)+.27*noise(st*2.23)+.14*noise(st*4.8)+.06*noise(st*10.);
        air=mix(air,vec3(1.6,1.56,1.45),smoothstep(.48,.8,clouds)*smoothstep(.01,.22,h)*.75);
        air+=vec3(1.,.78,.49)*(.42*pow(solar,7.)+1.5*pow(solar,90.)+14.*pow(solar,1600.));
        gl_FragColor=vec4(air,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const sky=new T.Mesh(new T.SphereGeometry(1,36,24),material)
  sky.frustumCulled=false
  sky.renderOrder=5
  scene.add(sky)
}

// Update one face at a time so the paint follows local trees and railings
// without recomputing a filtered HDR lighting environment every frame.
export function reflections(renderer,scene,car){
  const cube=new T.WebGLCubeRenderTarget(192,{minFilter:T.LinearFilter,generateMipmaps:false})
  const camera=new T.CubeCamera(.35,210,cube)
  camera.coordinateSystem=renderer.coordinateSystem
  camera.updateCoordinateSystem()
  const strength={value:0}
  let face=0,last=-Infinity
  function coat(material){
    material.onBeforeCompile=shader=>{
      shader.uniforms.localScene={value:cube.texture}
      shader.uniforms.localStrength=strength
      shader.fragmentShader='uniform samplerCube localScene; uniform float localStrength;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 eye=normalize(vViewPosition);
        vec3 reflected=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
        vec3 nearby=textureCube(localScene,reflected).rgb;
        float grazing=pow(1.-clamp(dot(normal,eye),0.,1.),4.);
        outgoingLight+=localStrength*(.085+.40*grazing)*nearby;
        #include <opaque_fragment>
      `)
    }
    return material
  }
  return {
    coat,
    update(now,high){
      if(!high){strength.value=0;return}
      if(now-last<44)return
      last=now
      camera.position.copy(car.position);camera.position.y+=1.12
      camera.updateMatrixWorld(true)
      const auto=renderer.shadowMap.autoUpdate
      car.visible=false;renderer.shadowMap.autoUpdate=false
      renderer.setRenderTarget(cube,face%6)
      renderer.render(scene,camera.children[face%6])
      renderer.setRenderTarget(null)
      renderer.shadowMap.autoUpdate=auto;car.visible=true
      face++
      if(face>=6)strength.value=1
    },
    dispose(){cube.dispose()}
  }
}
