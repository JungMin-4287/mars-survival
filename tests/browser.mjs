import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preview } from 'vite'
import { chromium } from 'playwright'
import { createMission, currentIncident, defaultPlan, runTurn } from '../src/engine.ts'

const server = await preview({ preview: { host: '127.0.0.1', port: 4173 } })
const url = server.resolvedUrls.local[0]
const output = await mkdtemp(join(tmpdir(), 'mars-browser-'))
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.MARS_CHROMIUM,
    args: ['--no-sandbox', ...(process.env.MARS_FALLBACK ? ['--disable-webgl'] : [])],
  })
  for (const viewport of [{ width: 360, height: 800 }, { width: 1366, height: 900 }]) {
    const context = await browser.newContext({ viewport, isMobile: viewport.width === 360, hasTouch: viewport.width === 360 })
    const page = await context.newPage()
    const errors = []
    const external = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', route => {
      if (route.request().url().startsWith(url)) return route.continue()
      external.push(route.request().url())
      return route.abort()
    })
    const fit = async () => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow')
      const short = await page.locator('button:visible, select:visible, input:not([type=radio]):visible, summary:visible, .response:visible')
        .evaluateAll(elements => elements.filter(element => element.getBoundingClientRect().height < 44).map(element => element.textContent))
      assert.deepEqual(short, [], 'all interactive targets at least 44px high')
    }

    await page.goto(url)
    await page.locator('#start').waitFor()
    await fit()
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(() => document.activeElement?.className), 'skip')
    await page.locator('#help').focus()
    await page.keyboard.press('Enter')
    assert.ok(await page.locator('#help-dialog').isVisible())
    await page.keyboard.press('Escape')
    const config = { seed: 'ARES-2050', difficulty: 'training', grade: 1 }
    const equipment = ['reactor', 'recycler', 'rover', 'battery']
    await page.locator('#gear-' + equipment[0]).click()
    assert.equal(await page.locator('.fa-built').count(), 1)
    for (const item of equipment.slice(1)) await page.locator('#gear-' + item).click()
    assert.equal(await page.locator('.fa-built').count(), 4)
    assert.match(await page.locator('#budget-value').innerText(), /120/)
    assert.ok(await page.locator('#gear-electrolyzer').isDisabled())
    await page.screenshot({ path: join(output, `setup-${viewport.width}.png`), fullPage: true })
    await page.locator('#start').click()
    let simulation = createMission(config, equipment)

    while (simulation.status === 'playing') {
      const incident = currentIncident(simulation)
      assert.equal(await page.locator('#incident-title').innerText(), incident.title)
      assert.ok(await page.locator('#advance').isDisabled())
      const actions = incident.responses.flatMap((_, response) => ['rover', 'rest'].map(task => ({ ...defaultPlan, response, task })))
      const outcomes = actions.flatMap(plan => {
        try { return [{ plan, mission: runTurn(simulation, plan) }] } catch { return [] }
      })
      const rank = ({ mission }) => mission.resources.health * 2 + mission.resources.science + mission.budget / 20
      const best = outcomes.sort((first, second) => rank(second) - rank(first))[0]
      await page.locator('#response-' + best.plan.response).check()
      await page.locator('#task').selectOption(best.plan.task)
      assert.match(await page.locator('.forecast p').innerText(), /남은 예산/)
      await fit()
      if (simulation.history.length === 0) await page.screenshot({ path: join(output, `operations-${viewport.width}.png`), fullPage: true })
      await page.locator('#advance').click()
      if (simulation.history.length === 0) {
        const progress = page.locator('#live-progress')
        await page.waitForFunction(() => document.querySelector('#live-progress')?.value > 100)
        assert.equal(await page.locator('.field-board .fa-rover').count(), 1)
        await page.locator('#pause-live').click()
        const paused = await progress.evaluate(element => element.value)
        assert.equal(await page.locator('.field-paused').count(), 1)
        await page.waitForTimeout(200)
        assert.equal(await progress.evaluate(element => element.value), paused)
        await page.locator('#pause-live').click()
        await page.waitForFunction(() => document.querySelector('[data-live-sol]')?.textContent === 'SOL 02')
        await fit()
        await page.screenshot({ path: join(output, `live-${viewport.width}.png`), fullPage: true })
        await page.locator('#report-title').waitFor({ timeout: 15000 })
      } else {
        await page.locator('#finish-live').click()
      }
      assert.match(await page.locator('#report-title').innerText(), /작전|보고/)
      assert.equal(await page.locator('.science > p').innerText(), incident.science)
      simulation = best.mission
      if (simulation.history.length === 3) {
        await page.reload()
        await page.locator('#incident-title').waitFor()
        assert.match(await page.locator('#page-title').innerText(), /16–20일차/)
      } else {
        await page.locator('#continue').click()
      }
    }

    assert.equal(simulation.status, 'success')
    assert.match(await page.locator('h1').innerText(), /30일 생존 성공/)
    assert.equal(await page.locator('tbody tr').count(), 7)
    await fit()
    await page.screenshot({ path: join(output, `result-${viewport.width}.png`), fullPage: true })
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#download').click()])
    const report = JSON.parse(await readFile(await download.path(), 'utf8'))
    assert.equal(report.history.length, 6)
    assert.equal(report.status, 'success')
    await page.emulateMedia({ media: 'print' })
    assert.equal(await page.locator('#print').isVisible(), false)
    await page.emulateMedia({ media: 'screen' })
    await page.reload()
    assert.match(await page.locator('h1').innerText(), /30일 생존 성공/)
    await page.locator('#retry').click()
    await page.getByRole('button', { name: '취소', exact: true }).click()
    assert.match(await page.locator('h1').innerText(), /30일 생존 성공/)
    await page.locator('#retry').click()
    await page.locator('#confirm-reset').click()
    await page.locator('#start').waitFor()
    await page.reload()
    await page.locator('#start').waitFor()

    await page.locator('#difficulty').selectOption('advanced')
    await page.locator('#start').click()
    const risky = { ...config, difficulty: 'advanced' }
    let failure = createMission(risky, [])
    while (failure.status === 'playing') {
      const incident = currentIncident(failure)
      const next = incident.responses.flatMap((_, response) => {
        const plan = { ...defaultPlan, response, task: 'rest', policy: 'recovery' }
        try { return [{ plan, state: runTurn(failure, plan) }] } catch { return [] }
      }).sort((first, second) => first.state.resources.health - second.state.resources.health)[0]
      await page.locator('#response-' + next.plan.response).check()
      await page.locator('#task').selectOption('rest')
      await page.locator('#policy').selectOption('recovery')
      await page.locator('#advance').click()
      await page.locator('#finish-live').click()
      await page.locator('#continue').click()
      failure = next.state
    }
    assert.equal(failure.status, 'failed')
    assert.match(await page.locator('h1').innerText(), /임무 중단/)
    await page.reload()
    assert.match(await page.locator('h1').innerText(), /임무 중단/)
    assert.deepEqual(errors, [])
    assert.deepEqual(external, [])
    await page.locator('#retry').click()
    await page.locator('#confirm-reset').click()
    await page.locator('[data-plot="4"]').click()
    await page.locator('#gear-solar').click()
    assert.match(await page.locator('[data-plot="4"]').getAttribute('aria-label'), /태양광/)
    await page.locator('[data-plot="4"]').click()
    await page.locator('#remove-structure').click()
    assert.match(await page.locator('#budget-value').innerText(), /1,000/)
    await page.locator('[data-plot="4"]').click()
    await page.locator('#gear-reactor').click()
    await page.locator('#gear-rover').click()
    await page.locator('#difficulty').selectOption('training')
    await page.locator('#start').click()
    await page.locator('[data-plot="7"]').click()
    await page.locator('.field-expansion summary').click()
    await page.locator('[data-expand="battery"]').click()
    await page.reload()
    assert.match(await page.locator('[data-plot="7"]').getAttribute('aria-label'), /배터리/)
    await page.locator('#response-0').check()
    await page.locator('#task').selectOption('rest')
    await page.locator('#advance').click()
    await page.locator('#pause-live').click()
    await page.locator('[data-plot="1"]').click()
    await page.locator('#send-survey').click()
    assert.equal(await page.locator('#send-survey').isDisabled(), true)
    assert.match(await page.locator('[data-atlas-count]').innerText(), /1 \/ 8/)
    const origin = await page.locator('.fa-rover').getAttribute('transform')
    await page.locator('#pause-live').click()
    await page.waitForFunction(old => document.querySelector('.fa-rover')?.getAttribute('transform') !== old, origin)
    await page.locator('#finish-live').click()
    assert.match(await page.locator('.debrief').innerText(), /얼음 퇴적층.*물 \+6 L/)
    await page.reload()
    assert.equal(await page.locator('[data-plot="1"].survey-complete').count(), 1)
    await context.close()
    console.log(`${viewport.width}px: success, failure, save/reload, export, reset, keyboard, touch targets and viewport passed`)
  }
} finally {
  await browser?.close()
  await new Promise(resolve => server.httpServer.close(resolve))
  if (!process.env.MARS_KEEP_SCREENSHOTS) await rm(output, { recursive: true, force: true })
  else console.log(output)
}
