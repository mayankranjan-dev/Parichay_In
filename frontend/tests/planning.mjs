import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chromium' })
try {
  const page = await browser.newPage()
  await page.route('**/api/speech/providers', (route) =>
    route.fulfill({ json: { sarvam: false, transcription: [], translation: [], synthesis: [] } }),
  )
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        window.testRecognition = this
        queueMicrotask(() => this.onstart())
      }
      stop() {
        this.onend()
      }
      abort() {}
    }
  })
  await page.goto(process.env.QA_URL || 'http://localhost:3000')
  await page.getByRole('button', { name: 'Start listening' }).click()
  await page.evaluate(() =>
    window.testRecognition.onresult({
      results: [
        [{ transcript: 'Collect parcel then visit clinic at 3 pm with ID' }],
      ],
    }),
  )
  await page.getByRole('button', { name: 'Finish listening' }).click()
  await page.getByRole('button', { name: 'Review draft in Plan' }).click()
  const cards = page.locator('.task-editor')
  await cards.nth(1).waitFor()
  assert(
    await page.getByRole('button', { name: 'Review itinerary' }).isDisabled(),
  )
  await cards
    .first()
    .getByLabel('Destination', { exact: true })
    .fill('Post Office')
  await cards.nth(1).getByLabel('Destination', { exact: true }).fill('Clinic')
  await page.getByRole('button', { name: 'Review itinerary' }).click()
  assert.equal(
    await page.evaluate(
      () =>
        Object.keys(localStorage).filter((k) => k.includes('approved-plans'))
          .length,
    ),
    0,
  )
  await page.getByRole('button', { name: 'Approve & save itinerary' }).click()
  await page.reload()
  const popup = page.waitForEvent('popup')
  await page
    .context()
    .route('https://www.google.com/maps/**', (route) =>
      route.fulfill({ body: 'Maps handoff' }),
    )
  await page.getByRole('button', { name: 'Open directions' }).click()
  const maps = await popup
  assert.equal(
    new URL(maps.url()).searchParams.get('destination'),
    'Post Office',
  )
  assert(
    !(await page.getByLabel('Complete task 1', { exact: true }).isChecked()),
  )
  await page.getByLabel('Complete task 1', { exact: true }).check()
  await page.reload()
  assert(await page.getByLabel('Complete task 1', { exact: true }).isChecked())
  assert((await page.locator('.next-task').innerText()).includes('clinic'))
  await page.getByLabel('Your transcript').fill('complete')
  await page.getByRole('button', {name:'Review request'}).click()
  await page.getByText(/Which task did you complete/).waitFor()
  assert(!(await page.getByLabel('Complete task 2', {exact:true}).isChecked()))
  await page.getByLabel('Your transcript').fill('complete clinic')
  await page.getByRole('button', {name:'Review request'}).click()
  const confirm = page.getByRole('button', { name: 'Confirm completion' })
  await confirm.waitFor()
  assert(!(await page.getByLabel('Complete task 2', {exact:true}).isChecked()))
  await confirm.click()
  await page.getByText('All tasks complete', {exact:true}).waitFor()
  await page.getByRole('button', {name:'Remove task 2'}).click()
  await page.getByRole('button', {name:'Remove task 1'}).click()
  await page.getByRole('button', {name:'Confirm empty itinerary'}).click()
  await page.reload()
  assert.equal(await cards.count(),0)
  console.log(
    'Simulated speech to real API, clarification, scheduling, approval, Maps handoff and completion passed.',
  )
} finally {
  await browser.close()
}
