import sharp from 'sharp'
import { test, expect, type Page } from '@playwright/test'
import { createServer } from 'vite'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { labelSpot } from '../src/cockpit/bezels'
import { perMetre, rise, type Side } from '../src/cockpit/scope'
import { caps, front } from '../src/cockpit/keypad'
import { closeUpPose } from '../src/cockpit/closeUp'
import { keys } from '../src/cockpit/ufc'
import { plotAt, valleyPlan } from '../src/world/valleyPlan'

test.beforeEach(({ page }) => {
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 600))
  })
  page.on('pageerror', (err) => {
    throw err
  })
})
/** Centres of the keys of the keypad in pixels, as `camera` sees them. */
function keysOnScreen(camera: T.PerspectiveCamera, width: number, height: number) {
  camera.updateMatrixWorld()
  return (action: string): [number, number] => {
    const { x, y } = caps.find((cap) => cap.action === action)!
    const p = new T.Vector3(x, y, front).project(camera)
    return [((p.x + 1) / 2) * width, ((1 - p.y) / 2) * height]
  }
}
/** The usual view of the pilot, see game.ts. */
function pilotCamera(width: number, height: number) {
  const camera = new T.PerspectiveCamera(64, width / height)
  camera.position.set(0, 0.056, 0)
  camera.rotation.x = -0.16
  return camera
}
async function flyAt(page: Page, width: number, height: number, options = {}) {
  await page.setViewportSize({ width, height })
  await page.addInitScript((options) => {
    localStorage.setItem(
      'viper.options',
      JSON.stringify({ quality: 'Performance', assist: true, ...options }),
    )
  }, options)
  await page.goto('./')
  await page.locator('#start').click()
  await expect(page.locator('#flight')).toHaveAttribute('data-ded', 'CNI')
}

// Four rows of six keys each, so that one slow renderer does not exceed the time limit.
for (const [width, height] of [
  [1280, 720],
  [1920, 1080],
])
  for (const part of [0, 1, 2, 3]) {
    const some = caps.slice(part * 6, part * 6 + 6)
    test(`UFC · Mausklicks aus der Pilotensicht bei ${width} × ${height} · ${some.map((c) => c.action).join(' ')}`, async ({
      page,
    }) => {
      await flyAt(page, width, height)
      const flight = page.locator('#flight')
      const key = keysOnScreen(pilotCamera(width, height), width, height)
      expect(caps).toHaveLength(24)
      for (const { action } of some) {
        // The pointer arrives first and then presses. One query for all three
        // answers, because SwiftShader takes long for a frame of this size.
        await page.mouse.click(...key(action))
        expect(
          await flight.evaluate((e: HTMLElement) => [e.style.cursor, e.title, e.dataset.control]),
          action,
        ).toEqual(['pointer', action === 'com1' ? 'COM 1 · Funken' : keys[action], action])
      }
      await page.mouse.move(width / 2, 20)
      await expect(flight).toHaveCSS('cursor', 'auto')
    })
  }

test('UFC · Wegpunkt wählen, Mindesthöhe eingeben, Nahansicht und Neustart', async ({ page }) => {
  const [width, height] = [1280, 720]
  await flyAt(page, width, height)
  const flight = page.locator('#flight')
  const far = keysOnScreen(pilotCamera(width, height), width, height)
  const press = async (key: typeof far, ...actions: string[]) => {
    for (const action of actions) await page.mouse.click(...key(action))
  }
  await expect(flight).toHaveAttribute('data-steer', '')
  await press(far, 'icp4', 'icp2', 'icpEntr')
  await expect(flight).toHaveAttribute('data-ded', 'STPT')
  await expect(flight).toHaveAttribute('data-steer', 'BRIDGE')

  // A press that slides over the keypad neither turns the view nor counts.
  const [x, y] = far('icp5')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 260, y - 200, { steps: 4 })
  await page.mouse.up()
  await expect(flight).toHaveAttribute('data-control', 'icpEntr')
  await press(far, 'icpRcl')
  await expect(flight).toHaveAttribute('data-ded', 'CNI')

  await page.keyboard.press('i')
  await expect(flight).toHaveAttribute('data-close-up', 'keypad')
  await expect(page.locator('#icpView')).toHaveAttribute('aria-pressed', 'true')
  const pose = closeUpPose(width / height, height)
  const camera = new T.PerspectiveCamera(pose.fov, width / height)
  camera.position.copy(pose.position)
  const near = keysOnScreen(camera, width, height)
  // Wait until the camera has arrived.
  await expect
    .poll(async () => {
      await page.mouse.move(width / 2, 20)
      await page.mouse.move(...near('dcsDown'))
      return flight.getAttribute('title')
    })
    .toBe(keys.dcsDown)
  await press(near, 'icp2', ...'50000'.split('').map((n) => 'icp' + n), 'icpEntr')
  await expect(flight).toHaveAttribute('data-ded', 'ALOW')
  await expect(flight).toHaveAttribute('data-alow', 'true')
  // The aircraft still answers to the keys.
  const power = Number(await flight.getAttribute('data-power'))
  await page.keyboard.down('w')
  await expect.poll(async () => Number(await flight.getAttribute('data-power'))).toBeGreaterThan(power)
  await page.keyboard.up('w')
  for (const view of ['left', 'right', 'false']) {
    await page.locator('#icpView').click()
    await expect(flight).toHaveAttribute('data-close-up', view)
  }
  await expect(page.locator('#icpView')).toHaveAttribute('aria-pressed', 'false')

  await page.keyboard.press('r')
  await expect(flight).toHaveAttribute('data-steer', '')
  await expect(flight).toHaveAttribute('data-alow', 'false')
  await expect(flight).toHaveAttribute('data-ded', 'CNI')
})

test('UFC · A-A und A-G wählen die vorhandenen Waffen', async ({ page }) => {
  await flyAt(page, 1280, 720, { weapons: true })
  const flight = page.locator('#flight')
  const key = keysOnScreen(pilotCamera(1280, 720), 1280, 720)
  await expect(flight).toHaveAttribute('data-weapon', 'gun')
  for (const [action, weapon] of [
    ['icpAA', 'aim9x'],
    ['icpAA', 'aim9x'],
    ['icpAG', 'gun'],
  ]) {
    await page.mouse.click(...key(action))
    await expect(flight).toHaveAttribute('data-weapon', weapon)
  }
})

test('Missionen, Audio, Einstellungen und Hilfe', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('.mission')).toHaveCount(11)
  await page.locator('#prev').click()
  await expect(page.locator('h1')).toHaveText('Kunstflug')
  await expect(page.locator('#count')).toHaveText('11 / 11')
  await expect(page.locator('#build')).toHaveText(
    /^Version \d+\.\d+\.\d+ · \d{2}\.\d{2}\.\d{4}, \d{2}:\d{2}:\d{2}$/,
  )
  await page.locator('#next').click()
  await expect(page.locator('#mission')).toHaveText('Freiflug')
  await page.locator('#sound').click()
  await page.locator('#settings').click()
  await page.locator('#quality').selectOption('Performance')
  await page.locator('#ok').click()
  await page.reload()
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#help').click()
  await expect(page.locator('#modal')).toContainText('Seitenruder')
  await page.keyboard.press('Escape')
  await page.locator('#vr').click()
  await expect(page.locator('#modal')).toContainText('Meta Quest')
})
test('Desktopflug, Schub, Pause, Replay, Neustart und Menü', async ({ page }) => {
  await page.goto('./')
  await page.locator('#settings').click()
  await page.locator('#day').selectOption('night')
  await page.locator('#ok').click()
  await page.locator('#start').click()
  await expect(page.locator('#telemetry')).toContainText('kt')
  const flight = page.locator('#flight')
  await expect(flight).toHaveAttribute('data-light', 'night')
  for (const [key, action] of [
    ['l', 'landing'],
    ['j', 'position'],
    ['v', 'restore'],
  ]) {
    await page.keyboard.press(key)
    await expect(flight).toHaveAttribute('data-control', action)
  }
  await page.keyboard.down('w')
  await expect(page.locator('#telemetry')).not.toContainText('28%')
  await page.keyboard.up('w')
  await page.keyboard.press('c')
  await page.keyboard.press('Escape')
  await expect(page.locator('#resume')).toBeVisible()
  await page.locator('#replay').click()
  await expect(page.locator('#goal')).toContainText('Wiederholung')
  await page.keyboard.press('Escape')
  await page.locator('#restart').click()
  await expect(page.locator('#modal')).not.toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('#exit').click()
  await expect(page.locator('#menu')).toBeVisible()
  await page.locator('#settings').click()
  const download = page.waitForEvent('download', { timeout: 10000 })
  await page.locator('#trace').click()
  expect((await download).suggestedFilename()).toBe('viper-telemetrie.json')
})
test('Quest 3 mit IWER · Neuzentrierung und beide Controller', async ({ page }) => {
  await page.addInitScript({
    content:
      readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
      `
 const device=window.testDevice=new IWER.XRDevice(IWER.metaQuest3);
 device.installRuntime({forceInstall:true});
 const request=navigator.xr.requestSession.bind(navigator.xr);
 navigator.xr.requestSession=async (...args)=>window.testSession=await request(...args);
 `,
  })
  await page.goto('./')
  await page.locator('#vr').click()
  await expect(page.locator('#flight')).toBeVisible()
  await expect(page.locator('#modal')).not.toBeVisible()
  await expect(page.locator('#gui')).not.toBeVisible()
  await expect(page.locator('#stats')).toContainText('JSBSim')
  // No layers API here, so the headset keeps its fixed-point depth buffer.
  await expect(page.locator('#stats')).toContainText('Tiefe logarithmisch')
  await page.evaluate(() =>
    (window as any).testDevice.controllers.right.updateButtonValue('thumbstick', 1),
  )
  await expect(page.locator('#flight')).toHaveAttribute('data-smoke', 'true')
  await page.evaluate(() =>
    (window as any).testDevice.controllers.right.updateButtonValue('thumbstick', 0),
  )
  await page.evaluate(() => (window as any).testDevice.controllers.left.updateAxes('thumbstick', 0, -1))
  await expect(page.locator('#flight')).not.toHaveAttribute('data-power', '28')
  await page.evaluate(() =>
    (window as any).testDevice.controllers.left.updateButtonValue('thumbstick', 1),
  )
  await expect(page.locator('#flight')).toHaveAttribute('data-paused', 'true')
  // Move beyond the half-width of the pause menu. The right ray can only
  // reach "Weiterfliegen" once Y has centered the rig on the new head pose.
  await page.evaluate(async () => {
    const { testDevice: device, testSession: session } = window as any
    const { left, right } = device.controllers
    device.position.x += 0.45
    // The menu comes as much closer as the cockpit, by default to 75 %.
    right.position.set(device.position.x, device.position.y + 0.162 * 0.75, device.position.z - 0.3)
    left.updateButtonValue('thumbstick', 0)
    left.updateButtonValue('y-button', 1)
    // The press requests calibration for the following XR frame.
    const frame = () => new Promise((resolve) => session.requestAnimationFrame(resolve))
    await frame()
    await frame()
    left.updateButtonValue('y-button', 0)
    right.updateButtonValue('trigger', 1)
  })
  await expect(page.locator('#flight')).toHaveAttribute('data-paused', 'false')
  await page.evaluate(() => (window as any).testSession.end())
  await expect(page.locator('#menu')).toBeVisible()
})

test('Quest 3 mit IWER · Pausenmenü liegt über HUD und Wolken', async ({ page }) => {
  await page.addInitScript({
    content:
      readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
      `
 const device=window.testDevice=new IWER.XRDevice(IWER.metaQuest3);
 device.installRuntime({forceInstall:true});
 device.stereoEnabled=true;
 `,
  })
  await page.goto('./')
  await page.locator('#vr').click()
  await expect(page.locator('#stats')).toContainText('JSBSim')
  await page.evaluate(() =>
    (window as any).testDevice.controllers.left.updateButtonValue('thumbstick', 1),
  )
  await expect(page.locator('#flight')).toHaveAttribute('data-paused', 'true')
  const { data, info } = await sharp(await page.locator('#flight').screenshot())
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const pixel = (x: number, y: number) => {
    const i = (Math.round(y) * info.width + Math.round(x)) * info.channels
    return [data[i], data[i + 1], data[i + 2]]
  }
  // The menu's own background colour, #0a1926.
  const background = (x: number, y: number) =>
    pixel(x, y).every((value, i) => Math.abs(value - [10, 25, 38][i]) <= 3)
  for (const left of [0, info.width / 2]) {
    // Rows and columns of the menu: dark cockpit parts of the same colour
    // never fill 100 pixels of one line.
    const columns = new Map<number, number>(),
      rows = new Map<number, number>()
    for (let y = 0; y < info.height; y++)
      for (let x = left; x < left + info.width / 2; x++)
        if (background(x, y)) {
          columns.set(x, (columns.get(x) ?? 0) + 1)
          rows.set(y, (rows.get(y) ?? 0) + 1)
        }
    const long = (counts: Map<number, number>) =>
      [...counts].filter(([, count]) => count >= 100).map(([place]) => place)
    const xs = long(columns),
      ys = long(rows),
      x0 = Math.min(...xs),
      y0 = Math.min(...ys),
      width = Math.max(...xs) - x0 + 1,
      height = Math.max(...ys) - y0 + 1
    expect(width, 'Menü im Bild').toBeGreaterThan(200)
    // The gaps between the five buttons show nothing but that colour. Places
    // are in pixels of the 768 × 640 menu texture, whose top six are orange.
    let covered = 0
    for (const row of [197, 297, 397, 497])
      for (let column = 60; column <= 708; column += 4)
        if (!background(x0 + (column / 768) * width, y0 + ((row - 6) / 634) * height)) covered++
    expect(covered, 'durchscheinende Punkte im Menü').toBe(0)
  }
})

// Trigger pull of the right controller, held 15 cm in front of a point given
// in metres from the recentred head.
async function pullTrigger(page: Page, target: number[]) {
  await page.evaluate(async ([x, y, z]) => {
    const { testDevice: device, testSession: session } = window as any
    const { right } = device.controllers
    const frame = () => new Promise((resolve) => session.requestAnimationFrame(resolve))
    const head = device.position
    right.position.set(head.x + x, head.y + y, head.z + z + 0.15)
    await frame()
    await frame()
    right.updateButtonValue('trigger', 1)
    await frame()
    await frame()
    right.updateButtonValue('trigger', 0)
    await frame()
  }, target)
}

test('Quest 3 mit IWER · Cockpitgröße, Sitz und Zeigestrahl', async ({ page }) => {
  await page.addInitScript({
    content:
      readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
      `
 const device=window.testDevice=new IWER.XRDevice(IWER.metaQuest3);
 device.installRuntime({forceInstall:true});
 const request=navigator.xr.requestSession.bind(navigator.xr);
 navigator.xr.requestSession=async (...args)=>window.testSession=await request(...args);
 // Options saved before the cockpit size existed, plus a moved seat.
 if(!localStorage.getItem('viper.options'))
   localStorage.setItem('viper.options', JSON.stringify({quality:'Performance',seatForward:0.1,seatHeight:0.05}));
 `,
  })
  await page.goto('./')
  const flight = page.locator('#flight')
  await page.locator('#vr').click()
  await expect(flight).toHaveAttribute('data-cockpit', '0.75 -0.05 0.1')
  await expect(flight).toHaveAttribute('data-paused', 'false')
  // Step aside and recentre with Y. The seat settings have to stay.
  await page.evaluate(async () => {
    const { testDevice: device, testSession: session } = window as any
    const frame = () => new Promise((resolve) => session.requestAnimationFrame(resolve))
    device.position.x += 0.3
    device.controllers.left.updateButtonValue('y-button', 1)
    await frame()
    await frame()
    device.controllers.left.updateButtonValue('y-button', 0)
  })
  // Labels below the right display, in metres from the design eye.
  const systems = labelSpot('right', 12).toArray()
  const seen = (p: number[], k: number, y: number, z: number) => [k * p[0], y + k * p[1], z + k * p[2]]
  await pullTrigger(page, systems)
  await expect(flight).not.toHaveAttribute('data-control')
  await pullTrigger(page, seen(systems, 0.75, -0.05, 0.1))
  await expect(flight).toHaveAttribute('data-control', 'mfdR12')

  // The session ends. The screen shows the cockpit as before.
  await page.evaluate(() => (window as any).testSession.end())
  await expect(page.locator('#menu')).toBeVisible()
  await expect(flight).toHaveAttribute('data-cockpit', '1 0 0')
  await page.locator('#start').click()
  await expect(page.locator('#telemetry')).toContainText('kt')
  await expect(flight).toHaveAttribute('data-cockpit', '1 0 0')
  await page.keyboard.press('Escape')
  await page.locator('#exit').click()

  // Another size, chosen in the settings. The ray follows.
  await page.locator('#settings').click()
  await expect(page.locator('#cockpitScale')).toHaveValue('0.75')
  await expect(page.locator('#seatForward')).toHaveValue('0.1')
  await page.locator('#cockpitScale').fill('0.6')
  await expect(page.locator('output[for=cockpitScale]')).toHaveText('60 %')
  await expect(page.locator('output[for=seatHeight]')).toHaveText('+5 cm')
  await page.locator('#ok').click()
  await page.locator('#vr').click()
  await expect(flight).toHaveAttribute('data-cockpit', '0.6 -0.05 0.1')
  await expect(flight).toHaveAttribute('data-paused', 'false')
  const engine = labelSpot('right', 14).toArray()
  await pullTrigger(page, seen(engine, 0.6, -0.05, 0.1))
  await expect(flight).toHaveAttribute('data-control', 'mfdR14')
})

test('Cockpit sieht in jeder Größe vom Augenpunkt aus gleich aus', async ({ page }) => {
  // The test page imports the sources, so it needs the dev server.
  const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
  await server.listen()
  try {
    await page.goto(new URL('tests/support/cockpitFit.html', server.resolvedUrls!.local[0]).href)
    await page.waitForFunction(() => 'cockpitFitTest' in window)
    const views = [
      // Panel, HUD and canopy, head moved to the side.
      { eye: [0.08, 0.02, 0.03], pitch: -0.3, yaw: 0 },
      // Side console and canopy over the shoulder.
      { eye: [-0.05, 0, 0], pitch: -0.5, yaw: 1.2 },
    ]
    // A high sun, a low one that grazes the finishes, and night.
    const lights = [
      { night: false, sun: [0.7, 0.2, 0.3] },
      { night: false, sun: [-0.9, 0.07, -0.3] },
      { night: true, sun: [0.7, 0.2, 0.3] },
    ]
    for (const view of views)
      for (const light of lights) {
        const changed = await page.evaluate(
          ([view, light]) =>
            (window as any).cockpitFitTest.difference(
              view,
              { cockpitScale: 0.6, seatForward: 0.1, seatHeight: -0.05 },
              light,
            ),
          [view, light] as const,
        )
        // A few edge pixels round differently.
        expect(changed, JSON.stringify({ ...view, ...light })).toBeLessThan(0.002)
      }
    // Symbols of the HUD lie at infinity: a smaller cockpit and a head moved
    // to the side leave each of them on the same point of the landscape.
    const hud = await page.evaluate(() =>
      (window as any).cockpitFitTest.strayHud({ cockpitScale: 0.6 }, [0.06, 0.02, 0]),
    )
    expect(hud.lit).toBeGreaterThan(200)
    expect(hud.stray).toBeLessThan(hud.lit * 0.01)
  } finally {
    await server.close()
  }
})

test('Quest 3 mit Projektionsschicht · umgekehrter Tiefenpuffer ohne WebGL-Fehler', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID|THREE/.test(m.text())) errors.push(m.text())
  })
  await page.addInitScript({
    content:
      readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
      `new IWER.XRDevice(IWER.metaQuest3).installRuntime({forceInstall:true});` +
      readFileSync('tests/support/projectionLayers.js', 'utf8'),
  })
  await page.goto('./')
  await page.locator('#vr').click()
  await expect(page.locator('#flight')).toBeVisible()
  // The first statistics require a full sampling interval after stereo shader compilation.
  await expect(page.locator('#stats')).toContainText('Tiefe umgekehrt', { timeout: 80000 })
  expect(await page.evaluate(() => (window as any).testLayer.depthFormat)).toBe(0)
  // Sky above and dark panel below, for each eye. A wrong depth range leaves one of them out.
  const [sky, panel] = await page.evaluate(async () => {
    const { width, height, pixels } = await new Promise<any>(
      (done) => ((window as any).testPicture = done),
    )
    const mean = (row: number, eye: number) => {
      let sum = 0
      for (let x = 0; x < width / 2; x++) sum += pixels[(row * width + eye * (width / 2) + x) * 4 + 2]
      return sum / (width / 2)
    }
    return [0.9, 0.12].map((at) => [0, 1].map((eye) => mean(Math.floor(at * height), eye)))
  })
  for (const eye of [0, 1]) {
    expect(sky[eye]).toBeGreaterThan(90)
    expect(panel[eye]).toBeLessThan(60)
  }
  expect(errors).toEqual([])
})

test('Hangar loads, animates, changes viewpoint and returns to missions', async ({ page }) => {
  const shaderErrors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') shaderErrors.push(m.text())
  })
  await page.goto('./')
  await page.locator('#hangar').click()
  await expect(page).toHaveURL(/hangar\.html$/)
  await expect(page.locator('#status')).toBeHidden()
  await expect(page.locator('h1')).toHaveText('F-16C')
  await expect(page.locator('section label').first()).toContainText('Block 50')
  await page.locator('#rear').click()
  for (const name of ['gear', 'brakes', 'test']) {
    const key = page.locator('#' + name)
    await key.click()
    await expect(key).toHaveAttribute('aria-pressed', name === 'gear' ? 'false' : 'true')
  }
  await page.locator('#test').click()
  await page.locator('#belly').click()
  const travel = page.locator('#travel')
  await travel.focus()
  await page.keyboard.press('Home')
  await expect(page.locator('#percent')).toHaveText('0 %')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('#percent')).toHaveText('1 %')
  await page.keyboard.press('End')
  await expect(page.locator('#percent')).toHaveText('100 %')
  await expect(page.locator('#gear')).toHaveAttribute('aria-pressed', 'true')
  expect(shaderErrors).toEqual([])
  await page.locator('#back').click()
  await expect(page.locator('.mission')).toHaveCount(11)
})

test('Cockpit im Hangar öffnet Anzeigen und kehrt zum Außenmodell zurück', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 600 })
  await page.goto('./hangar.html')
  await expect(page.locator('#status')).toBeHidden()
  await page.locator('#inside').click()
  await page.locator('#panel').click()
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-range', '5')
  const camera = new T.PerspectiveCamera(T.MathUtils.radToDeg(2 * Math.atan(1.17 / 1.6)), 1.6)
  camera.position.set(0, -0.07, 0.03)
  camera.lookAt(0, -0.42, -0.665)
  const key = keysOnScreen(camera, 960, 600)
  for (const [action, mode] of [
    ['icpList', 'LIST'],
    ['icp5', 'CRUS'],
    ['dcsRtn', 'CNI'],
    ['icp6', 'TIME'],
    ['icpRcl', 'CNI'],
    ['icp8', 'FIX'],
    ['dcsRtn', 'CNI'],
  ] as const) {
    await page.mouse.click(...key(action))
    await expect(canvas).toHaveAttribute('data-ded', mode)
  }
  // Display keys at 16:10.
  const bezel = bezelOnScreen(camera, 960, 600)
  await page.mouse.click(...bezel('right', 13))
  await expect(canvas).toHaveAttribute('data-mfd', 'ADI')
  await page.mouse.click(...bezel('left', 19))
  await expect(canvas).toHaveAttribute('data-range', '10')
  await page.mouse.click(...bezel('right', 12))
  await expect(canvas).toHaveAttribute('data-mfd', 'SYS')
  await page.locator('#seat').click()
  await expect(page.locator('#seat')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#inside').click()
  await expect(page.locator('#belly')).toBeVisible()
})

test('Fahrwerkshebel, Kontrolllampen und Rahmentasten im Hangar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./hangar.html?view=panel')
  await expect(page.locator('#status')).toBeHidden()
  const canvas = page.locator('canvas')
  // Only the three telltales, excluding the handle and the printed legends.
  const lights = async () => {
    const pixels = await sharp(
      await page.screenshot({ clip: { x: 199, y: 398, width: 68, height: 48 } }),
    )
      .removeAlpha()
      .raw()
      .toBuffer()
    let red = 0,
      green = 0
    for (let i = 0; i < pixels.length; i += 3) {
      const r = pixels[i],
        g = pixels[i + 1]
      if (r > 160 && r > g * 1.5) red++
      if (g > 160 && g > r * 1.5) green++
    }
    return green > 40 ? 'green' : red > 40 ? 'red' : 'off'
  }
  await expect.poll(lights).toBe('green')
  await page.mouse.click(150, 440)
  await expect(page.locator('#gear')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('#percent')).toHaveText('0 %')
  await expect.poll(lights).toBe('off')
  await page.locator('#travel').fill('40')
  await expect.poll(lights).toBe('red')
  for (const [x, y, action] of [
    [172, 520, 'brakes'],
    [260, 494, 'assist'],
    [195, 572, 'airbrake'],
    [280, 542, 'landing'],
    [800, 726, 'fuelTest'],
  ] as const) {
    await page.mouse.click(x, y)
    await expect(canvas).toHaveAttribute('data-control', action)
  }
  await expect(page.locator('#brakes')).toHaveAttribute('aria-pressed', 'true')
  const camera = new T.PerspectiveCamera(T.MathUtils.radToDeg(2 * Math.atan(1.17 / 1.6)), 1.6)
  camera.position.set(0, -0.07, 0.03)
  camera.lookAt(0, -0.42, -0.665)
  const bezel = bezelOnScreen(camera, 1440, 900)
  await page.mouse.click(...bezel('left', 19))
  await expect(canvas).toHaveAttribute('data-range', '10')
  await page.mouse.click(...bezel('right', 13))
  await expect(canvas).toHaveAttribute('data-mfd', 'ADI')
})

test('Direktlink zu den Rundinstrumenten im Hochformat', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./hangar.html?view=analog')
  await expect(page.locator('#status')).toBeHidden()
  await expect(page.locator('#analog')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('canvas')).toHaveAttribute('data-mfd', 'ENG')
  for (const name of ['pilot', 'panel', 'analog', 'left', 'right', 'seat']) {
    await expect(page.locator('#' + name)).toBeInViewport({ ratio: 1 })
  }
  await page.locator('#test').click()
  await page.locator('#night').click()
  await expect(page.locator('canvas')).toHaveAttribute('data-flood', '2')
  await page.locator('#seat').click()
  await expect(page.locator('#seat')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#inside').click()
  await expect(page.locator('#front')).toHaveAttribute('aria-pressed', 'true')
  expect(errors).toEqual([])
})

test('Nacht im Hangar mit Drehreglern, Schaltern und Rückstellung', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 600 })
  await page.goto('./hangar.html')
  await expect(page.locator('#status')).toBeHidden()
  await page.locator('#night').click()
  await page.locator('#inside').click()
  await page.locator('#right').click()
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-flood', '2')
  await page.mouse.click(441, 296)
  await expect(canvas).toHaveAttribute('data-flood', '3')
  await expect(page.locator('#readout')).toContainText('Innenlicht')
  await page.mouse.click(369, 297)
  await expect(canvas).toHaveAttribute('data-hud', 'false')
  await page.mouse.click(424, 232)
  await expect(canvas).toHaveAttribute('data-mfd', 'off')
  await page.locator('#left').click()
  await page.mouse.click(452, 401)
  await expect(canvas).toHaveAttribute('data-control', 'filter')
  await page.mouse.click(463, 336)
  await expect(canvas).toHaveAttribute('data-range', '10')
  await page.mouse.click(484, 269)
  await expect(canvas).toHaveAttribute('data-mfd', 'ENG')
  await expect(canvas).toHaveAttribute('data-hud', 'true')
  await expect(canvas).toHaveAttribute('data-flood', '2')
  await expect(canvas).toHaveAttribute('data-range', '5')
})

test('MFD BRT · fünf sichtbare Stufen und RESET auf die Nachtstufe', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 600 })
  await page.goto('./hangar.html?view=panel')
  await expect(page.locator('#status')).toBeHidden()
  await page.locator('#night').click()
  // Sample the RPM and fuel bars, excluding the illuminated bezel.
  async function brightness() {
    await page.locator('#panel').click()
    const clip = { x: 622, y: 256, width: 103, height: 24 }
    const { channels } = await sharp(await page.screenshot({ clip })).stats()
    return channels[1].mean
  }
  await page.locator('#left').click()
  await page.mouse.click(510, 302)
  await page.mouse.click(510, 302)
  const levels = [await brightness()]
  for (let i = 1; i < 5; i++) {
    await page.locator('#left').click()
    await page.mouse.click(538, 337)
    levels.push(await brightness())
    expect(levels[i]).toBeGreaterThan(levels[i - 1])
  }
  await page.locator('#left').click()
  await page.mouse.click(484, 269)
  expect(Math.abs((await brightness()) - levels[2])).toBeLessThan(1)
})

test('Flugplatz, Lichtwechsel und Rückkehr ins Studio', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.setViewportSize({ width: 720, height: 450 })
  await page.goto('./hangar.html')
  await expect(page.locator('#status')).toBeHidden()
  await page.locator('#airfield').click()
  await expect(page.locator('#apron')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#gear')).toBeHidden()
  await page.locator('#dusk').click()
  await page.locator('#runway').click()
  await page.locator('#night').click()
  await expect(page.locator('#dusk')).toHaveAttribute('aria-pressed', 'false')
  await page.locator('#inside').click()
  await expect(page.locator('#pilot')).toBeVisible()
  await page.locator('#inside').click()
  await expect(page.locator('#runway')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#studio').click()
  await expect(page.locator('#front')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#gear')).toBeVisible()
  expect(errors).toEqual([])
})
test('Rolltraining ab Halle 08 mit Parkbremse und Außenansicht', async ({ page }) => {
  await page.goto('./?mission=taxi')
  await expect(page.locator('.apron')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#start').click()
  await expect(page.locator('#goal')).toContainText('Halle 08')
  await expect(page.locator('#telemetry')).toContainText('HDG 270°')
  await expect(page.locator('#telemetry')).toContainText('0 kt')
  await page.keyboard.down('w')
  await expect(page.locator('#goal')).toContainText('Links in')
  await page.keyboard.up('w')
  await page.keyboard.press('c')
  await page.keyboard.press('Escape')
  await page.locator('#exit').click()
  await expect(page.locator('#menu')).toBeVisible()
})

test('Talbrücke direkt öffnen, Nacht wählen und ins Studio zurückkehren', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./hangar.html?view=bridge')
  await expect(page.locator('#status')).toBeHidden()
  await expect(page.locator('#bridge')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#night').click()
  await expect(page.locator('#night')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#studio').click()
  await expect(page.locator('#front')).toHaveAttribute('aria-pressed', 'true')
  expect(errors).toEqual([])
})

test('Talflug per Direktlink als Demo starten und zur Missionsauswahl zurückkehren', async ({
  page,
}) => {
  await page.goto('./?mission=valley')
  await expect(page.locator('#mission')).toHaveText('Tiefflug')
  await page.locator('#demo').click()
  await expect(page.locator('#flight')).toHaveAttribute('data-demo', 'true')
  await expect(page.locator('#goal')).toContainText('Demo')
  await page.keyboard.press('Escape')
  await page.locator('#exit').click()
  await expect(page.locator('#menu')).toBeVisible()
  await page.locator('#next').click()
  await expect(page.locator('#demo')).toBeHidden()
})

test('Alpenflug starten, spulen und zur Dorfansicht wechseln', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.setViewportSize({ width: 720, height: 450 })
  await page.goto('./hangar.html?view=alpine')
  await expect(page.locator('#status')).toBeHidden()
  await expect(page.locator('#alpine')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#play')).toHaveAttribute('aria-pressed', 'false')
  await page.locator('#play').click()
  await expect(page.locator('#elapsed')).not.toHaveText('0:00')
  await page.locator('#lap').focus()
  await page.keyboard.press('End')
  await expect(page.locator('#play')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('#elapsed')).toHaveText('2:12')
  await page.locator('#grey').click()
  await expect(page.locator('#grey')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#village').click()
  await expect(page.locator('#flyover')).toBeHidden()
  await page.locator('#night').click()
  await expect(page.locator('#grey')).toHaveAttribute('aria-pressed', 'false')
  await page.locator('#studio').click()
  await expect(page.locator('#front')).toHaveAttribute('aria-pressed', 'true')
  expect(errors).toEqual([])
})

test('Deutschland: Startort wählen, fliegen und ins Tal zurückkehren', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('./?mission=germany')
  await page.locator('#pick').click()
  await page.locator('#atlas').click({ position: { x: 1, y: 1 } })
  await expect(page.locator('#confirm')).toBeDisabled()
  await page.locator('#atlas').click()
  await expect(page.locator('#city')).toHaveValue('')
  await expect(page.locator('#city optgroup').first().locator('option')).toHaveCount(15)
  for (const [name, subject] of [
    ['Fähre · Bodensee', 'Fähre'],
    ['Frachter · Rhein', 'Frachter'],
    ['Freileitung · Börde', 'Masten'],
    ['Burg auf Fehmarn', 'Ortskern'],
    ['Windpark · Fehmarn', 'Windpark'],
    ['Nordsee · Borkum Riffgrund', 'Windpark'],
  ]) {
    await page.locator('#city').selectOption(name)
    await expect(page.locator('#approach')).toContainText(subject + ' rechts.')
  }
  await page.locator('#city').selectOption('Rheinbrücke · Speyer')
  await expect(page.locator('#approach')).toContainText('360 m über Grund')
  await page.locator('#city').selectOption('Alpen · Zugspitze')
  await expect(page.locator('#approach')).toContainText('6,5 km Anflug')
  await page.locator('#city').selectOption('Hamburg')
  await expect(page.locator('#approach')).toContainText('Elbphilharmonie')
  await page.locator('#confirm').click()
  await expect(page.locator('#pick')).toContainText('Hamburg')
  await page.locator('#start').click()
  await expect(page.locator('#goal')).toContainText('Hamburg · Elbphilharmonie')
  await page.keyboard.press('z')
  await expect(page.locator('#cityView')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#goal')).toContainText('Z zurück')
  await page.locator('#cityView').click()
  await expect(page.locator('#cityView')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('#overview')).toBeVisible()
  await page.keyboard.press('m')
  await expect(page.locator('#overview')).toBeHidden()
  await page.keyboard.press('c')
  await expect(page.locator('#telemetry')).toContainText('kt')
  await page.locator('#pause').click()
  await page.locator('#exit').click()
  await page.locator('.mission').filter({ hasText: 'Freiflug' }).click()
  await page.locator('#start').click()
  await expect(page.locator('#goal')).toContainText('Freier Flug')
  await expect(page.locator('#mapToggle')).toBeHidden()
  await expect(page.locator('#cityView')).toBeHidden()
  expect(errors).toEqual([])
})

for (const [destination, view, start] of [
  ['Gipfelstation · Zugspitze', 'Gipfelblick', 'zugspitze'],
  ['Röthbachfall', 'Wasserfallblick', 'roethbach'],
  ['Todtnauer Wasserfall', 'Wasserfallblick', 'todtnau'],
  ['Ramsau bei Berchtesgaden', 'Dorfblick'],
  ['Edersee', 'Staumauerblick'],
  ['Burchardkai · Hamburg', 'Hafenblick'],
  ['Westerheversand', 'Leuchtturmblick'],
  ['Stahlwerk · Duisburg', 'Industrieblick'],
  ['Schloss Neuschwanstein', 'Burgblick'],
  ['Fernzug · Bergstraße', 'Zugblick'],
]) {
  test('Deutschland · ' + view + ' öffnen und wieder verlassen · ' + destination, async ({ page }) => {
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    await page.goto('./?mission=germany' + (start ? '&start=' + start : ''))
    if (start) await expect(page.locator('#pick')).toContainText(destination)
    await page.locator('#pick').click()
    if (start) await expect(page.locator('#city')).toHaveValue(destination)
    await page.locator('#city').selectOption(destination)
    await expect(page.locator('#approach')).toContainText('Z für ' + view)
    await page.locator('#confirm').click()
    await page.locator('#start').click()
    await expect(page.locator('#goal')).toContainText(destination)
    await expect(page.locator('#cityView')).toHaveAccessibleName(view)
    await page.keyboard.press('z')
    await expect(page.locator('#goal')).toContainText('Z zurück')
    await page.keyboard.press('z')
    await expect(page.locator('#cityView')).toHaveAttribute('aria-pressed', 'false')
    expect(errors).toEqual([])
  })
}

test('Deutschland · Regen über der A5 bleibt auf den Deutschlandflug beschränkt', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('./?mission=germany')
  await page.locator('#settings').click()
  await expect(page.locator('#weather')).toHaveValue('dry')
  await page.locator('#day').selectOption('day')
  await page.locator('#weather').selectOption('rain')
  await page.locator('#ok').click()
  await page.locator('#pick').click()
  await page.locator('#city').selectOption('A5 · Bensheim')
  await expect(page.locator('#approach')).toContainText('340 m über Grund')
  await page.locator('#confirm').click()
  await page.locator('#start').click()
  await expect(page.locator('#goal')).toContainText('A5 · Bensheim')
  const flight = page.locator('#flight')
  await expect(flight).toHaveAttribute('data-rain', 'true')
  await expect(flight).toHaveAttribute('data-light', 'overcast')
  await page.keyboard.press('c')
  await expect(flight).toHaveAttribute('data-view', 'cockpit')
  await page.keyboard.press('c')
  await expect(flight).toHaveAttribute('data-view', 'external')
  await page.locator('#pause').click()
  await page.locator('#exit').click()
  await page.locator('.mission').filter({ hasText: 'Freiflug' }).click()
  await page.locator('#start').click()
  await expect(page.locator('#goal')).toContainText('Freier Flug')
  await expect(flight).toHaveAttribute('data-rain', 'false')
  await expect(flight).toHaveAttribute('data-light', 'day')
  expect(errors).toEqual([])
})

test('Deutschland · wechselhaftes Wetter wählen, durchfliegen und wieder auf Trocken stellen', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  // Options saved before the front existed hold a rain switch.
  await page.addInitScript(() => {
    if (!localStorage.getItem('viper.options'))
      localStorage.setItem('viper.options', JSON.stringify({ rain: true, quality: 'Performance' }))
  })
  await page.goto('./?mission=germany')
  const flight = page.locator('#flight')
  const choose = async (weather: string) => {
    await page.locator('#weather').selectOption(weather)
    await page.locator('#ok').click()
  }
  await page.locator('#settings').click()
  await expect(page.locator('#weather')).toHaveValue('rain')
  await choose('changeable')
  // The low pass over the Börde starts a few kilometres from the front.
  await page.locator('#pick').click()
  await page.locator('#city').selectOption('Tiefflug · Felder der Börde')
  await page.locator('#confirm').click()
  await page.locator('#start').click()
  await expect(flight).toHaveAttribute('data-weather', 'changeable')
  await expect(flight).toHaveAttribute('data-light', 'day')
  await expect(flight).toHaveAttribute('data-rain', 'false')
  await expect(flight).toHaveAttribute('data-rain', 'true', { timeout: 80000 })
  await page.locator('#pause').click()
  await page.locator('#exit').click()
  await page.locator('#settings').click()
  await expect(page.locator('#weather')).toHaveValue('changeable')
  await choose('dry')
  await page.locator('#start').click()
  await expect(flight).toHaveAttribute('data-weather', 'dry')
  await expect(flight).toHaveAttribute('data-rain', 'false')
  expect(errors).toEqual([])
})

test('Flughilfe ist anfangs aus und bleibt nach dem Einschalten gespeichert', async ({ page }) => {
  // Every save from before the change holds the former default.
  await page.addInitScript(() => {
    if (!localStorage.getItem('viper.options'))
      localStorage.setItem('viper.options', JSON.stringify({ assist: true, volume: 0.3 }))
  })
  await page.goto('./')
  await page.locator('#settings').click()
  await expect(page.locator('#assist')).not.toBeChecked()
  await expect(page.locator('#volume')).toHaveValue('0.3')
  await page.locator('#assist').check()
  await page.locator('#ok').click()
  await page.reload()
  await page.locator('#settings').click()
  await expect(page.locator('#assist')).toBeChecked()
})

test('Deutschland · Gewitter blitzt bei Wechselhaft und lässt sich abschalten', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.addInitScript(() => {
    if (!localStorage.getItem('viper.options'))
      localStorage.setItem(
        'viper.options',
        JSON.stringify({ weather: 'changeable', quality: 'Performance' }),
      )
  })
  await page.goto('./?mission=germany')
  const flight = page.locator('#flight')
  await page.locator('#settings').click()
  // Options saved before the thunderstorm existed. Off in the headset at first.
  await expect(page.locator('#lightning')).toBeChecked()
  await expect(page.locator('#lightningXR')).not.toBeChecked()
  await page.locator('#ok').click()
  // The low pass over the Börde starts a few kilometres from the front.
  await page.locator('#pick').click()
  await page.locator('#city').selectOption('Tiefflug · Felder der Börde')
  await page.locator('#confirm').click()
  await page.locator('#start').click()
  await expect(flight).toHaveAttribute('data-lightning', 'true')
  await expect(flight).toHaveAttribute('data-strike', /\d/, { timeout: 60000 })
  await page.locator('#pause').click()
  await page.locator('#exit').click()
  await page.locator('#settings').click()
  await page.locator('#lightning').uncheck()
  await page.locator('#ok').click()
  await page.locator('#start').click()
  await expect(flight).toHaveAttribute('data-lightning', 'false')
  await expect(flight).not.toHaveAttribute('data-strike')
  expect(errors).toEqual([])
})

test('Deutschland · ab München auf Bahn 08L mit ausgefahrenem Fahrwerk starten', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('./?mission=germany')
  await page.locator('#pick').click()
  await page.locator('#city').selectOption('EDDM')
  await expect(page.locator('#approach')).toContainText('Bahn 08L')
  await page.locator('#confirm').click()
  await page.locator('#start').click()
  await expect(page.locator('#goal')).toContainText('EDDM · München')
  await expect(page.locator('#telemetry')).toContainText('Gear ↓')
  await expect(page.locator('#telemetry')).toContainText('0 kt')
  expect(errors).toEqual([])
})

test('Deutschland · Vorfeld auswählen und in Frankfurt bei Nacht starten', async ({ page }) => {
  await page.goto('./?mission=germany')
  await page.locator('#settings').click()
  await page.locator('#day').selectOption('night')
  await page.locator('#ok').click()
  await page.locator('#pick').click()
  await expect(page.locator('#apron')).toBeHidden()
  await page.locator('#city').selectOption('EDDF')
  await page.locator('#apron').check()
  await expect(page.locator('#approach')).toContainText('gelben Linie')
  await expect(page.locator('#confirm')).toBeInViewport({ ratio: 1 })
  await page.locator('#confirm').click()
  await page.locator('#pick').click()
  await expect(page.locator('#apron')).toBeChecked()
  await page.locator('#confirm').click()
  await page.locator('#start').click()
  await expect(page.locator('#goal')).toContainText('EDDF · Frankfurt')
  await expect(page.locator('#goal')).toContainText('Q/E')
  await expect(page.locator('#telemetry')).toContainText('0 kt')
  await expect(page.locator('#cityView')).toHaveAccessibleName('Flugverkehr')
  await page.keyboard.press('z')
  await expect(page.locator('#goal')).toContainText('Flugverkehr · Bahn 07C')
  await expect(page.locator('#telemetry')).toContainText('Deine F-16C Block 50')
  await page.keyboard.down('w')
  await expect(page.locator('#cityView')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.up('w')
  await expect(page.locator('#goal')).toContainText('Q/E')
  await expect(page.locator('#flight')).toHaveAttribute('data-light', 'night')
})

test('Nacht im Cockpit · Lampentest beleuchtet die Warnung und ihren Rahmen', async ({ page }) => {
  const shaderErrors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' && /shader|webgl/i.test(m.text())) shaderErrors.push(m.text().slice(-800))
  })
  await page.setViewportSize({ width: 960, height: 600 })
  await page.goto('./hangar.html?view=panel')
  await expect(page.locator('#status')).toBeHidden()
  await page.locator('#night').click()
  const red = async (y: number) => {
    const pixels = await sharp(
      await page.screenshot({ clip: { x: 268, y, width: 36, height: 4 } }),
    ).stats()
    return pixels.channels[0].mean
  }
  const off = await red(142)
  const surround = await red(158)
  async function toggleTest() {
    await page.locator('#left').click()
    await page.mouse.click(528, 237)
    await expect(page.locator('canvas')).toHaveAttribute('data-control', 'lampTest')
    await page.locator('#panel').click()
  }
  await toggleTest()
  await expect.poll(() => red(142)).toBeGreaterThan(off + 80)
  await expect.poll(() => red(158)).toBeGreaterThan(surround + 16)
  await toggleTest()
  await expect.poll(() => red(142)).toBeLessThan(off + 10)
  expect(shaderErrors).toEqual([])
})

test('Deutschland · Direktlinks zum Wolkendurchflug und zum Höhenflug', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' || message.text().includes('lightweight cloud layer'))
      errors.push(message.text())
  })
  await page.goto('./?mission=germany&start=clouds')
  await expect(page.locator('#pick')).toContainText('Wolkendurchflug')
  await page.locator('#pick').click()
  await expect(page.locator('#approach')).toContainText('3.250 m')
  await page.goto('./?mission=germany&start=above')
  await expect(page.locator('#pick')).toContainText('Über den Wolken')
  const download = page.waitForResponse((r) => r.url().includes('cloud-volume') && r.ok())
  await page.locator('#start').click()
  await expect(page.locator('#telemetry')).toContainText('HDG 310°')
  await (await download).finished()
  await expect(page.locator('#telemetry')).toContainText(/1[67]\d{3} ft/)
  expect(errors).toEqual([])
})

test('Deutschland · Tiefflug über Berlin und die Felder der Börde', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('./?mission=germany&start=fields')
  await expect(page.locator('#pick')).toContainText('Felder der Börde')
  await page.locator('#pick').click()
  await expect(page.locator('#approach')).toContainText('125 m über Grund · Kurs 003°')
  await page.locator('#city').selectOption('Tiefflug · Berlin')
  await expect(page.locator('#approach')).toContainText('150 m über Grund · Kurs 024°')
  await page.locator('#confirm').click()
  await expect(page.locator('#pick')).toContainText('Tiefflug · Berlin')
  await page.goto('./?mission=germany&start=berlin')
  await expect(page.locator('#pick')).toContainText('Tiefflug · Berlin')
  await page.locator('#start').click()
  await expect(page.locator('#telemetry')).toContainText(/HDG 0?24°/)
  await expect(page.locator('#telemetry')).toContainText('Gear ↑')
  expect(errors).toEqual([])
})

test('Deutschland · Direktanflüge auf Rhein, Nordsee und Bodensee', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  for (const [key, name, height] of [
    ['rhine', 'Frachter · Rhein', '330'],
    ['offshore', 'Nordsee · Borkum Riffgrund', '390'],
    ['ferry', 'Fähre · Bodensee', '320'],
  ]) {
    await page.goto('./?mission=germany&start=' + key)
    await expect(page.locator('#pick')).toContainText(name)
    await page.locator('#pick').click()
    await expect(page.locator('#city')).toHaveValue(name)
    await expect(page.locator('#approach')).toContainText(height + ' m über Grund')
    await page.locator('#confirm').click()
  }
  await page.locator('#start').click()
  await expect(page.locator('#telemetry')).toContainText('Gear ↑')
  await expect(page.locator('#goal')).toContainText('Bodensee')
  expect(errors).toEqual([])
})

for (const [start, place, height, course] of [
  ['forest', 'Schwarzwald', 135, 224],
  ['koenigssee', 'Königssee', 190, 8],
  ['fields', 'Felder der Börde', 125, 3],
] as const) {
  test('Deutschland · Tiefflug starten · ' + place, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error' || message.text().includes('INVALID_OPERATION'))
        errors.push(message.text())
    })
    await page.goto('./?mission=germany&start=' + start)
    if (start === 'koenigssee') {
      await page.locator('#settings').click()
      await page.locator('#day').selectOption('sunset')
      await page.locator('#ok').click()
    }
    await expect(page.locator('#pick')).toContainText('Tiefflug · ' + place)
    await page.locator('#pick').click()
    await expect(page.locator('#city')).toHaveValue('Tiefflug · ' + place)
    await expect(page.locator('#approach')).toContainText(
      height + ' m über Grund · Kurs ' + String(course).padStart(3, '0') + '°',
    )
    await page.locator('#confirm').click()
    await page.locator('#start').click()
    await expect(page.locator('#telemetry')).toContainText(
      'HDG ' + String(course).padStart(3, '0') + '°',
    )
    await expect(page.locator('#telemetry')).toContainText('Gear ↑')
    if (start === 'koenigssee') {
      const flight = page.locator('#flight')
      await expect(flight).toHaveAttribute('data-view', 'external')
      for (const view of ['cockpit', 'external']) {
        await page.keyboard.press('c')
        await expect(flight).toHaveAttribute('data-view', view)
        await expect(flight).toHaveAttribute('data-light', 'sunset')
      }
    }
    expect(errors).toEqual([])
  })
}

test('Formation · neunte Karte, Führung und bestehende Bestwerte', async ({ page }) => {
  await page.goto('./')
  await page.evaluate(() => localStorage.setItem('viper.best.7', '83'))
  for (const [width, height] of [
    [360, 740],
    [390, 844],
    [1024, 768],
    [1280, 720],
    [800, 540],
  ]) {
    await page.setViewportSize({ width, height })
    await page.locator('.mission.formation').click()
    await expect(page.locator('#mission')).toHaveText('Formationsflug')
    await page.evaluate(() => document.fonts.ready)
    expect(
      await page.locator('.mission').evaluateAll((cards) =>
        cards.every((c) => {
          // The background zooms on hover, so check the label itself.
          const title = c.querySelector('b')!
          const text = title.getBoundingClientRect()
          const box = c.getBoundingClientRect()
          return (
            title.scrollWidth <= title.clientWidth &&
            text.left >= box.left &&
            text.right <= box.right &&
            text.top >= box.top &&
            text.bottom <= box.bottom &&
            box.left >= 0 &&
            box.top >= 0 &&
            box.right <= innerWidth &&
            box.bottom <= innerHeight + 1
          )
        }),
      ),
    ).toBe(true)
  }
  await page.locator('#start').click()
  await expect(page.locator('#goal')).toContainText(/Formation.*Abstand.*Höhe.*Seite/)
  await expect(page.locator('#flight')).toHaveAttribute('data-escort', 'leader')
  expect(await page.evaluate(() => localStorage.getItem('viper.best.7'))).toBe('83')
})
test('Flügelmann · Freiflug merkt sich die Auswahl', async ({ page }) => {
  await page.goto('./')
  await page.locator('#settings').click()
  await expect(page.locator('#wingman')).not.toBeChecked()
  await page.locator('#wingman').check()
  await page.locator('#ok').click()
  await page.reload()
  await page.locator('#start').click()
  await expect(page.locator('#flight')).toHaveAttribute('data-escort', 'wingman')
  await expect(page.locator('#telemetry')).toContainText('kt')
})

// Taps the mixed signal on its way to the speakers.
async function listen(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect as any
    AudioNode.prototype.connect = function (this: AudioNode, to: any, ...rest: any[]) {
      if (to === this.context.destination) {
        const tap = ((window as any).testTap = this.context.createAnalyser())
        tap.fftSize = 8192
        connect.call(this, tap)
      }
      return connect.call(this, to, ...rest)
    } as any
  })
  const read = () =>
    page.evaluate(() => {
      const tap = (window as any).testTap as AnalyserNode
      const wave = new Float32Array(tap.fftSize),
        bands = new Float32Array(tap.frequencyBinCount)
      tap.getFloatTimeDomainData(wave)
      tap.getFloatFrequencyData(bands)
      const power = (from: number, to: number) => {
        const hz = tap.context.sampleRate / tap.fftSize
        let sum = 0
        for (let i = Math.ceil(from / hz); i < to / hz; i++) sum += 10 ** (bands[i] / 10)
        return sum
      }
      return {
        state: tap.context.state,
        rms: Math.hypot(...wave) / Math.sqrt(wave.length),
        peak: wave.reduce((a, b) => Math.max(a, Math.abs(b)), 0),
        // The canopy keeps the treble out.
        treble: power(3000, 9000),
      }
    })
  return read
}
test('Ton · Start, Ansicht, Stummschaltung, Pause und Wiederholung', async ({ page }) => {
  const sound = await listen(page)
  await page.goto('./')
  await page.locator('#start').click()
  await expect(page.locator('#telemetry')).toContainText('kt')
  await expect.poll(async () => (await sound()).rms).toBeGreaterThan(0.01)
  expect((await sound()).peak).toBeLessThan(1)
  const inside = (await sound()).treble
  await page.keyboard.press('c')
  await expect(page.locator('#flight')).toHaveAttribute('data-view', 'external')
  await expect.poll(async () => (await sound()).treble).toBeGreaterThan(2 * inside)
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await sound()).state).toBe('suspended')
  await page.locator('#replay').click()
  await expect.poll(async () => (await sound()).state).toBe('running')
  await expect.poll(async () => (await sound()).rms).toBeGreaterThan(0.01)
  await page.keyboard.press('Escape')
  await expect(page.locator('#resume')).toBeVisible()
  await expect.poll(async () => (await sound()).state).toBe('suspended')
  await page.locator('#exit').click()
  await page.locator('#sound').click()
  await page.locator('#start').click()
  await expect(page.locator('#telemetry')).toContainText('kt')
  await expect.poll(async () => (await sound()).state).toBe('running')
  await expect.poll(async () => (await sound()).rms).toBeLessThan(1e-4)
})
test('Ton · Flug mit blockierten Audiodateien', async ({ page }) => {
  let blocked = 0
  await page.route('**/audio/**', (route) => {
    blocked++
    return route.abort()
  })
  const sound = await listen(page)
  await page.goto('./')
  await page.locator('#start').click()
  await expect(page.locator('#telemetry')).toContainText('kt')
  await expect.poll(async () => (await sound()).rms).toBeGreaterThan(0.01)
  expect(blocked).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('#resume')).toBeVisible()
})

test('Waffentöne · Schießplatz feuern und Wiederholung ohne Fehler', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const sound = await listen(page)
  await page.addInitScript(() =>
    localStorage.setItem('viper.options', JSON.stringify({ quality: 'Performance' })),
  )
  await page.goto('./?mission=range')
  await page.locator('#start').click()
  const flight = page.locator('#flight')
  await expect(flight).toHaveAttribute('data-weapons', 'true')
  await expect(flight).toHaveAttribute('data-weapon', 'gun')
  await expect.poll(async () => (await sound()).rms).toBeGreaterThan(0.01)

  // Kanone feuern, Waffe wechseln und AIM-9X starten
  await page.keyboard.down('Space')
  await expect
    .poll(async () => Number((await flight.getAttribute('data-ammo')) ?? 510))
    .toBeLessThan(505)
  await page.keyboard.up('Space')
  expect((await sound()).peak).toBeLessThan(1)

  await page.keyboard.press('x')
  await expect(flight).toHaveAttribute('data-weapon', 'aim9x')
  await page.keyboard.press('Space')
  await expect(flight).toHaveAttribute('data-ammo', '1')
  expect((await sound()).peak).toBeLessThan(1)

  // Pause schaltet sofort stumm, danach Wiederholung abspielen, Tempo wechseln und zurückspulen
  await page.keyboard.press('Escape')
  await expect(page.locator('#resume')).toBeVisible()
  await expect.poll(async () => (await sound()).state).toBe('suspended')

  await page.locator('#replay').click()
  await expect(page.locator('#goal')).toContainText('Wiederholung')
  await expect.poll(async () => (await sound()).state).toBe('running')
  await expect.poll(async () => (await sound()).rms).toBeGreaterThan(0.01)
  expect((await sound()).peak).toBeLessThan(1)

  const timeline = page.locator('#film-time')
  await page.selectOption('#film-speed', '2')
  await page.waitForTimeout(200)
  await timeline.press('Home')
  await page.selectOption('#film-speed', '0.25')
  await page.waitForTimeout(200)
  expect((await sound()).peak).toBeLessThan(1)

  await page.locator('#film-exit').click()
  await expect(page.locator('#resume')).toBeVisible()
  await expect.poll(async () => (await sound()).state).toBe('suspended')
  expect(errors).toEqual([])
})

test('Schießplatz · Waffenwechsel, Feuer, Pause, Wiederholung und Freiflug-Option', async ({ page }) => {
  await page.goto('./')
  await page.evaluate(() => localStorage.setItem('viper.best.8', '91'))
  await page.locator('.mission.range').click()
  await expect(page.locator('#mission')).toHaveText('Schießplatz')
  await expect(page.locator('#demo')).toBeHidden()
  await page.locator('#start').click()
  const flight = page.locator('#flight')
  await expect(flight).toHaveAttribute('data-weapons', 'true')
  await expect(flight).toHaveAttribute('data-weapon', 'gun')
  await expect(flight).toHaveAttribute('data-ammo', '510')
  await expect(page.locator('#goal')).toContainText(/Schießplatz.*GUN 510.*Ziele 0\/9/)

  // Bordkanone feuert im Flug und verringert den Vorrat
  await page.keyboard.down('Space')
  await expect
    .poll(async () => Number((await flight.getAttribute('data-ammo')) ?? 510))
    .toBeLessThan(510)
  await page.keyboard.up('Space')
  // In der Pause wird nicht weitergefeuert
  await page.keyboard.press('Escape')
  await expect(page.locator('#resume')).toBeVisible()
  await expect(flight).toHaveAttribute('data-paused', 'true')
  const afterGun = Number(await flight.getAttribute('data-ammo'))
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
  })
  await page.waitForTimeout(250)
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))
  })
  await expect(flight).toHaveAttribute('data-paused', 'true')
  await expect(flight).toHaveAttribute('data-ammo', String(afterGun))

  // Weiterfliegen, Waffe mit X auf AIM-9X wechseln und starten
  await page.locator('#resume').click()
  await page.keyboard.press('x')
  await expect(flight).toHaveAttribute('data-weapon', 'aim9x')
  await expect(flight).toHaveAttribute('data-ammo', '2')
  await expect(page.locator('#goal')).toContainText('AIM-9X 2')
  await page.keyboard.press('Space')
  await expect(flight).toHaveAttribute('data-ammo', '1')

  // Wiederholung abspielen und beenden
  await page.keyboard.press('Escape')
  await page.locator('#replay').click()
  await expect(page.locator('#goal')).toContainText('Wiederholung')
  await page.waitForTimeout(350)
  await page.keyboard.press('Escape')
  await page.locator('#exit').click()
  await expect(page.locator('#menu')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('viper.best.8'))).toBe('91')
})

test('Waffen · Freiflug merkt sich die Auswahl', async ({ page }) => {
  await page.goto('./')
  await page.locator('#settings').click()
  await expect(page.locator('#weapons')).not.toBeChecked()
  await page.locator('#weapons').check()
  await page.locator('#ok').click()
  await page.reload()
  await page.locator('#start').click()
  const flight = page.locator('#flight')
  await expect(flight).toHaveAttribute('data-weapons', 'true')
  await expect(page.locator('#goal')).toContainText('GUN 510')
})

test('Quest 3 mit IWER · Trigger am Schalter feuert nicht, freier Trigger feuert und wechselt Waffe', async ({
  page,
}) => {
  await page.addInitScript({
    content:
      readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
      `
 const device=window.testDevice=new IWER.XRDevice(IWER.metaQuest3);
 device.installRuntime({forceInstall:true});
 const request=navigator.xr.requestSession.bind(navigator.xr);
 navigator.xr.requestSession=async (...args)=>window.testSession=await request(...args);
 `,
  })
  await page.goto('./?mission=range')
  await page.locator('#vr').click()
  const flight = page.locator('#flight')
  await expect(flight).toBeVisible()
  await expect(flight).toHaveAttribute('data-weapons', 'true')
  await expect(flight).toHaveAttribute('data-weapon', 'gun')
  await expect(flight).toHaveAttribute('data-ammo', '510')

  // Rechter Strahl auf die Taste der Seite ADI bei 75 % Cockpitgröße: bedient nur die Taste, feuert nicht
  const [x, y] = labelSpot('right', 13).multiplyScalar(0.75).toArray()
  await page.evaluate(
    async ([x, y]) => {
      const { testDevice: device, testSession: session } = window as any
      const { right } = device.controllers
      const frame = () => new Promise((resolve) => session.requestAnimationFrame(resolve))
      await frame()
      right.position.set(device.position.x + x, device.position.y + y, device.position.z - 0.2)
      await frame()
      right.updateButtonValue('trigger', 1)
      for (let i = 0; i < 6; i++) await frame()
      right.updateButtonValue('trigger', 0)
      await frame()
    },
    [x, y],
  )
  await expect(flight).toHaveAttribute('data-control', 'mfdR13')
  await expect(flight).toHaveAttribute('data-ammo', '510')

  // Rechter Strahl ins freie Sichtfeld (kein Schalter): Trigger feuert
  await page.evaluate(async () => {
    const { testDevice: device, testSession: session } = window as any
    const { right } = device.controllers
    const frame = () => new Promise((resolve) => session.requestAnimationFrame(resolve))
    right.position.set(device.position.x, device.position.y + 0.15, device.position.z - 0.3)
    await frame()
    await frame()
    right.updateButtonValue('trigger', 1)
  })
  await expect
    .poll(async () => Number((await flight.getAttribute('data-ammo')) ?? 510))
    .toBeLessThan(510)
  await page.evaluate(async () => {
    const { testDevice: device, testSession: session } = window as any
    const { left, right } = device.controllers
    const frame = () => new Promise((resolve) => session.requestAnimationFrame(resolve))
    right.updateButtonValue('trigger', 0)
    left.position.set(device.position.x - 0.15, device.position.y + 0.15, device.position.z - 0.3)
    await frame()
    left.updateButtonValue('trigger', 1)
    await frame()
    await frame()
    left.updateButtonValue('trigger', 0)
  })
  await expect(flight).toHaveAttribute('data-weapon', 'aim9x')
  await page.evaluate(() => (window as any).testSession.end())
  await expect(page.locator('#menu')).toBeVisible()
})

test('Quest 3 mit IWER · COM 1 funkt in VR bei 60, 75 und 100 % mit Haptik', async ({ page }) => {
  await page.addInitScript({
    content:
      readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
      `
 const device=window.testDevice=new IWER.XRDevice(IWER.metaQuest3);
 device.installRuntime({forceInstall:true});
 window.hapticPulses=[];
 const request=navigator.xr.requestSession.bind(navigator.xr);
 navigator.xr.requestSession=async (...args)=>{
   const session=window.testSession=await request(...args);
   const origRaf=session.requestAnimationFrame.bind(session);
   session.requestAnimationFrame=(cb)=>origRaf((t,frame)=>{
     for(const src of frame.session.inputSources){
       const pad=src.gamepad;
       if(pad&&!pad._hapticPatched){
         pad._hapticPatched=true;
         const list=pad.hapticActuators;
         if(list&&list[0]&&list[0].pulse){
           const origPulse=list[0].pulse.bind(list[0]);
           list[0].pulse=(v,d)=>{window.hapticPulses.push([v,d]);return origPulse(v,d)};
         }else{
           Object.defineProperty(pad,'hapticActuators',{configurable:true,value:[{pulse:(v,d)=>{window.hapticPulses.push([v,d]);return Promise.resolve(true)}}]});
         }
       }
     }
     return cb(t,frame);
   });
   return session;
 };
 if(!localStorage.getItem('viper.options'))
   localStorage.setItem('viper.options', JSON.stringify({quality:'Performance',cockpitScale:0.75,seatForward:0.1,seatHeight:0.05}));
 `,
  })
  await page.goto('./')
  // Select Starttraining (mission 1, runway 36).
  await page.locator('#next').click()
  await expect(page.locator('#mission')).toHaveText('Starttraining')
  const flight = page.locator('#flight')
  const pad = (action: string) => {
    const { x, y } = caps.find((cap) => cap.action === action)!
    return [x, y, front]
  }
  const com1 = pad('com1')
  const seen = (p: number[], k: number, y: number, z: number) => [k * p[0], y + k * p[1], z + k * p[2]]

  // Track every data-radio transition so slow SwiftShader frames never miss a short Pilot call.
  const radioLog = async () => page.evaluate(() => (window as any).radioSeen as string[])
  const resetRadioLog = async () =>
    page.evaluate(() => {
      const w = window as any
      w.radioSeen = []
      w.hapticPulses.length = 0
      if (!w.radioObserver) {
        const el = document.getElementById('flight')!
        w.radioObserver = new MutationObserver(() => {
          const val = el.dataset.radio
          if (val && w.radioSeen[w.radioSeen.length - 1] !== val) w.radioSeen.push(val)
        })
        w.radioObserver.observe(el, { attributes: true, attributeFilter: ['data-radio'] })
      }
      const cur = document.getElementById('flight')?.dataset.radio
      if (cur) w.radioSeen.push(cur)
    })

  // 75 % scale + moved seat (+10 cm forward, +5 cm height).
  await resetRadioLog()
  await page.locator('#vr').click()
  await expect(flight).toHaveAttribute('data-cockpit', '0.75 -0.05 0.1')
  await expect(flight).toHaveAttribute('data-paused', 'false')
  await expect(flight).toHaveAttribute('data-radio', 'COM 1 · Startfreigabe anfragen')
  await pullTrigger(page, seen(com1, 0.75, -0.05, 0.1))
  await expect(flight).toHaveAttribute('data-control', 'com1')
  expect(await page.evaluate(() => (window as any).hapticPulses.length)).toBeGreaterThanOrEqual(1)
  await expect
    .poll(async () => (await radioLog()).some((s) => /Tower · (Start frei|Warten), Bahn 36/.test(s)), {
      timeout: 20000,
    })
    .toBe(true)
  expect(await radioLog()).toContain('COM 1 · Startfreigabe anfragen')
  // The ray also enters a steerpoint. Every key answers with a pulse.
  await page.evaluate(() => ((window as any).hapticPulses.length = 0))
  for (const action of ['icp4', 'icp2', 'icpEntr']) {
    await pullTrigger(page, seen(pad(action), 0.75, -0.05, 0.1))
    await expect(flight).toHaveAttribute('data-control', action)
  }
  await expect(flight).toHaveAttribute('data-ded', 'STPT')
  await expect(flight).toHaveAttribute('data-steer', 'BRIDGE')
  expect(await page.evaluate(() => (window as any).hapticPulses.length)).toBeGreaterThanOrEqual(3)
  await page.evaluate(() => (window as any).testSession.end())
  await expect(page.locator('#menu')).toBeVisible()

  // 60 % scale + moved seat (-8 cm forward, -5 cm height).
  await page.locator('#settings').click()
  await page.locator('#cockpitScale').fill('0.6')
  await page.locator('#seatForward').fill('-0.08')
  await page.locator('#seatHeight').fill('-0.05')
  await page.locator('#ok').click()
  await resetRadioLog()
  await page.locator('#vr').click()
  await expect(flight).toHaveAttribute('data-cockpit', '0.6 0.05 -0.08')
  await expect(flight).toHaveAttribute('data-radio', 'COM 1 · Startfreigabe anfragen')
  await pullTrigger(page, seen(com1, 0.6, 0.05, -0.08))
  await expect(flight).toHaveAttribute('data-control', 'com1')
  expect(await page.evaluate(() => (window as any).hapticPulses.length)).toBeGreaterThanOrEqual(1)
  await expect
    .poll(
      async () =>
        (await radioLog()).some((s) =>
          /Pilot · Startbereit, Bahn 36|Tower · (Start frei|Warten), Bahn 36/.test(s),
        ),
      { timeout: 15000 },
    )
    .toBe(true)
  await page.evaluate(() => (window as any).testSession.end())
  await expect(page.locator('#menu')).toBeVisible()

  // 100 % scale + neutral seat.
  await page.locator('#settings').click()
  await page.locator('#cockpitScale').fill('1')
  await page.locator('#seatForward').fill('0')
  await page.locator('#seatHeight').fill('0')
  await page.locator('#ok').click()
  await resetRadioLog()
  await page.locator('#vr').click()
  await expect(flight).toHaveAttribute('data-cockpit', '1 0 0')
  await expect(flight).toHaveAttribute('data-radio', 'COM 1 · Startfreigabe anfragen')
  await pullTrigger(page, seen(com1, 1, 0, 0))
  await expect(flight).toHaveAttribute('data-control', 'com1')
  expect(await page.evaluate(() => (window as any).hapticPulses.length)).toBeGreaterThanOrEqual(1)
  await expect
    .poll(
      async () =>
        (await radioLog()).some((s) =>
          /Pilot · Startbereit, Bahn 36|Tower · (Start frei|Warten), Bahn 36/.test(s),
        ),
      { timeout: 15000 },
    )
    .toBe(true)
  await page.evaluate(() => (window as any).testSession.end())
  await expect(page.locator('#menu')).toBeVisible()
})

test.describe('Touch', () => {
  test.use({ hasTouch: true })
  test('Kino · Pause, Spulen, Tempo, Kamera und Weiterflug', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 740 })
    await page.addInitScript(() =>
      localStorage.setItem('viper.options', JSON.stringify({ quality: 'Performance' })),
    )
    await page.goto('./')
    await page.click('#start')
    await expect(page.locator('#telemetry')).toContainText('kt')
    await expect(page.locator('#stats')).toContainText('JSBSim')
    await page.keyboard.press('Escape')
    await page.tap('#replay')
    await page.keyboard.press('Space')
    const timeline = page.locator('#film-time')
    await expect(page.locator('#film-play')).toHaveText('Start')
    const held = await timeline.inputValue()
    await page.keyboard.press('r')
    await page.keyboard.press('c')
    await page.waitForTimeout(180)
    expect(await timeline.inputValue()).toBe(held)
    await page.selectOption('#film-speed', '0.25')
    await expect(page.locator('#film-speed')).toHaveValue('0.25')
    await page.selectOption('#film-camera', 'wing')
    await expect(page.locator('#film-camera')).toHaveValue('wing')
    await timeline.press('End')
    await expect(page.locator('#film-play')).toHaveText('Noch einmal')
    await timeline.press('Home')
    await expect(timeline).toHaveValue('0')
    await page.tap('#film-play')
    await expect.poll(async () => Number(await timeline.inputValue())).toBeGreaterThan(0)
    await page.tap('#film-exit')
    await page.click('#resume')
    await expect(page.locator('#flight')).toHaveAttribute('data-paused', 'false')
    await expect(page.locator('#flight')).toHaveAttribute('data-view', 'cockpit')
    await expect(timeline).toBeHidden()
  })
})

test('Funkverkehr ohne Audiodateien, Antwort und Einstellungen', async ({ page }) => {
  await page.route('**/audio/**', (route) => route.abort())
  await page.goto('./?mission=taxi')
  await page.click('#settings')
  await expect(page.locator('#radio')).toBeChecked()
  await expect(page.locator('#radioCaptions')).toBeChecked()
  await page.selectOption('#quality', 'Performance')
  await page.click('#ok')
  await page.click('#start')
  const sub = page.locator('#transmission')
  await expect(sub).toContainText('Tower')
  await page.keyboard.press('u')
  await expect(sub).toContainText('Pilot')
  await page.keyboard.press('Escape')
  await expect(sub).toBeHidden()
  await page.click('#options')
  await page.uncheck('#radioCaptions')
  await page.uncheck('#radio')
  await page.click('#ok')
  await page.click('#restart')
  await expect(page.locator('#flight')).toHaveAttribute('data-paused', 'false')
  await expect(sub).toBeHidden()
  await page.keyboard.press('Escape')
  await page.click('#options')
  await expect(page.locator('#radio')).not.toBeChecked()
  await expect(page.locator('#radioCaptions')).not.toBeChecked()
})

test('Funkverfahren · Knopftext, Anfrage, Tower-Antwort und Rücklesen', async ({ page }) => {
  await page.goto('./')
  await page.click('#settings')
  await page.selectOption('#quality', 'Performance')
  await page.click('#ok')
  await page.locator('#missions button', { hasText: 'Starttraining' }).click()
  await page.click('#start')
  const action = page.locator('#radio-action')
  const sub = page.locator('#transmission')
  await expect(action).toHaveText('Startfreigabe anfragen')
  await action.click()
  await expect(sub).toContainText('Pilot · Startbereit, Bahn 36.')
  await expect(sub).toContainText('Tower ·')
  await expect(sub).toContainText('Bahn 36')
  await expect(action).toContainText('bestätigen')
  await page.keyboard.press('u')
  await expect(sub).toContainText('Pilot ·')
  await expect(sub).toContainText('36, Viper One.')
})

test.describe('Kunstflug', () => {
  test.use({ hasTouch: true })
  test('Rauch, Ergebnis und Spulen', async ({ page }) => {
    // Keep the real worker and controls. Skip the wait for the deadline once the trace exists.
    await page.addInitScript(() => {
      localStorage.setItem(
        'viper.options',
        JSON.stringify({ assist: true, assistChosen: true, quality: 'Performance' }),
      )
      localStorage.setItem('viper.best.9', '84')
      window.Worker = class extends Worker {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, options)
          this.addEventListener('message', (e) => {
            if (e.data.type === 'state' && e.data.state.time > 0.5) sessionStorage.hasTrace = '1'
            if (e.data.type === 'state' && sessionStorage.finishShow) e.data.state.time = 180
          })
        }
      }
    })
    await page.goto('./?mission=aerobatics')
    await expect(page.locator('#mission')).toHaveText('Kunstflug')
    await page.locator('#start').click()
    const flight = page.locator('#flight')
    await expect(page.locator('#goal')).toContainText(/Rolle.*Flughilfe/)
    await expect(flight).toHaveAttribute('data-smoke', 'true')
    await page.waitForFunction(() => sessionStorage.hasTrace)
    await page.keyboard.press('o')
    await expect(page.locator('#smoke')).toHaveAttribute('aria-pressed', 'false')
    await page.locator('#smoke').tap()
    await expect(page.locator('#smoke')).toHaveAttribute('aria-pressed', 'true')
    await page.evaluate(() => {
      sessionStorage.finishShow = '1'
    })
    await expect(page.locator('#modal')).toContainText(/Rolle.*Looping.*Messerflug.*Immelmann.*Überflug/)
    expect(
      await page.evaluate(() => [
        localStorage['viper.best.9'],
        localStorage['viper.best.10'],
        JSON.parse(localStorage['viper.options']).assist,
      ]),
    ).toEqual(['84', '0', true])
    await page.locator('#replay').click()
    await page.locator('#film-play').click()
    const seek = async (t: number) =>
      page.locator('#film-time').evaluate((input: HTMLInputElement, t) => {
        input.value = String(t)
        input.dispatchEvent(new Event('input'))
      }, t)
    await seek(0)
    await expect(flight).toHaveAttribute('data-smoke', 'false')
    await seek(0.35)
    await expect(flight).toHaveAttribute('data-smoke', 'true')
    await seek(0)
    await expect(flight).toHaveAttribute('data-smoke', 'false')
  })
})
test('Felder im Übungstal: Shader und Rechencode ziehen dieselben Grenzen', async ({ page }) => {
  const size = 200
  const place = (i: number, j: number) => [-1390 + i * 13.9, 8300 - j * 107.3 - i * 0.37] as const
  const drawn = await page.evaluate(
    ([plan, size]) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true })!
      const program = gl.createProgram()
      for (const [type, source] of [
        [
          gl.VERTEX_SHADER,
          'void main(){gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.,0,1);}',
        ],
        [
          gl.FRAGMENT_SHADER,
          `precision highp float; precision highp int; out vec4 ink; ${plan}
          void main(){
            vec2 n=floor(gl_FragCoord.xy), furrows; float seed,edge,kind;
            vec2 m=vec2(-1390.+n.x*13.9,8300.-n.y*107.3-n.x*.37);
            ink=plan(m,seed,edge,kind,furrows)?vec4(seed,edge/64.,kind/2.,1.):vec4(0.);
          }`,
        ],
      ] as const) {
        const shader = gl.createShader(type)!
        gl.shaderSource(shader, '#version 300 es\n' + source)
        gl.compileShader(shader)
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!)
        gl.attachShader(program, shader)
      }
      gl.linkProgram(program)
      gl.useProgram(program)
      gl.viewport(0, 0, size, size)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      const pixels = new Uint8Array(size * size * 4)
      gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return [...pixels]
    },
    [valleyPlan, size] as const,
  )
  let fields = 0,
    wrong = 0
  for (let j = 0, n = 0; j < size; j++)
    for (let i = 0; i < size; i++, n += 4) {
      const plot = plotAt(...place(i, j))
      if (plot) fields++
      const wanted = plot
        ? [plot.seed, plot.edge / 64, ['hedge', 'track', 'verge'].indexOf(plot.kind) / 2, 1]
        : [0, 0, 0, 0]
      if (wanted.some((v, k) => Math.abs(Math.min(1, v) * 255 - drawn[n + k]) > 1.6)) wrong++
    }
  expect(fields).toBeGreaterThan(size * size * 0.5)
  // Places right on a boundary may fall to either side.
  expect(wrong).toBeLessThan(fields * 0.002)
})

test('Quest 3 mit IWER · Deutschland nutzt lite-Geländeshader, ?ground=full erzwingt full und Export nennt Variante', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.addInitScript({
    content:
      readFileSync('node_modules/iwer/build/iwer.min.js', 'utf8') +
      `
  if (!localStorage.getItem('viper.options'))
    localStorage.setItem('viper.options', JSON.stringify({ quality: 'Performance', stats: true }));
  const device = window.testDevice = new IWER.XRDevice(IWER.metaQuest3);
  device.installRuntime({ forceInstall: true });
  const request = navigator.xr.requestSession.bind(navigator.xr);
  navigator.xr.requestSession = async (...args) => (window.testSession = await request(...args));
  `,
  })

  // 1. Default WebXR over Germany -> lite ground shader.
  await page.goto('./?mission=germany&start=berlin')
  await page.locator('#vr').click()
  const flight = page.locator('#flight')
  await expect(flight).toBeVisible({ timeout: 60000 })
  await expect(flight).toHaveAttribute('data-ground', 'lite')
  await expect(page.locator('#stats')).toContainText('Boden lite', { timeout: 60000 })
  // Wait briefly so at least 2 flight states are recorded before ending session.
  await page.waitForTimeout(300)
  await page.evaluate(() => (window as any).testSession?.end())
  await expect(page.locator('#menu')).toBeVisible()
  await page.waitForFunction(
    () =>
      new Promise<boolean>((resolve) => {
        const req = indexedDB.open('viper', 1)
        req.onerror = () => resolve(false)
        req.onsuccess = () => {
          const db = req.result
          if (!db.objectStoreNames.contains('replay')) {
            db.close()
            resolve(false)
            return
          }
          const get = db.transaction('replay', 'readonly').objectStore('replay').get('traces')
          get.onsuccess = () => {
            const ok = Array.isArray(get.result) && get.result.length >= 1
            db.close()
            resolve(ok)
          }
          get.onerror = () => {
            db.close()
            resolve(false)
          }
        }
      }),
  )

  // 2. WebXR with ?ground=full -> full ground shader.
  await page.goto('./?mission=germany&start=berlin&ground=full')
  await page.locator('#vr').click()
  await expect(flight).toBeVisible({ timeout: 60000 })
  await expect(flight).toHaveAttribute('data-ground', 'full')
  await expect(page.locator('#stats')).toContainText('Boden full', { timeout: 60000 })
  await page.waitForTimeout(300)
  await page.evaluate(() => (window as any).testSession?.end())
  await expect(page.locator('#menu')).toBeVisible()

  // 3. Export telemetry JSON and check both variants are recorded.
  await page.locator('#settings').click()
  const download = page.waitForEvent('download', { timeout: 15000 })
  await page.locator('#trace').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('viper-telemetrie.json')
  const path = await file.path()
  const exported = JSON.parse(readFileSync(path!, 'utf8'))
  expect(exported.version).toBe(3)
  expect(exported.flights.map((f: { ground: unknown }) => f.ground)).toEqual(['lite', 'full'])
  expect(errors).toEqual([])
})

/** Where the pilot sees the label of a key. The lower keys themselves lie below the picture. */
const bezelOnScreen = (camera: T.PerspectiveCamera, width: number, height: number) => {
  camera.updateMatrixWorld()
  return (side: Side, key: number): [number, number] => {
    const { x, y } = labelSpot(side, key).project(camera)
    return [((1 + x) / 2) * width, ((1 - y) / 2) * height]
  }
}
/** Where the pilot sees a point of the scope, in display pixels from its middle. */
const scopeOnScreen = (camera: T.PerspectiveCamera, width: number, height: number) => {
  camera.updateMatrixWorld()
  return (side: Side, u: number, v: number): [number, number] => {
    const { x, y } = new T.Vector3(
      (side === 'left' ? -0.35 : 0.35) + u / perMetre,
      -0.396 + (rise - v) / perMetre,
      -0.665,
    ).project(camera)
    return [((1 + x) / 2) * width, ((1 - y) / 2) * height]
  }
}

for (const [width, height] of [
  [1280, 720],
  [1920, 1080],
])
  test(`MFD · Seiten wechseln, Menü und Tauschen mit der Maus bei ${width} × ${height}`, async ({
    page,
  }) => {
    await flyAt(page, width, height)
    const flight = page.locator('#flight')
    const key = bezelOnScreen(pilotCamera(width, height), width, height)
    const shown = () => flight.evaluate((e: HTMLElement) => [e.dataset.leftMfd, e.dataset.mfd])
    // One query for all answers, because SwiftShader takes long for a frame of this size.
    const state = () =>
      flight.evaluate((e: HTMLElement) => [
        e.title,
        e.dataset.control,
        e.dataset.leftMfd,
        e.dataset.mfd,
      ])
    await expect.poll(shown).toEqual(['HSD', 'ENG'])
    for (const [side, number, title, pages] of [
      ['left', 13, 'SMS · Waffen und Außenlasten', ['SMS', 'ENG']],
      ['right', 15, 'Bildschirme tauschen', ['ENG', 'SMS']],
      ['left', 14, 'Menü aller Seiten', ['ENG', 'SMS']],
      ['left', 3, 'CHKL · Checklisten', ['CHKL', 'SMS']],
    ] as const) {
      await page.mouse.click(...key(side, number))
      const action = (side === 'left' ? 'mfdL' : 'mfdR') + number
      await expect.poll(state).toEqual([title, action, ...pages])
    }
    // A key without a label neither answers nor lights up.
    await page.mouse.click(...key('right', 9))
    await expect.poll(state).toEqual(['', 'mfdL3', 'CHKL', 'SMS'])
    await page.keyboard.press('r')
    await expect.poll(shown).toEqual(['HSD', 'ENG'])
  })

test('MFD · Ziel auf der Karte wird Wegpunkt des UFC, auch in der Nahansicht', async ({ page }) => {
  const [width, height] = [1280, 720]
  await flyAt(page, width, height)
  const flight = page.locator('#flight')
  await page.keyboard.press('i')
  await page.keyboard.press('i')
  await expect(flight).toHaveAttribute('data-close-up', 'left')
  const pose = closeUpPose(width / height, height, 'left')
  const camera = new T.PerspectiveCamera(pose.fov, width / height)
  camera.position.copy(pose.position)
  const key = bezelOnScreen(camera, width, height)
  const scope = scopeOnScreen(camera, width, height)
  // Wait until the camera has arrived.
  await expect
    .poll(async () => {
      await page.mouse.move(width / 2, 20)
      await page.mouse.move(...key('left', 18))
      return flight.getAttribute('title')
    })
    .toBe('Kartenbereich kleiner')
  // The pointer names what it would choose.
  let name = ''
  search: for (const r of [0, 50, 100, 140])
    for (let i = 0; i < (r ? 8 : 1); i++) {
      const a = (i * Math.PI) / 4
      await page.mouse.move(...scope('left', r * Math.sin(a), -r * Math.cos(a)))
      name = (await flight.getAttribute('title')) ?? ''
      if (name) {
        await page.mouse.down()
        await page.mouse.up()
        break search
      }
    }
  expect(name).not.toBe('')
  await expect(flight).toHaveAttribute('data-control', /^mfdL:\d+$/)
  await expect(flight).toHaveAttribute('data-steer', name)
  await page.mouse.click(...key('left', 17))
  await expect(flight).toHaveAttribute('data-steer', '')
})

test('MFD · Radar findet die Drohnen, SMS wählt die Waffe', async ({ page }) => {
  await flyAt(page, 1280, 720, { weapons: true })
  const flight = page.locator('#flight')
  const key = bezelOnScreen(pilotCamera(1280, 720), 1280, 720)
  await page.mouse.click(...key('left', 12))
  await expect(flight).toHaveAttribute('data-left-mfd', 'FCR')
  await page.mouse.click(...key('left', 19))
  await expect(flight).toHaveAttribute('data-control', 'mfdL19')
  await expect
    .poll(async () => {
      await page.mouse.click(...key('left', 7))
      return flight.getAttribute('data-contact')
    })
    .toMatch(/^DRONE \d$/)
  await expect(flight).toHaveAttribute('data-weapon', 'gun')
  await page.mouse.click(...key('left', 13))
  await expect(flight).toHaveAttribute('data-left-mfd', 'SMS')
  await page.mouse.click(...key('left', 18))
  await expect(flight).toHaveAttribute('data-weapon', 'aim9x')
  await expect(flight).toHaveAttribute('data-ammo', '2')
})
