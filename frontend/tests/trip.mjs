import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'

const base = process.env.QA_URL || 'http://localhost:3000'
const wav = process.env.QA_TRIP_WAV
const livePlaces = Boolean(process.env.QA_LIVE_PLACES)
const browser = await chromium.launch({
  channel: 'chromium',
  args: wav
    ? [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--use-file-for-fake-audio-capture=' + wav,
      ]
    : [],
})
const prompt =
  'I am at pune airport and i need to go to bank first then buy a meal at a cafe in walking distance'
const bankPoint = { lat: 18.565, lon: 73.916 }
const otherBankPoint = { lat: 18.569, lon: 73.918 }

try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    permissions: wav ? ['microphone'] : [],
  })
  const page = await context.newPage()
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        window.tripRecognition = this
        queueMicrotask(() => this.onstart())
      }
      stop() {
        this.onend()
      }
      abort() {}
    }
  })
  const requests = []
  if (!livePlaces) {
    await page.route('**/api/places/nearby', (route) => {
      const body = route.request().postDataJSON()
      requests.push(body)
      return route.fulfill({
        json:
          body.category === 'bank'
            ? {
                anchor: 'Pune Airport',
                distance: 'straight-line',
                places: [
                  {
                    name: 'Fixture Bank',
                    area: 'Pune',
                    point: bankPoint,
                    meters: 2200,
                  },
                  {
                    name: 'Alternate Bank',
                    area: 'Pune',
                    point: otherBankPoint,
                    meters: 2400,
                  },
                ],
              }
            : {
                anchor: body.anchor,
                distance: 'walking',
                places: [
                  {
                    name: 'Fixture Café',
                    area: 'Pune',
                    point: { lat: 18.568, lon: 73.916 },
                    meters: 420,
                  },
                ],
              },
      })
    })
  }
  await page.route('**/api/speech/providers', (route) =>
    route.fulfill({
      json: {
        sarvam: true,
        transcription: ['en-IN', 'hi-IN', 'mr-IN'],
        translation: ['en-IN', 'hi-IN', 'mr-IN'],
        synthesis: ['en-IN', 'hi-IN', 'mr-IN'],
      },
    }),
  )
  if (!process.env.QA_LIVE_TALK) {
    await page.route('**/api/speech/translate', (route) => {
      const body = route.request().postDataJSON()
      return route.fulfill({
        json: {
          text:
            body.source === 'mr-IN'
              ? 'Yes, I can take you.'
              : 'कृपया मला इथे घेऊन चला.',
        },
      })
    })
  }
  await page.goto(base)
  await page
    .getByLabel('Voice provider')
    .selectOption(wav ? 'sarvam' : 'browser')
  await page.getByRole('button', { name: 'Start listening' }).click()
  const finish = page.getByRole('button', { name: 'Finish listening' })
  await finish.waitFor()
  async function recognize(text) {
    await page.evaluate(
      (value) =>
        window.tripRecognition.onresult({ results: [[{ transcript: value }]] }),
      text,
    )
  }
  if (wav)
    await page.waitForTimeout(Number(process.env.QA_TRIP_CAPTURE_MS || 9000))
  else await recognize(prompt)
  await finish.click()
  try {
    await page
      .getByRole('button', { name: 'Choose places in Plan' })
      .click({ timeout: 25000 })
  } catch (error) {
    console.error(
      'Synthetic trip transcript and response:',
      await page.getByLabel('Your transcript').inputValue(),
      await page.locator('.assistant-reply').allTextContents(),
    )
    throw error
  }
  const itinerary = page.getByRole('complementary', {
    name: 'Today’s itinerary',
  })
  const banks = itinerary.getByRole('region', { name: 'Banks near this stop' })
  const cafes = itinerary.getByRole('region', { name: 'Cafés near this stop' })
  assert.equal(
    await itinerary.getByLabel('Task 1', { exact: true }).inputValue(),
    'Visit a bank',
  )
  assert.equal(
    await itinerary.getByLabel('Task 2', { exact: true }).inputValue(),
    'Buy a meal',
  )
  await cafes.getByText(/Choose a destination for/).waitFor()
  const firstBank = banks.locator('.place-choice').first()
  await firstBank.waitFor()
  await banks.getByText('Banks near Pune Airport', { exact: true }).waitFor()
  await firstBank.click()
  await cafes.getByText(/Sorted by walking-route distance/).waitFor()
  await cafes.locator('.place-choice').first().click()
  if (!livePlaces) {
    assert.deepEqual(
      requests.find((request) => request.category === 'cafe').origin,
      bankPoint,
    )
    await banks.getByRole('button', { name: /Alternate Bank/ }).click()
    await cafes.locator('.place-choice').first().waitFor()
    const review = itinerary.getByRole('button', { name: 'Review itinerary' })
    assert(await review.isDisabled())
    await cafes.locator('.place-choice').first().click()
    assert.deepEqual(
      requests.filter((request) => request.category === 'cafe').at(-1).origin,
      otherBankPoint,
    )
  }

  await mkdir('.npm-cache/qa', { recursive: true })
  await itinerary.screenshot({ path: '.npm-cache/qa/airport-itinerary.png' })
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  )
  const a11y = await new AxeBuilder({ page })
    .include('.place-options')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  assert.deepEqual(
    a11y.violations.map((violation) => violation.id),
    [],
  )
  const review = itinerary.getByRole('button', { name: 'Review itinerary' })
  await review.scrollIntoViewIfNeeded()
  const schedule = page.waitForResponse('**/api/itinerary')
  await review.click()
  assert.equal((await schedule).status(), 200)
  assert.equal(
    await page.evaluate(
      () =>
        Object.keys(localStorage).filter((key) =>
          key.includes('approved-plans'),
        ).length,
    ),
    0,
  )
  await itinerary
    .getByRole('button', { name: 'Approve & save itinerary' })
    .click()
  await itinerary.getByRole('button', { name: 'Talk to driver' }).click()
  await page.getByRole('heading', { name: 'Talk to your driver' }).waitFor()
  const original = page.getByLabel('Original transcript')
  assert.match(
    await original.inputValue(),
    /^Please take me to .+Bank|^Please take me to Bank/,
  )
  await page.getByRole('button', { name: 'Translate', exact: true }).click()
  const translation = page.getByRole('textbox', {
    name: 'Translation',
    exact: true,
  })
  assert.match(await translation.inputValue(), /[\u0900-\u097f]/)

  await page.getByRole('button', { name: 'Other person is speaking' }).click()
  await page.getByLabel('Use browser dictation').check()
  await page.getByRole('button', { name: 'Record their reply' }).click()
  const translateSpeech = page.getByRole('button', {
    name: 'Finish and translate',
  })
  await translateSpeech.waitFor()
  await recognize('हो, मी तुम्हाला घेऊन जाऊ शकतो.')
  const result = page.waitForResponse('**/api/speech/translate')
  await translateSpeech.click()
  assert.equal((await result).status(), 200)
  assert.match(await translation.inputValue(), /[A-Za-z]/)
  await page.screenshot({
    path: '.npm-cache/qa/airport-talk.png',
    fullPage: true,
  })

  await page.getByRole('button', { name: 'Plan', exact: true }).click()
  await itinerary.getByLabel('Complete task 1', { exact: true }).check()
  await context.route('https://www.google.com/maps/**', (route) =>
    route.fulfill({ body: 'Maps handoff' }),
  )
  const popup = page.waitForEvent('popup')
  await itinerary.getByRole('button', { name: 'Open directions' }).click()
  const map = await popup
  await map.waitForURL('https://www.google.com/maps/dir/**')
  const mapParams = new URL(map.url()).searchParams
  assert.equal(mapParams.get('travelmode'), 'walking')
  assert.match(mapParams.get('destination'), /^-?\d+\.\d+,-?\d+\.\d+$/)
  await map.close()

  await page.unroute('**/api/speech/providers')
  await page.route('**/api/speech/providers', (route) =>
    route.fulfill({
      json: {
        sarvam: false,
        transcription: [],
        translation: [],
        synthesis: [],
      },
    }),
  )
  await page.goto(new URL('/talk', base).href)
  await page.getByRole('button', { name: 'How much is the fare?' }).click()
  assert.equal(await translation.inputValue(), 'किराया कितना है?')
  console.log(
    'Airport voice plan, ordered place choices, approval, driver destination handoff, automatic reply translation, walking directions and offline ride phrases passed.',
  )
} finally {
  await browser.close()
}
