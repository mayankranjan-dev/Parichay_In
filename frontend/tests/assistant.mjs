import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'
import { chromium } from 'playwright'

const base = process.env.QA_URL || 'http://localhost:3000'
const recording = process.env.QA_SPEECH_FILE
const browser = await chromium.launch({
  channel: 'chromium',
  args: recording
    ? [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--use-file-for-fake-audio-capture=' + recording,
      ]
    : [],
})
const request = 'ATMs near airport in Pune where I am right now.'

try {
  const context = await browser.newContext({
    permissions: ['geolocation', ...(recording ? ['microphone'] : [])],
    geolocation: { latitude: 18.52, longitude: 73.86 },
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  if (!recording) {
    await page.addInitScript(() => {
      window.SpeechRecognition = class {
        start() {
          window.qaRecognition = this
          queueMicrotask(() => this.onstart())
        }
        stop() {
          this.onend()
        }
        abort() {}
      }
    })
    await page.route('**/api/speech/providers', (route) =>
      route.fulfill({
        json: {
          sarvam: false,
          transcription: [],
          synthesis: [],
          translation: [],
        },
      }),
    )
  }
  await page.goto(base)
  assert(await page.evaluate(() => window.isSecureContext))
  const response = page.getByRole('region', { name: 'Assistant response' })
  const field = page.getByLabel('Your transcript')
  async function type(text) {
    await field.fill(text)
    await page.getByRole('button', { name: 'Review request' }).click()
    await response.waitFor()
  }
  async function mapsLink(label) {
    return new URL(
      await response.getByRole('link', { name: label }).getAttribute('href'),
    )
  }
  await page
    .getByLabel('Voice provider')
    .selectOption(recording ? 'sarvam' : 'browser')
  await page.getByRole('button', { name: 'Start listening' }).click()
  const finish = page.getByRole('button', { name: 'Finish listening' })
  await finish.waitFor()
  if (recording) {
    // Allow Chromium to feed the generated WAV through its synthetic device.
    await page.waitForTimeout(4600)
  } else {
    await page.evaluate(
      (text) =>
        window.qaRecognition.onresult({
          results: [[{ transcript: text }]],
        }),
      request,
    )
  }
  await finish.click()
  await response
    .getByText('ATM near Pune Airport', { exact: true })
    .waitFor({
      timeout: 24000,
    })
    .catch(async (error) => {
      // This suite uses only public synthetic requests.
      console.error('Synthetic transcript:', await field.inputValue())
      console.error('Assistant response:', await response.allTextContents())
      console.error(
        'Voice errors:',
        await page.getByRole('alert').allTextContents(),
      )
      throw error
    })
  assert.match(await field.inputValue(), /pune/i)
  const atm = await mapsLink('View ATMs on Google Maps')
  assert.equal(atm.origin + atm.pathname, 'https://www.google.com/maps/search/')
  assert.equal(atm.searchParams.get('api'), '1')
  assert.equal(atm.searchParams.get('query'), 'ATM near Pune Airport')
  await context.route('https://www.google.com/maps/**', (route) =>
    route.fulfill({ body: 'Maps handoff' }),
  )
  const popup = page.waitForEvent('popup')
  await response.getByRole('link', { name: 'View ATMs on Google Maps' }).click()
  const target = await popup
  await target.waitForURL(atm.href)
  await target.close()

  await response.getByRole('button', { name: 'Open Discover' }).click()
  assert.equal(
    await page.getByLabel('Find nearby').inputValue(),
    'ATM near Pune Airport',
  )
  assert.equal(
    new URL(
      await page
        .getByRole('link', { name: 'Search Google Maps' })
        .getAttribute('href'),
    ).searchParams.get('query'),
    'ATM near Pune Airport',
  )
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await type('What about pharmacies?')
  assert.equal(
    (await mapsLink(/View Pharmacy/)).searchParams.get('query'),
    'Pharmacy near Pune Airport',
  )
  await page.getByRole('button', { name: 'Clear conversation' }).click()
  await type('What about pharmacies?')
  assert.equal(
    (await mapsLink(/View Pharmacy/)).searchParams.get('query'),
    'Pharmacy near New Delhi',
  )

  await type('Pune airport ke paas kaun sa sabse nazdeeki ATM hai?')
  assert.equal(
    (await mapsLink(/View ATMs/)).searchParams.get('query'),
    'ATM near Pune airport',
  )
  await page.getByLabel('Speech input language').selectOption('hi-IN')
  await type('मुझे पास का अस्पताल ढूंढकर दो।')
  assert.equal(
    (await mapsLink(/View Hospital/)).searchParams.get('query'),
    'Hospital near me',
  )
  assert.match(await response.innerText(), /खोज|नज़दीक|अस्पताल|देखने/)
  await page.getByLabel('Speech input language').selectOption('en-IN')

  await type('Find a restaurant near my current location.')
  assert.equal(
    (await mapsLink(/View Restaurant/)).searchParams.get('query'),
    'Restaurant near me',
  )
  await type(
    'Walking directions to Pune railway station from my current location',
  )
  const directions = await mapsLink('Get Directions')
  assert.equal(directions.pathname, '/maps/dir/')
  assert.equal(
    directions.searchParams.get('destination'),
    'Pune railway station',
  )
  assert.equal(directions.searchParams.get('origin'), '18.52,73.86')
  assert.equal(directions.searchParams.get('travelmode'), 'walking')

  await page.evaluate(
    () =>
      (navigator.geolocation.getCurrentPosition = (_, fail) =>
        fail({ code: 1 })),
  )
  await type('Mere aas paas koi pharmacy hai?')
  assert.equal(
    (await mapsLink(/View Pharmacy/)).searchParams.get('query'),
    'Pharmacy near New Delhi',
  )
  assert.match(await response.innerText(), /Device location is unavailable/)
  await type('Take me home')
  assert.match(await response.innerText(), /Add your home address/)
  await response.getByRole('button', { name: 'Open Settings' }).click()
  await page.getByLabel('Home', { exact: true }).fill('Sample home address')
  await page.getByRole('button', { name: 'Save locations' }).click()
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await type('Take me home')
  assert.equal(
    (await mapsLink('Get Directions')).searchParams.get('destination'),
    'Sample home address',
  )
  await type('Go to somewhere')
  assert.match(await response.innerText(), /Where would you like to go/)
  await type('Pune railway station')
  assert.equal(
    (await mapsLink('Get Directions')).searchParams.get('destination'),
    'Pune railway station',
  )
  await type('What is my next task?')
  assert.match(await response.innerText(), /no pending tasks/)

  if (recording) {
    await type("Translate 'Where is the bus stop?' into Kannada.")
    assert.match(await response.innerText(), /[\u0c80-\u0cff]/)
    const audio = page.waitForResponse('**/api/speech/synthesize')
    await response.getByRole('button', { name: 'Read response aloud' }).click()
    assert.equal((await audio).status(), 200)
    await response.getByRole('button', { name: 'Stop playback' }).click()
  } else {
    await type("Translate 'Where is the bus stop?' into Kannada.")
    assert.match(await response.innerText(), /currently unavailable/)
  }
  await type('Find ATMs near Pune Airport.')
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    const a11y = await new AxeBuilder({ page })
      .include('.assistant-reply')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze()
    assert.deepEqual(
      a11y.violations.map(({ id }) => id),
      [],
    )
  }
  assert.deepEqual(errors, [])
  console.log(
    recording
      ? 'Generated microphone audio → live Sarvam transcription → automatic Pune Airport Maps action; live Kannada translation and synthesis passed.'
      : 'Controlled device speech → automatic Pune Airport Maps action; keyless guest flow passed.',
  )
  console.log(
    'Maps handoff, English/Hinglish/Hindi, conversation, geolocation, saved home, clarification and responsive assistant passed.',
  )
} finally {
  await browser.close()
}
