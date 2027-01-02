import * as T from 'three'
import type { ControlInput } from '../contracts'
import type { Options } from '../main'
import type { createCockpit } from '../cockpit'

export function makeXR(
  renderer: T.WebGLRenderer,
  rig: T.Group,
  cockpit: ReturnType<typeof createCockpit>,
  prefs: Options,
  action: (name: string) => void,
) {
  const space = new T.Group()
  rig.add(space)
  renderer.xr.enabled = true
  renderer.xr.setReferenceSpaceType('local')
  const grab = new Map<string, T.Vector3>()
  const held = new Set<string>()
  const old = new Map<string, boolean>()
  const ray = new T.Raycaster(),
    q = new T.Quaternion(),
    v = new T.Vector3(),
    axis = new T.Vector3()
  const panelCanvas = document.createElement('canvas')
  panelCanvas.width = 768
  panelCanvas.height = 640
  const ctx = panelCanvas.getContext('2d')!
  const tex = new T.CanvasTexture(panelCanvas)
  tex.colorSpace = T.SRGBColorSpace
  // `transparent` although it covers fully: clouds, canopy and HUD are drawn in
  // the transparent pass and would otherwise paint over the menu.
  const panel = new T.Mesh(
    new T.PlaneGeometry(0.72, 0.6),
    new T.MeshBasicMaterial({ map: tex, toneMapped: false, depthTest: false, transparent: true }),
  )
  panel.renderOrder = 199
  panel.position.set(0, 0, -0.8)
  panel.visible = false
  // At the design eye, so scaling it moves the panel along the sight lines.
  const menu = new T.Group()
  menu.add(panel)
  rig.add(menu)
  const menuButtons = ['resume', 'restart', 'assist', 'grip', 'exit']
  function show(text: string, detail?: string) {
    panel.visible = true
    panel.userData.title = text
    panel.userData.detail = detail
    ctx.fillStyle = '#0a1926'
    ctx.fillRect(0, 0, 768, 640)
    ctx.fillStyle = '#ff873c'
    ctx.fillRect(0, 0, 768, 6)
    ctx.font = 'bold 34px sans-serif'
    ctx.fillStyle = 'white'
    ctx.textAlign = 'center'
    ctx.fillText(text, 384, detail ? 44 : 72, 710)
    if (detail) {
      ctx.font = 'bold 24px sans-serif'
      ctx.fillText(detail, 384, 84, 720)
      ctx.font = 'bold 34px sans-serif'
    }
    const labels = [
      'Weiterfliegen',
      'Neu starten',
      'Flughilfen · ' + (prefs.assist ? 'An' : 'Aus'),
      'Steuerung · ' + (prefs.grip ? 'Greifen' : 'Sticks'),
      'Hauptmenü',
    ]
    labels.forEach((s, i) => {
      ctx.fillStyle = '#203a50'
      ctx.fillRect(45, 105 + i * 100, 678, 84)
      ctx.fillStyle = 'white'
      ctx.fillText(s, 384, 160 + i * 100)
    })
    tex.needsUpdate = true
  }
  const pointers = [0, 1].map((i) => {
    const ctrl = renderer.xr.getController(i),
      grip = renderer.xr.getControllerGrip(i)
    const line = new T.Line(
      new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, 0, -1)]),
      new T.LineBasicMaterial({ color: 0xffae60, transparent: true, opacity: 0.66, depthTest: false }),
    )
    line.renderOrder = 201
    const mark = new T.Mesh(
      new T.SphereGeometry(0.014, 8, 6),
      new T.MeshBasicMaterial({ color: 0xffae60 }),
    )
    const cursor = new T.Mesh(
      new T.SphereGeometry(0.004, 8, 6),
      new T.MeshBasicMaterial({
        color: 0xffe6ae,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    )
    cursor.renderOrder = 202
    cursor.visible = false
    ctrl.add(line, cursor)
    grip.add(mark)
    space.add(ctrl, grip)
    ctrl.addEventListener(
      'connected',
      (e) => (ctrl.userData.hand = (e.data as XRInputSource).handedness),
    )
    ctrl.addEventListener('disconnected', () => {
      grab.delete(ctrl.userData.hand)
      ctrl.userData.hand = undefined
    })
    return { ctrl, line, grip, cursor }
  })
  let calibrate = true
  let rightTriggerBlocked = false
  function recenter() {
    calibrate = true
  }
  const normal = (a = 0) =>
    (Math.sign(a) * Math.max(0, Math.abs(a) - prefs.deadzone)) / (1 - prefs.deadzone)
  function update(frame: XRFrame, c: ControlInput, dt: number): boolean {
    let firing = false
    const ref = renderer.xr.getReferenceSpace()
    if (!ref) return false
    const pose = frame.getViewerPose(ref)
    if (!pose) {
      grab.clear()
      rightTriggerBlocked = false
      if (!panel.visible) action('pause')
      return false
    }
    if (calibrate) {
      const t = pose.transform
      q.set(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w)
      space.rotation.y = -new T.Euler().setFromQuaternion(q, 'YXZ').y
      space.position.set(-t.position.x, -t.position.y, -t.position.z).applyQuaternion(space.quaternion)
      calibrate = false
      grab.clear()
    }
    held.clear()
    let aimed: ReturnType<typeof cockpit.aim>
    for (const input of frame.session.inputSources) {
      const pad = input.gamepad,
        hand = input.handedness,
        right = hand === 'right',
        pointer = pointers.find((p) => p.ctrl.userData.hand === hand)
      if (!pad || !pointer || !frame.getPose(input.targetRaySpace, ref)) continue
      held.add(hand)
      const { ctrl, line, cursor } = pointer
      const down = (i: number) => !!pad.buttons[i]?.pressed
      const pressed = (i: number) => {
        const key = hand + i,
          b = down(i),
          ret = b && !old.get(key)
        old.set(key, b)
        return ret
      }
      if (!right && pressed(3)) action('pause')
      if (!right && pressed(5)) recenter()
      ctrl.getWorldPosition(v)
      ctrl.getWorldQuaternion(q)
      ray.set(v, axis.set(0, 0, -1).applyQuaternion(q))
      const aim = panel.visible ? undefined : cockpit.aim(ray)
      const sheet = panel.visible ? ray.intersectObject(panel, false)[0] : undefined
      const hit = sheet ?? aim
      line.scale.z = hit?.distance ?? 0.35
      line.visible = panel.visible || !!hit
      cursor.visible = !!hit
      if (hit) cursor.position.z = -hit.distance
      if (aim?.spot || aim?.object.userData.keypad) aimed = aim
      const triggerEdge = pressed(0)
      if (right && !down(0)) rightTriggerBlocked = false
      if (triggerEdge && hit) {
        if (right) rightTriggerBlocked = true
        let cmd = aim?.action
        if (sheet?.uv) {
          const y = (1 - sheet.uv.y) * 640 - 105
          cmd = y >= 0 && y % 100 < 84 ? menuButtons[Math.floor(y / 100)] : undefined
        }
        if (cmd) {
          action(cmd)
          if (panel.visible) show(panel.userData.title, panel.userData.detail)
          const actuator = pad.hapticActuators?.[0]
          if (actuator?.pulse) void actuator.pulse(0.28, 45).catch(() => {})
        }
      }
      if (panel.visible) continue
      if (right) {
        if (!hit && !rightTriggerBlocked && down(0)) firing = true
        if (pressed(3)) action('smoke')
        if (pressed(4)) action('gear')
        if (pressed(5)) action('airbrake')
      } else {
        if (!hit && triggerEdge) action('weapon')
        c.brakes = c.brakes || down(4)
        c.yaw = normal(pad.axes[2])
      }
      const gripPose = input.gripSpace && frame.getPose(input.gripSpace, ref)
      if (prefs.grip && down(1) && gripPose) {
        const p = gripPose.transform.position
        v.set(p.x, p.y, p.z).applyQuaternion(space.quaternion)
        if (!grab.has(hand)) grab.set(hand, v.clone())
        const last = grab.get(hand)!
        if (right) {
          c.roll = (v.x - last.x) * 9
          c.pitch = (v.z - last.z) * 9
        } else {
          c.throttle += (last.z - v.z) * 3.1
          last.copy(v)
        }
      } else {
        grab.delete(hand)
        if (!prefs.grip) {
          if (right) {
            c.roll = normal(pad.axes[2])
            c.pitch = normal(pad.axes[3])
          } else c.throttle -= normal(pad.axes[3]) * dt * 0.55
        }
      }
    }
    cockpit.hover(aimed?.object, aimed?.spot)
    for (const h of grab.keys()) if (!held.has(h)) grab.delete(h)
    return firing
  }
  return {
    space,
    menu,
    update,
    show,
    hide() {
      panel.visible = false
    },
    recenter,
    async enter(session: XRSession) {
      old.clear()
      grab.clear()
      rightTriggerBlocked = false
      recenter()
      const xr = renderer.xr
      xr.setFramebufferScaleFactor(prefs.quality === 'Performance' ? 0.8 : 1)
      xr.setFoveation(prefs.quality === 'Ultra' ? 0.2 : 0.65)
      await xr.setSession(session)
      if (session.supportedFrameRates?.includes(72))
        await session.updateTargetFrameRate(72).catch(() => {})
    },
    reset() {
      space.position.setScalar(0)
      space.rotation.set(0, 0, 0)
      panel.visible = false
      grab.clear()
      rightTriggerBlocked = false
    },
  }
}
