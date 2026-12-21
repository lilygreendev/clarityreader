import asyncio,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
OUT=Path("/tmp/browser/catalog"); OUT.mkdir(parents=True,exist_ok=True)
expect.set_options(timeout=15000)
DRAFT='Alpha synthetic draft paragraph for catalog tests.'
HOSTS=('worldcat','openlibrary','gutenberg','standardebooks','bookshare')
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True)
  for width,height in [(390,844),(1280,1800)]:
   c=await b.new_context(viewport={'width':width,'height':height},has_touch=width<768)
   external=[]
   async def route(r):
    if r.request.url.startswith('http://localhost:8080'): return await r.continue_()
    external.append(r.request.url); return await r.abort()
   await c.route('**/*',route);page=await c.new_page()
   page.on('pageerror',lambda e: print('PAGEERROR',e))
   async def open_tools():
    if width<768: await page.get_by_role('button',name='Expand sidebar').click()
   try:
    await page.goto('http://localhost:8080',wait_until='domcontentloaded')
    d=page.get_by_role('dialog');await expect(d).to_be_visible(); await page.keyboard.press('Escape');await expect(d).to_be_hidden()
    await open_tools()
    ta=page.get_by_role('textbox',name='Reading text');await ta.fill(DRAFT)
    await expect(page.locator('.reading-chunk')).to_have_count(1)
    find=page.get_by_role('button',name='Find a book',exact=True)
    # keyboard: open with Enter, type straight into the focused search box
    await find.focus();await page.keyboard.press('Enter')
    dlg=page.get_by_role('dialog',name='Find a book');await expect(dlg).to_be_visible()
    search=dlg.get_by_role('searchbox',name='Title, author or ISBN');await expect(search).to_be_focused()
    await expect(dlg.get_by_role('heading',name='Ready in Clarity',exact=True)).to_be_visible()
    await expect(dlg.get_by_role('button',name=re.compile('^Read in Clarity'))).to_have_count(1)
    # external title stays external
    await page.keyboard.type('pride')
    await expect(dlg.get_by_role('status')).to_have_text('1 title')
    await expect(dlg.get_by_role('button',name=re.compile('^Read in Clarity'))).to_have_count(0)
    link=dlg.get_by_role('link',name=re.compile('^View at Standard Ebooks'))
    await expect(link).to_have_attribute('href','https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice')
    await expect(link).to_have_attribute('target','_blank')
    await search.fill('magi')
    await expect(dlg.get_by_role('link',name=re.compile('^View at Project Gutenberg'))).to_have_attribute('href','https://www.gutenberg.org/ebooks/22440')
    assert not any(h in u for u in external for h in HOSTS), external
    # failed provider: the source site is unreachable, reading still works
    async with c.expect_page() as pop: await dlg.get_by_role('link',name=re.compile('^View at Project Gutenberg')).click()
    await (await pop.value).close()
    assert any('gutenberg.org/ebooks/22440' in u for u in external)
    assert page.url.rstrip('/')=='http://localhost:8080', page.url
    await expect(dlg).to_be_visible()
    # missing title has next steps
    await search.fill('Moby Dick')
    await expect(dlg.get_by_role('status')).to_have_text('We couldn’t confirm a copy. Try another title, author or ISBN.')
    await expect(dlg.get_by_role('link',name=re.compile('^Check a library'))).to_have_attribute('href','https://search.worldcat.org/search?q=Moby%20Dick')
    await expect(dlg.get_by_role('link',name=re.compile('^Accessible editions'))).to_have_attribute('href',re.compile('bookshare.org/parents-and-students$'))
    await expect(dlg.get_by_role('link',name=re.compile('^Search Open Library'))).to_have_attribute('href','https://openlibrary.org/search?q=Moby%20Dick')
    await expect(dlg.get_by_role('button',name='Open my own file',exact=True)).to_be_visible()
    await search.fill('my-private-notes.pdf')
    await expect(dlg.get_by_role('link',name=re.compile('^Check a library'))).to_have_attribute('href','https://search.worldcat.org/')
    await expect(dlg.get_by_role('link',name=re.compile('^Search Open Library'))).to_have_attribute('href','https://openlibrary.org/')
    # language filter
    await search.fill('')
    await expect(dlg.get_by_role('status')).to_have_text('3 titles')
    await dlg.get_by_role('combobox',name='Language').click()
    await page.get_by_role('option',name='English',exact=True).click()
    await expect(dlg.get_by_role('status')).to_have_text('3 titles')
    await page.screenshot(path=str(OUT/f'dialog-{width}.png'))
    # Back keeps the draft
    await dlg.get_by_role('button',name='Back to my text',exact=True).click()
    await expect(dlg).to_be_hidden(); await expect(ta).to_have_value(DRAFT)
    await expect(page.locator('.reading-chunk')).to_have_count(1)
    # demo opens inside Clarity
    await find.click()
    await dlg.get_by_role('button',name=re.compile('^Read in Clarity')).click()
    await expect(dlg).to_be_hidden()
    await expect(page.get_by_role('heading',name='The Empty Chair',exact=True)).to_be_visible()
    await expect(page.locator('.reading-chunk')).to_have_count(4)
    ids=await page.locator('[data-paragraph-id]').evaluate_all('e=>e.map(x=>x.dataset.paragraphId)')
    assert ids==[f'empty-chair-en-v1-p{i}' for i in range(1,5)], ids
    await expect(page.locator('[data-paragraph-id="empty-chair-en-v1-p3"] .reading-chunk p').first).to_have_text('Sam pointed at the little clock on her camera. “Does that thing have a timer?”')
    about=page.get_by_role('region',name='About this book')
    await expect(about).to_contain_text('Original demo fiction created with AI for this project.')
    await expect(about).to_contain_text('Edition empty-chair-en-v1, revision 1')
    await expect(page.get_by_role('button',name='Share',exact=True)).to_have_count(0)
    assert page.url.rstrip('/')=='http://localhost:8080'
    await page.screenshot(path=str(OUT/f'reader-{width}.png'))
    print('doc width',await page.evaluate('document.documentElement.scrollWidth'))
    # typing in the draft does not replace the book; Back restores the draft
    await about.get_by_role('button',name='Back to my text',exact=True).click()
    await expect(page.locator('.reading-chunk')).to_have_count(1)
    await expect(page.locator('.reading-chunk')).to_contain_text(DRAFT)
    await expect(page.get_by_role('heading',name='Reading View',exact=True)).to_have_count(1)
    await open_tools(); await expect(ta).to_have_value(DRAFT)
    # a reload while a book is open returns to the draft
    await find.click(); await dlg.get_by_role('button',name=re.compile('^Read in Clarity')).click()
    await expect(page.locator('.reading-chunk')).to_have_count(4)
    await page.reload(wait_until='domcontentloaded')
    await expect(page.locator('.reading-chunk')).to_have_count(1)
    assert await page.evaluate("sessionStorage.getItem('clearread-draft')")==DRAFT
    assert not any('Empty Chair' in (v or '') or 'chess club' in (v or '') for v in await page.evaluate("Object.values({...localStorage,...sessionStorage})"))
    print('PASS',width)
   except Exception:
    print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(OUT/'failure.png'));raise
   await c.close()
  await b.close()
asyncio.run(main())
