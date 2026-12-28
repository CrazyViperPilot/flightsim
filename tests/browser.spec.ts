import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.beforeEach(({ page }) => {
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 600))
  })
  page.on('pageerror', (err) => {
    throw err
  })
})
test('Missionen, Audio, Einstellungen und Hilfe', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('.mission')).toHaveCount(7)
  await page.locator('#prev').click()
  await expect(page.locator('h1')).toHaveText('Rolltraining')
  await expect(page.locator('#count')).toHaveText('07 / 07')
  await page.locator('#next').click()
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
test('Quest 3 mit IWER · XR-Sitzung betreten und beenden', async ({ page }) => {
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
  await page.evaluate(() => (window as any).testDevice.controllers.left.updateAxes('thumbstick', 0, -1))
  await expect(page.locator('#flight')).not.toHaveAttribute('data-power', '28')
  await page.evaluate(() =>
    (window as any).testDevice.controllers.left.updateButtonValue('thumbstick', 1),
  )
  await expect(page.locator('#flight')).toHaveAttribute('data-paused', 'true')
  await page.evaluate(() => (window as any).testSession.end())
  await expect(page.locator('#menu')).toBeVisible()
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
  await expect(page.locator('.mission')).toHaveCount(7)
})

test('Cockpit im Hangar öffnet Anzeigen und kehrt zum Außenmodell zurück', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 600 })
  await page.goto('./hangar.html')
  await expect(page.locator('#status')).toBeHidden()
  await page.locator('#inside').click()
  await page.locator('#panel').click()
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-range', '5')
  // Projected softkey centres at the 16:10 panel preset.
  await page.mouse.click(737, 366)
  await expect(canvas).toHaveAttribute('data-mfd', 'attitude')
  await page.mouse.click(287, 366)
  await expect(canvas).toHaveAttribute('data-range', '10')
  await page.mouse.click(805, 366)
  await expect(canvas).toHaveAttribute('data-mfd', 'systems')
  await page.locator('#seat').click()
  await expect(page.locator('#seat')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#inside').click()
  await expect(page.locator('#belly')).toBeVisible()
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
  await page.mouse.click(385, 202)
  await expect(canvas).toHaveAttribute('data-flood', '3')
  await expect(page.locator('#readout')).toContainText('Innenlicht')
  await page.mouse.click(442, 286)
  await expect(canvas).toHaveAttribute('data-hud', 'false')
  await page.mouse.click(554, 319)
  await expect(canvas).toHaveAttribute('data-mfd', 'off')
  await page.mouse.click(756, 461)
  await expect(canvas).toHaveAttribute('data-control', 'filter')
  await page.locator('#left').click()
  await page.mouse.click(598, 228)
  await expect(canvas).toHaveAttribute('data-range', '10')
  await page.mouse.click(727, 115)
  await expect(canvas).toHaveAttribute('data-mfd', 'engine')
  await expect(canvas).toHaveAttribute('data-hud', 'true')
  await expect(canvas).toHaveAttribute('data-flood', '2')
  await expect(canvas).toHaveAttribute('data-range', '5')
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
