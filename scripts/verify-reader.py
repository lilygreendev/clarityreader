import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
OUT=Path("/tmp/browser/reader-regression"); OUT.mkdir(parents=True,exist_ok=True)
expect.set_options(timeout=15000)
TEXT='Alpha synthetic paragraph for reader tests.\n\nBravo synthetic paragraph with a memorable comment.'
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True)
  for width,height in [(320,844),(390,844),(768,1024),(1440,1800)]:
   c=await b.new_context(viewport={'width':width,'height':height},has_touch=width<768)
   external=[]
   async def route(r):
    if r.request.url.startswith('http://localhost:8080'): return await r.continue_()
    external.append(r.request.url)
    if 'translate.googleapis' in r.request.url: return await r.fulfill(content_type='application/json',body=json.dumps([[['Synthetic translation.']]]))
    return await r.abort()
   await c.route('**/*',route);page=await c.new_page()
   page.on('pageerror',lambda e: print('PAGEERROR',e))
   try:
    await page.goto('http://localhost:8080',wait_until='domcontentloaded')
    d=page.get_by_role('dialog');await expect(d).to_be_visible(); await page.keyboard.press('Escape');await expect(d).to_be_hidden()
    if width<768:
     await expect(page.get_by_role('button',name='Expand sidebar')).to_be_visible()
     await page.get_by_role('button',name='Expand sidebar').click()
    await page.get_by_role('tab',name='Input',exact=True).click()
    ta=page.get_by_role('textbox',name='Reading text');await ta.fill(TEXT)
    await expect(page.locator('.reading-chunk')).to_have_count(2)
    await page.get_by_role('tab',name='Settings',exact=True).click()
    await expect(page.get_by_role('heading',name='Quick Presets')).to_be_visible()
    await page.get_by_role('button',name=re.compile('Dyslexia Mode')).click()
    await page.get_by_role('tab',name='Input',exact=True).click();await expect(ta).to_have_value(TEXT)
    if width<768:
     await page.get_by_role('button',name='Collapse sidebar').click()
     await page.wait_for_function("document.querySelector('aside').getBoundingClientRect().right <= 1")
    await expect(page.get_by_role('heading',name='Reading View',exact=True)).to_have_count(1)
    await page.screenshot(path=str(OUT/f'{width}.png'))
    print('width',width,'doc',await page.evaluate('document.documentElement.scrollWidth'),'header overflow',await page.evaluate("document.querySelector('header').scrollWidth-document.querySelector('header').clientWidth"))
    if width==1440:
     chunk=page.locator('.reading-chunk').nth(1);await chunk.hover()
     await chunk.get_by_role('button',name='Add note',exact=True).click()
     await page.get_by_placeholder('Add your note...').fill('Synthetic saved comment')
     await page.get_by_role('button',name='Save Note',exact=True).click()
     await expect(page.get_by_text('Synthetic saved comment',exact=True)).to_be_visible()
     await page.get_by_role('button',name='Save',exact=True).click()
     await expect(page.get_by_text('Session saved with annotations and highlights')).to_be_visible()
     await page.get_by_role('button',name='Clear',exact=True).click()
     await page.get_by_role('button',name='Sessions (1)',exact=True).click()
     await page.get_by_role('button',name=re.compile('^Session ')).click()
     await expect(page.get_by_text('Synthetic saved comment',exact=True)).to_be_visible()
     await page.reload(wait_until='domcontentloaded');await expect(ta).to_have_value(TEXT)
     chunk=page.locator('.reading-chunk').first;await chunk.hover()
     await chunk.get_by_role('button',name='Translate',exact=True).click()
     await expect(page.get_by_text('Synthetic translation.',exact=True)).to_be_visible()
     await chunk.get_by_role('button',name='Show original translation').click()
     await expect(page.get_by_text('Alpha synthetic paragraph for reader tests.',exact=True)).to_be_visible()
     await page.get_by_role('button',name='Listen',exact=True).click()
     await page.get_by_role('button',name='Share',exact=True).click()
     # Share control opens configuration, then Create share link gates account.
     create=page.get_by_role('button',name='Generate Share Link',exact=True)
     if await create.count()==1: await create.click()
     await expect(page.get_by_role('dialog')).to_be_visible()
     print('guest speech external requests',len([x for x in external if 'minimax-tts' in x]))
     assert not any('minimax-tts' in x for x in external)
    print('PASS',width)
   except Exception:
    print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(OUT/'failure.png'));raise
   await c.close()
  await b.close()
asyncio.run(main())
