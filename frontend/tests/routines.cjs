const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch({ channel: 'chromium' })
  try {
    const p = await b.newPage()
    await p.goto(process.env.QA_URL || 'http://localhost:3000')
    await p.getByRole('button', { name: 'Settings', exact: true }).click()
    await p.getByLabel('Home', { exact: true }).fill('Home & lane')
    await p.getByLabel('College', { exact: true }).fill('Campus')
    await p.getByRole('button', { name: 'Save locations' }).click()
    await p.getByRole('button', { name: 'Saved', exact: true }).click()
    const u = new URL(
      await p.getByRole('link', { name: /Open journey/ }).getAttribute('href'),
    )
    if (
      u.searchParams.get('origin') !== 'Campus' ||
      u.searchParams.get('destination') !== 'Home & lane'
    )
      throw Error('Journey URL')
    await p.getByRole('button', { name: 'Save routine' }).click()
    await p.getByRole('link', { name: 'College to Home in Maps' }).waitFor()
    await p.reload()
    await p.getByRole('link', { name: 'College to Home in Maps' }).waitFor()
    await p.getByRole('button', { name: 'Settings', exact: true }).click()
    if (
      (await p.getByLabel('Home', { exact: true }).inputValue()) !==
      'Home & lane'
    )
      throw Error('Persistence')
    console.log('Saved locations and journey URL passed')
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
