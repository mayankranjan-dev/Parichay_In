import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import {chromium} from 'playwright'

const browser=await chromium.launch({channel:'chromium'})
try {
  const context=await browser.newContext({reducedMotion:'reduce',baseURL:process.env.QA_URL || 'http://localhost:3000'})
  const page=await context.newPage()
  const exceptions=[]
  page.on('pageerror',error=>exceptions.push(error.message))
  await page.goto(process.env.QA_URL || 'http://localhost:3000')
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(()=>document.activeElement?.textContent?.trim()), 'Skip to content')
  await page.keyboard.press('Enter')
  assert.equal(await page.evaluate(()=>document.activeElement?.id), 'main')
  await page.getByRole('button',{name:'Plan',exact:true}).click()
  assert.equal(new URL(page.url()).pathname, '/plan')
  await page.goBack()
  await page.getByRole('heading',{name:/Namaste/}).waitFor()
  await page.goForward()
  await page.reload()
  await page.getByRole('button',{name:'Document',exact:true}).click()
  await page.locator('input[type=file]').setInputFiles({
    name:'errands.txt',mimeType:'text/plain',buffer:Buffer.from('Collect medicine from City Clinic then call college')
  })
  await page.locator('.task-editor').nth(1).waitFor()
  await mkdir('.npm-cache/qa',{recursive:true})
  const home = await context.newPage()
  await home.goto('/')
  for(const width of [1440,1280,1024,768,430,390,360]){
    await page.setViewportSize({width,height:width<768?844:900})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width)
    const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
    assert.deepEqual(violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),[], 'Accessibility at '+width)
    await page.screenshot({path:'.npm-cache/qa/round2-'+width+'.png',fullPage:true})
    await home.setViewportSize({width,height:width<768?844:900})
    assert(await home.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Home overflow at '+width)
    const homeReport=await new AxeBuilder({page:home}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
    assert.deepEqual(homeReport.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),[], 'Home accessibility at '+width)
    await home.screenshot({path:'.npm-cache/qa/consumer-home-'+width+'.png',fullPage:true})
    console.log(width+'px populated dashboard: accessibility and page width passed')
  }
  await page.getByRole('button',{name:'Talk',exact:true}).click()
  const speech = await (await page.request.get('/api/speech/providers')).json()
  if(!speech.sarvam && !(await (await page.request.get('/api/capabilities')).json()).language_provider){
    await page.getByText(/Live translation is unavailable/).waitFor()
    await page.getByRole('button', { name: 'How much is the fare?' }).waitFor()
  }
  await page.getByRole('button',{name:'Discover',exact:true}).click()
  await page.getByLabel('Find nearby').fill('Pharmacy & supplies')
  const link=new URL(await page.getByRole('link',{name:'Search Google Maps'}).getAttribute('href'))
  assert.equal(link.searchParams.get('query'),'Pharmacy & supplies near New Delhi')
  assert.deepEqual(exceptions,[])
}finally{await browser.close()}
