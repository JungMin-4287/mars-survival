import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = await preview({ preview: { host: '127.0.0.1', port: 4195 } })
const browser = await chromium.launch({
  executablePath: process.env.MARS_CHROMIUM,
  args: ['--no-sandbox', process.env.MARS_FALLBACK ? '--disable-webgl' : '--enable-unsafe-swiftshader'],
})
try {
  for (const width of [1280, 360]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 360 ? 780 : 800 },
      hasTouch: width === 360,
    })
    page.setDefaultTimeout(35000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 300))
    })
    await page.goto(server.resolvedUrls.local[0])
    await page.locator('.in-3d canvas').waitFor()
    assert.equal(
      await page.locator('.in-3d canvas').getAttribute('data-graphics'),
      process.env.MARS_FALLBACK ? 'canvas' : 'webgl',
    )
    if (width === 360) {
      await page.locator('#drive').tap()
      await page.locator('#target').tap()
      await page.locator('#target').tap()
      await page.waitForFunction(() => document.querySelector('#direction').textContent.includes('태양광 정비소'))
      await page.keyboard.down('ArrowDown')
      await page.waitForFunction(() => Number(document.querySelector('#direction').dataset.south) <= 7)
      await page.keyboard.up('ArrowDown')
      await page.keyboard.down('ArrowRight')
      await page.waitForFunction(() => !document.querySelector('#work').disabled)
      await page.keyboard.up('ArrowRight')
      assert.equal(await page.locator('#work').innerText(), '패널 정비')
      await page.locator('#work').tap()
      await page.waitForFunction(() => document.querySelector('#work').textContent === '기지 인계')
      await page.waitForFunction(() => document.querySelector('#direction').textContent.includes('기지 착륙장'))
      await page.keyboard.down('ArrowUp')
      await page.waitForFunction(() => Number(document.querySelector('#direction').dataset.south) >= -5)
      await page.keyboard.up('ArrowUp')
      await page.keyboard.down('ArrowLeft')
      await page.waitForFunction(() => !document.querySelector('#work').disabled)
      await page.keyboard.up('ArrowLeft')
      await page.locator('#work').tap()
      assert.match(await page.locator('#cargo-info').innerText(), /전력/)
      await page.locator('#drive').tap()
    }
    await page.waitForTimeout(500)
    if (process.env.MARS_KEEP_SCREENSHOTS) await page.screenshot({ path: '/tmp/start-' + width + '.png' })
    for (const id of ['solar', 'greenhouse', 'recycler', 'battery', 'rover']) await page.locator('#gear-' + id).click()
    await page.waitForTimeout(1900)
    if (process.env.MARS_KEEP_SCREENSHOTS) await page.screenshot({ path: '/tmp/build-' + width + '.png' })
    await page.locator('#view').click()
    await page.locator('#expand-map').click()
    await page.locator('.wide-map').waitFor()
    await page.waitForTimeout(400)
    assert.equal(await page.locator('[data-plot]:visible').count(), 0)
    if (process.env.MARS_KEEP_SCREENSHOTS) await page.screenshot({ path: '/tmp/street-' + width + '.png' })
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.wide-map').count(), 0)
    await page.locator('#overview').click()
    await page.locator('#drive').click()
    await page.locator('.driving').waitFor()
    assert.ok(await page.locator('#direction').isVisible())
    await page.locator('#drive').click()
    await page.locator('#start').click()
    await page.locator('#incident-title').waitFor()
    if (width === 360) assert.match(await page.locator('#cargo-info').innerText(), /전력/)
    assert.deepEqual(errors, [])
    await page.close()
    console.log(width, '3D built, street, reset, drive and mission passed')
  }
} finally {
  await browser.close()
  server.httpServer.close()
}
