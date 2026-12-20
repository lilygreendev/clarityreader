import asyncio,re,os
from playwright.async_api import async_playwright,expect
os.makedirs('/tmp/browser/position',exist_ok=True)
expect.set_options(timeout=10000)
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True);c=await b.new_context(viewport={'width':1280,'height':1800});page=await c.new_page()
  await c.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://localhost:8080') else r.abort())
  try:
   await page.goto('http://localhost:8080',wait_until='domcontentloaded');await expect(page.get_by_role('dialog')).to_be_visible();await page.keyboard.press('Escape')
   field=page.get_by_label('Paste or type text',exact=True)
   await expect(field).to_be_focused()
   text='\n\n'.join(f'Synthetic paragraph {i}. '+('The lantern and window are synthetic. '*20) for i in range(20))
   await field.fill(text)
   await page.get_by_role('button',name='Start reading').click()
   await expect(page.locator('.reading-chunk')).to_have_count(20)
   await page.get_by_role('button',name='Save or open saved readings').click()
   await page.get_by_role('dialog',name='Saved readings').get_by_role('button',name='Save',exact=True).click()
   await page.keyboard.press('Escape')
   await page.locator('.reading-chunk').nth(10).evaluate("e=>e.scrollIntoView({block:'start'})")
   await page.wait_for_function("JSON.parse(localStorage.getItem('clearread-sessions'))[0].progress>0")
   before=await page.evaluate("JSON.parse(localStorage.getItem('clearread-sessions'))[0].progress")
   print('stored anchor percent',before)
   await page.get_by_role('button',name='New reading',exact=True).click()
   await page.get_by_role('button',name='Try a sample').click();await expect(page.locator('#reader-title')).to_have_text('Sample text')
   print('progress after opening another text',await page.evaluate("JSON.parse(localStorage.getItem('clearread-sessions'))[0].progress"))
   await page.get_by_role('button',name='New reading',exact=True).click()
   await page.get_by_role('button',name='Continue reading').click();await expect(page.locator('.reading-chunk')).to_have_count(20)
   await page.wait_for_function("document.querySelector('[data-tour=reading-view] > div').scrollTop>0")
   first=await page.evaluate("(()=>{const s=document.querySelector('[data-tour=reading-view] > div').getBoundingClientRect();return [...document.querySelectorAll('.reading-chunk')].findIndex(e=>e.getBoundingClientRect().bottom>s.top+1)})()")
   print('first visible paragraph after reopening',first)
   assert abs(first-10)<=1, first
   await page.locator('#tools-toggle').click();await page.get_by_role('tab',name='Stats',exact=True).click()
   await expect(page.get_by_role('tab',name='Stats',exact=True)).to_have_attribute('aria-selected','true')
   await page.reload(wait_until='domcontentloaded');await expect(page.locator('.reading-chunk')).to_have_count(20)
   await page.locator('.reading-chunk').nth(15).evaluate("e=>e.scrollIntoView({block:'start'})")
   await page.wait_for_function("JSON.parse(localStorage.getItem('clearread-sessions'))[0].progress>70")
   print('check ok: position still saves to the saved reading after a reload')
   print('restored position',await page.evaluate("JSON.parse(localStorage.getItem('clearread-sessions'))[0].progress"))
   await page.screenshot(path='/tmp/browser/position/position.png'); print('PASS position')
  except Exception:
   print((await page.locator('body').aria_snapshot())[:3000]);await page.screenshot(path='/tmp/browser/position/failure.png');raise
  await b.close()
asyncio.run(main())
