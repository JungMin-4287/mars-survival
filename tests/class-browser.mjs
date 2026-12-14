import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFile } from 'node:fs/promises'

const origin = 'https://mission-mars-2050-control.daemos2.chatgpt.site'
const data = new Map()
const env = {
  MISSION_CONTROL_KEY: 'local-test',
  BUCKET: {
    get: async (key) => data.get(key),
    put: async (key, raw, options = {}) => {
      if (options.onlyIf && data.has(key) && options.onlyIf.etagMatches !== data.get(key).etag) return null
      const row = {
        key,
        customMetadata: options.customMetadata,
        etag: crypto.randomUUID(),
        json: async () => JSON.parse(raw),
      }
      data.set(key, row)
      return row
    },
    delete: async (keys) => keys.forEach((k) => data.delete(k)),
    list: async ({ prefix }) => ({ objects: [...data.values()].filter((r) => r.key.startsWith(prefix)) }),
  },
}
execFileSync(process.execPath, ['classroom/build.mjs', '--teacher'])
await copyFile('dist/server/index.js', 'dist/server/teacher.mjs')
execFileSync(process.execPath, ['classroom/build.mjs'])
const teacher = (await import('../dist/server/teacher.mjs')).default
const publicWorker = (await import('../dist/server/index.js')).default
const browser = await chromium.launch({
  executablePath: process.env.MARS_CHROMIUM,
  args: ['--no-sandbox', '--disable-webgl'],
})
try {
  const errors = []
  async function open(url) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    page.setDefaultTimeout(18000)
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('dialog', (d) => d.accept())
    await page.route('**/*', async (route) => {
      const req = route.request()
      const admin = new URL(req.url()).origin === origin
      const headers = await req.allHeaders()
      if (admin) headers['oai-authenticated-user-id'] = 'teacher-local'
      const r = await (admin ? teacher : publicWorker).fetch(
        new Request(req.url(), { headers, method: req.method(), body: req.postData() }),
        env,
      )
      return route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: await r.text() })
    })
    await page.goto(url)
    return page
  }
  const host = await open(origin + '/?room=1-8')
  await host.locator('#copy:enabled').waitFor()
  const join = await host.locator('#link').inputValue()
  assert.match(join, /room=1-8#/)
  const a = await open(join)
  await a.locator('[data-team="1"]').click()
  await a.locator('#alias').fill('별빛토끼')
  await a.locator('#ready').click()
  await host.getByText('✓ 별빛토끼').waitFor()
  const b = await open(join)
  await b.locator('[data-team="3"]').click()
  await b.locator('#alias').fill('붉은여우')
  await b.locator('#ready').click()
  await host.getByText('✓ 붉은여우').waitFor()
  assert.match(await host.locator('#counts').innerText(), /준비 완료 2명/)
  await host.locator('#new-world').click()
  await host.locator('#grade-start:enabled').waitFor()
  await host.locator('#grade-start').click()
  for (const p of [a, b]) {
    await p.locator('#ballot').click()
    await p.locator('#ballot:disabled').waitFor()
  }
  await host.locator('#count-votes').click()
  await host.getByText(/8반 .*\(2표\)/).waitFor()
  await a.getByText('2차 개척 · 먼지 폭풍').waitFor()
  await host.locator('#wave').selectOption('1')
  await host.getByText('변경 적용', { exact: true }).click()
  await a.locator('[data-cell="0"]').waitFor()
  await b.locator('[data-load="0"]').waitFor()
  for (let i = 0; i < 12; i++) await a.locator('[data-cell]').nth(i).click()
  await b.locator('[data-sector="0"].restored').count()
  await b.locator('[data-sector="0"] b').getByText('1 / 3').waitFor()
  await host.getByText(/발전 1\/3/).waitFor()
  assert.deepEqual(errors, [])
  console.log('Teacher, two phones, aliases, lobby, shared grade world, voting, wave control and live progress passed')
} finally {
  await browser.close()
}
