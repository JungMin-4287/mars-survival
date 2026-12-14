import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = await preview({ preview: { host: '127.0.0.1', port: 4196 } })
const browser = await chromium.launch({
  executablePath: process.env.MARS_CHROMIUM,
  args: ['--no-sandbox', '--disable-webgl'],
})
try {
  for (const width of [360, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 820 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(8000)
    const base = server.resolvedUrls.local[0]
    const check = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.goto(base + '?polar=1')
    await page.locator('#ballot').waitFor()
    await check()
    for (let i = 0; i < 6; i++) {
      await page
        .locator('[data-order=build]')
        .nth(i % 5)
        .click()
      await page
        .locator('[data-order=unit]')
        .nth(i % 2)
        .click()
      await page
        .locator('[data-order=field]')
        .nth(i % 3)
        .click()
      await page.locator('#ballot').click()
      if (i === 2 && process.env.MARS_KEEP_SCREENSHOTS)
        await page.screenshot({ path: '/tmp/polar-' + width + '.png', fullPage: true })
    }
    await page.locator('#again-polar').waitFor()
    await page.locator('#leave-world').click()
    await page.locator('#start').waitFor()
    await page.goto(base + '?defense=1')
    await page.locator('.in-3d canvas').waitFor()
    await check()
    if (process.env.MARS_KEEP_SCREENSHOTS)
      await page.screenshot({ path: '/tmp/defense-' + width + '.png', fullPage: true })
    for (let i = 0; i < 5; i++) {
      await page.locator('[data-sector]').nth(i).click()
      if (i === 0 || i === 4) {
        for (let n = 0; n < 12; n++) await page.locator('[data-cell]').nth(n).click()
      } else if (i === 1) {
        for (let n = 0; n < 6; n++) {
          const wire = page.locator('[data-wire]').nth(n)
          for (let j = 0; j < 4 && (await wire.count()) && !(await wire.getAttribute('class'))?.includes('fixed'); j++)
            await wire.click()
        }
      } else {
        await page.locator('[data-load="0"]').click()
        await page.locator('[data-load="1"]').click()
        await page.locator('#energize').click()
      }
      await page.locator('.success').waitFor()
    }
    await page.locator('#claim').click()
    assert.match(await page.locator('#cargo-info').innerText(), /12 kWh/)
    assert.deepEqual(errors, [])
    console.log(width, 'polar competition, 5 defenses, reward passed')
    await page.close()
  }
} finally {
  await browser.close()
  server.httpServer.close()
}
