import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = process.env.QA_URL || 'http://localhost:3000'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const real = await browser.newPage()
  await real.goto(url)
  console.log(
    'Standalone Chrome recognition support:',
    await real.evaluate(() => ({
      secure: isSecureContext,
      supported: Boolean(
        window.SpeechRecognition || window.webkitSpeechRecognition,
      ),
    })),
  )
  await real.getByRole('button', { name: 'Start listening' }).click()
  const result = await real
    .getByRole('alert')
    .textContent({ timeout: 22000 })
    .catch(() => 'No terminal error observed')
  console.log(
    'Standalone Chrome native recognition (headless, no physical input):',
    result,
  )
  await real.close()

  const page = await browser.newPage()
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
  await page.goto(url)
  const provider = page.getByLabel('Voice provider')
  assert.equal(await provider.inputValue(), 'browser')
  assert(await provider.locator('option[value=sarvam]').isDisabled())
  await page.getByRole('button', { name: 'Start listening' }).click()
  await page.evaluate(() => window.qaRecognition.onerror({ error: 'network' }))
  await page.getByRole('alert').filter({ hasText: 'lost contact' }).waitFor()
  await page.getByRole('button', { name: 'Retry voice input' }).click()
  await page.evaluate(() =>
    window.qaRecognition.onerror({ error: 'not-allowed' }),
  )
  await page
    .getByRole('alert')
    .filter({ hasText: 'Microphone access was blocked' })
    .waitFor()
  await page.evaluate(() => {
    window.SpeechRecognition = undefined
    window.webkitSpeechRecognition = undefined
  })
  await page.getByRole('button', { name: 'Retry voice input' }).click()
  await page
    .getByRole('alert')
    .filter({ hasText: 'no speech recognition' })
    .waitFor()
  await page.getByLabel('Your transcript').fill('Collect my parcel')
  await page.getByRole('button', { name: 'Review request' }).click()
  await page.getByRole('button', { name: 'Review draft in Plan' }).click()
  await page.locator('.task-editor').first().waitFor()
  assert.equal(new URL(page.url()).pathname, '/plan')
  console.log(
    'Provider gating, failure-specific feedback, and typed planning passed.',
  )

  const configured = await browser.newPage()
  await configured.route('**/api/speech/providers', (route) =>
    route.fulfill({ json: { sarvam: true, transcription: ['en-IN', 'hi-IN'], translation: ['en-IN', 'hi-IN'], synthesis: ['en-IN', 'hi-IN'] } }),
  )
  await configured.goto(url)
  await configured.getByLabel('Voice provider').selectOption('sarvam')
  await configured
    .getByText('Audio is sent to Sarvam when you finish.')
    .waitFor()
  console.log('Configured provider selection and consent notice passed.')

  await configured.route('**/api/speech/translate', (route) =>
    route.fulfill({ json: { text: 'नमस्ते' } }),
  )
  await configured.goto(new URL('/talk', url).href)
  await configured.getByLabel('Use browser dictation').waitFor()
  await configured.getByLabel('Original transcript').fill('Hello')
  await configured
    .getByRole('button', { name: 'Translate', exact: true })
    .click()
  await configured.getByRole('textbox', { name: 'Translation', exact: true }).fill('नमस्कार')
  await configured
    .getByRole('button', { name: 'Other person is speaking', exact: true })
    .click()
  await configured.getByLabel('Original transcript').fill('धन्यवाद')
  await configured
    .getByRole('button', { name: 'I’m speaking', exact: true })
    .click()
  assert.equal(
    await configured.getByLabel('Original transcript').inputValue(),
    'Hello',
  )
  assert.equal(
    await configured.getByRole('textbox', { name: 'Translation', exact: true }).inputValue(),
    'नमस्कार',
  )
  console.log('Mocked translation and separate speaker drafts passed.')
} finally {
  await browser.close()
}
