import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { chromium } from 'playwright'

const base = process.env.QA_URL || 'http://localhost:3000'
const browser = await chromium.launch({ channel: 'chromium' })
try {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage()
  const user = {
    id: '11111111-1111-4111-8111-111111111111',
    aud: 'authenticated',
    email: 'fixture@example.com',
    role: 'authenticated',
    user_metadata: { display_name: 'QA Fixture' },
    app_metadata: {},
  }
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      role: 'authenticated',
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString('base64url')
  const session = {
    access_token: 'eyJhbGciOiJIUzI1NiJ9.' + payload + '.fixture',
    token_type: 'bearer',
    expires_in: 3600,
    refresh_token: 'fixture',
    user,
  }
  const rows = new Map([
    ['parichay-in:places:v1', JSON.stringify({ Home: 'Account fixture' })],
  ])
  let cloudUnavailable = false
  await page.route('**/auth/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/token')) return route.fulfill({ json: session })
    if (path.endsWith('/signup')) return route.fulfill({ json: { user } })
    if (path.endsWith('/recover')) return route.fulfill({ json: {} })
    if (path.endsWith('/logout')) return route.fulfill({ status: 204 })
    if (path.endsWith('/user')) return route.fulfill({ json: user })
    return route.fulfill({
      status: 404,
      json: { message: 'Unknown test route' },
    })
  })
  await page.route('**/rest/v1/workspace_entries*', async (route) => {
    if (cloudUnavailable) return route.fulfill({ status: 503, json: {} })
    if (route.request().method() === 'POST') {
      const row = route.request().postDataJSON()
      assert.equal(row.user_id, user.id)
      rows.set(row.entry_key, row.value)
      return route.fulfill({ status: 201 })
    }
    return route.fulfill({
      json: [...rows].map(([entry_key, value]) => ({ entry_key, value })),
    })
  })
  await page.addInitScript(() => {
    if (!localStorage.getItem('fixture-guest')) {
      localStorage.setItem('fixture-guest', 'set')
      localStorage.setItem(
        'parichay-in:places:v1',
        JSON.stringify({ Home: 'Guest fixture' }),
      )
      localStorage.setItem(
        'parichay-in:approved-plans:v1:guest-fixture',
        JSON.stringify({
          id: 'guest-fixture',
          tasks: [
            {
              id: 'task',
              label: 'Guest parcel',
              local: true,
              completed: false,
            },
          ],
        }),
      )
    }
  })
  await page.goto(new URL('/settings', base).href)
  const open = () =>
    page.getByRole('button', { name: 'Profile settings' }).click()
  await open()
  const modal = page.getByRole('dialog')
  await modal.waitFor()
  await mkdir('.npm-cache/qa', { recursive: true })
  for (const width of [1440, 1280, 1024, 768, 430, 390, 360]) {
    await page.setViewportSize({ width, height: 844 })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const report = await new AxeBuilder({ page }).include('.account-dialog').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
    assert.deepEqual(report.violations.map(item => item.id), [], 'Account accessibility at ' + width)
    await page.screenshot({path: '.npm-cache/qa/account-' + width + '.png'})
  }
  await modal.getByRole('button', { name: 'Sign up', exact: true }).click()
  await modal.getByLabel('Email').fill(user.email)
  await modal.getByLabel('Password', { exact: true }).fill('fixture-password')
  await modal.getByRole('button', { name: 'Create account' }).click()
  await modal.getByText(/check your inbox/).waitFor()
  await modal.getByRole('button', { name: 'Log in', exact: true }).click()
  await modal.getByLabel('Password', { exact: true }).fill('fixture-password')
  await modal.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page
    .getByRole('button', { name: 'Import guest plans', exact: true })
    .waitFor()
  assert.equal(
    await page.getByLabel('Home', { exact: true }).inputValue(),
    'Account fixture',
  )
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await page.getByLabel('Your transcript').fill('Take me home')
  await page.getByRole('button', { name: 'Review request' }).click()
  const homeLink = await page.getByRole('link', { name: 'Get Directions' }).getAttribute('href')
  assert.equal(new URL(homeLink).searchParams.get('destination'), 'Account fixture')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  assert(!rows.has('parichay-in:approved-plans:v1:guest-fixture'))
  await page
    .getByRole('button', { name: 'Import guest plans', exact: true })
    .click()
  await page.getByRole('button', { name: 'Confirm guest plan import' }).click()
  await page.waitForFunction(() =>
    document.body.textContent.includes('Account workspace synced.'),
  )
  assert(rows.has('parichay-in:approved-plans:v1:guest-fixture'))
  await page.reload()
  await page
    .getByRole('button', { name: 'Import guest plans', exact: true })
    .waitFor()
  assert.equal(
    await page.getByLabel('Home', { exact: true }).inputValue(),
    'Account fixture',
  )
  cloudUnavailable = true
  await page.reload()
  await page.getByRole('button', { name: 'Retry loading' }).waitFor()
  await page.getByRole('button', { name: 'Continue as guest' }).click()
  assert.equal(
    await page.getByLabel('Home', { exact: true }).inputValue(),
    'Guest fixture',
  )
  cloudUnavailable = false
  await open()
  await modal.getByRole('button', { name: 'Resume account workspace' }).click()
  await page.getByRole('button', { name: 'Import guest plans' }).waitFor()
  assert.equal(
    await page.getByLabel('Home', { exact: true }).inputValue(),
    'Account fixture',
  )
  await open()
  await modal.getByRole('button', { name: 'Log out' }).click()
  await page.getByRole('button', { name: 'Clear guest data' }).waitFor()
  assert.equal(
    await page.getByLabel('Home', { exact: true }).inputValue(),
    'Guest fixture',
  )
  console.log(
    'Mocked Supabase signup, login, assistant home routing, session restoration, consented import, sync, outage fallback and logout passed.',
  )
} finally {
  await browser.close()
}
