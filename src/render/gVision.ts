import * as T from 'three'

// Reconstruct exposure from the last three seconds, including the tail of
// an earlier pull. Never integrate render deltas or read future samples.
export function visionAt(frames: readonly { time: number; g: number }[], time: number) {
  let end = time,
    amount = 0
  for (let i = frames.length - 1; i >= 0; i--) {
    const s = frames[i]
    if (s.time > time) continue
    if (time - s.time > 3) break
    if (s.g <= 7) {
      end = s.time
      continue
    }
    amount = Math.max(
      amount,
      Math.min(1, (end - s.time - 1.2) / 0.9) * Math.max(0, 1 - (time - end) / 0.9),
    )
    if (amount >= 1) break
  }
  return amount
}

export function gVision() {
  const strength = { value: 0 }
  const left = new T.Vector4(),
    right = new T.Vector4(),
    both = new T.Vector4()
  const stereo = { value: false }
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { strength, stereo, left: { value: left }, right: { value: right } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `varying vec2 p;
 void main(){p=position.xy;gl_Position=vec4(p,0.,1.);}`,
      fragmentShader: `varying vec2 p;
 uniform float strength;
 uniform bool stereo;
 uniform vec4 left, right;
 void main(){
   vec2 point=p;
   if(stereo){
     vec2 a=(gl_FragCoord.xy-left.xy)/left.zw;
     vec2 b=(gl_FragCoord.xy-right.xy)/right.zw;
     point=2.*(all(greaterThanEqual(a,vec2(0.))) && all(lessThan(a,vec2(1.))) ? a : b)-1.;
     if(any(greaterThan(abs(point),vec2(1.)))) discard;
   }
   float edge=smoothstep(.22,1.22,length(point));
 gl_FragColor=vec4(vec3(.24-.17*edge),strength*edge*.86);
 }`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 1e6
  mesh.visible = false
  // Three draws the left view first. Submit once on the right-eye layer,
  // covering both viewports in the shared XR framebuffer, then restore it.
  mesh.onBeforeRender = (renderer) => {
    if (!stereo.value) return
    const eyes = renderer.xr.getCamera().cameras
    left.copy(eyes[0].viewport!)
    right.copy(eyes[1].viewport!)
    const x = Math.min(left.x, right.x),
      y = Math.min(left.y, right.y)
    both.set(
      x,
      y,
      Math.max(left.x + left.z, right.x + right.z) - x,
      Math.max(left.y + left.w, right.y + right.w) - y,
    )
    renderer.state.viewport(both)
  }
  mesh.onAfterRender = (renderer) => {
    if (stereo.value) renderer.state.viewport(right)
  }
  return {
    mesh,
    update(amount: number, xr = false) {
      stereo.value = xr
      mesh.layers.set(xr ? 2 : 0)
      strength.value = amount
      mesh.visible = amount > 0
    },
  }
}
