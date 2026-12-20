import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True);c=await b.new_context(viewport={'width':1280,'height':1800});page=await c.new_page()
  await c.route('**/*',lambda r:r.continue_() if r.request.url.startswith('http://localhost:8080') else r.abort())
  try:
   await page.goto('http://localhost:8080',wait_until='domcontentloaded');await expect(page.get_by_role('dialog')).to_be_visible();await page.keyboard.press('Escape')
   await expect(page.get_by_role('textbox',name='Reading text')).to_be_focused()
   text='\n\n'.join(f'Synthetic paragraph {i}. '+('The lantern and window are synthetic. '*20) for i in range(20))
   await page.get_by_role('textbox',name='Reading text').fill(text)
   await expect(page.locator('.reading-chunk')).to_have_count(20)
   await page.get_by_role('button',name='Save',exact=True).click()
   await page.locator('.reading-chunk').nth(10).scroll_into_view_if_needed()
   await page.wait_for_function("JSON.parse(localStorage.getItem('clearread-sessions'))[0].progress>0")
   before=await page.evaluate("JSON.parse(localStorage.getItem('clearread-sessions'))[0].progress")
   print('stored anchor percent',before)
   await page.get_by_role('button',name='Clear',exact=True).click();await expect(page.locator('.reading-chunk')).to_have_count(0)
   await page.get_by_role('button',name='Sessions (1)',exact=True).click()
   await page.get_by_role('button',name=re.compile('^Session ')).click();await expect(page.locator('.reading-chunk')).to_have_count(20)
   await page.wait_for_function("Array.from(document.querySelectorAll('[data-tour=reading-view] div')).some(e=>e.scrollTop>0)")
   await page.get_by_role('tab',name='Stats',exact=True).click();await page.get_by_role('button',name='Set Goal',exact=True).click()
   await expect(page.get_by_text('words encountered',exact=False)).to_be_visible()
   print('restored position',await page.evaluate("JSON.parse(localStorage.getItem('clearread-sessions'))[0].progress"))
   print('metrics',await page.get_by_text('words encountered',exact=False).inner_text())
   await page.screenshot(path='/tmp/browser/position/position.png'); print('PASS position and focus')
  except Exception:
   print(await page.locator('body').aria_snapshot());await page.screenshot(path='/tmp/browser/position/failure.png');raise
  await b.close()
asyncio.run(main())
