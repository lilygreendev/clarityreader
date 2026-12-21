"""Find a book: reviewed list versus other sources. Synthetic queries only; outside sites are blocked and recorded."""
import asyncio,re,time,subprocess
from pathlib import Path
from playwright.async_api import async_playwright,expect
OUT=Path("/tmp/browser/findbook"); OUT.mkdir(parents=True,exist_ok=True)
expect.set_options(timeout=15000)
BASE='http://localhost:8080'
NOT_CONFIRMED='We couldn’t confirm a copy. Try another title, author or ISBN.'
REMOVED=Path('src/lib/discovery/removedRecords.ts')
async def session(b,width,height,on):
 c=await b.new_context(viewport={'width':width,'height':height},has_touch=width<768)
 if on: await c.add_init_script("try{localStorage.setItem('clarity-preview-gutenberg','on')}catch(e){}")
 log={'external':[],'index':[],'bytes':0,'fail':None}
 async def route(r):
  u=r.request.url
  if not u.startswith(BASE):
   if 'fonts.g' not in u: log['external'].append(u)
   return await r.abort()
  if '/book-index/' in u:
   log['index'].append(u)
   if log['fail']: return await r.fulfill(status=log['fail'],body='slow down')
  await r.continue_()
 await c.route('**/*',route)
 page=await c.new_page()
 page.on('pageerror',lambda e: print('PAGEERROR',e))
 async def sized(resp):
  if '/book-index/' in resp.url and resp.ok:
   try: log['bytes']+=len(await resp.body())
   except Exception: pass
 page.on('response',lambda r: asyncio.ensure_future(sized(r)))
 await page.goto(BASE,wait_until='domcontentloaded')
 d=page.get_by_role('dialog');await expect(d).to_be_visible(); await page.keyboard.press('Escape');await expect(d).to_be_hidden()
 if width<768: await page.get_by_role('button',name='Expand sidebar').click()
 await page.get_by_role('button',name='Find a book',exact=True).click()
 dlg=page.get_by_role('dialog',name='Find a book');await expect(dlg).to_be_visible()
 return c,page,dlg,log
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True)
   # 1. The new source is on by default: the button is offered, and a search fetches only index files.
  c,page,dlg,log=await session(b,390,844,False)
  try:
   search=dlg.get_by_role('searchbox',name='Title, author or ISBN')
   await expect(dlg.get_by_role('heading',name='Ready in Clarity',exact=True)).to_be_visible()
   await expect(dlg.get_by_role('heading',name='Other sources',exact=True)).to_be_visible()
   go=dlg.get_by_role('button',name='Search other sources',exact=True)
   await expect(go).to_be_visible()
   await expect(dlg.get_by_text(re.compile(r'78,572 titles, list dated \d{4}-\d{2}-\d{2}'))).to_be_visible()
   seen=[]; page.on('request',lambda r: seen.append(r.url))
   await search.press_sequentially('Moby Dick',delay=20)
   assert seen==[], seen
   await page.keyboard.press('Enter')
   await expect(dlg.get_by_role('list',name='Project Gutenberg titles').get_by_role('listitem').first).to_be_visible()
   assert log['index'] and all('/book-index/gutenberg/' in u for u in log['index']), log['index']
   assert not log['external'], log['external']
   print('PASS source on by default')
  except Exception:
   print(await page.locator('body').aria_snapshot());raise
  await c.close()
  for width,height in [(390,844),(1280,1800)]:
   c,page,dlg,log=await session(b,width,height,True)
   try:
    search=dlg.get_by_role('searchbox',name='Title, author or ISBN')
    go=dlg.get_by_role('button',name='Search other sources',exact=True)
    cards=dlg.get_by_role('list',name='Project Gutenberg titles').get_by_role('listitem')
    await expect(dlg.get_by_text(re.compile(r'78,572 titles, list dated \d{4}-\d{2}-\d{2}'))).to_be_visible()
    assert all(u.endswith('/meta.json') for u in log['index']), log['index']
    # nothing is transmitted while typing
    seen=[]; page.on('request',lambda r: seen.append(r.url))
    await search.press_sequentially('pride and prejudice',delay=20)
    await expect(dlg.get_by_role('status')).to_have_text('1 title')
    assert seen==[], seen
    await expect(dlg.get_by_role('link',name=re.compile('^View at Standard Ebooks'))).to_have_count(1)
    # known classic and duplicate titles
    log['bytes']=0; t=time.perf_counter(); await page.keyboard.press('Enter')
    first=dlg.locator('[data-provider-id="gutenberg-1342"]'); await expect(first).to_be_visible(); took=time.perf_counter()-t
    await expect(first.get_by_role('link',name=re.compile('^View at Project Gutenberg'))).to_have_attribute('href','https://www.gutenberg.org/ebooks/1342')
    await expect(first).to_contain_text('Jane Austen · English'); await expect(first).to_contain_text('Project Gutenberg eBook #1342')
    same=cards.filter(has=page.get_by_role('heading',name='Pride and Prejudice',exact=True))
    n=await same.count(); assert n>=2, n
    ids=await cards.evaluate_all('e=>e.map(x=>x.dataset.providerId)'); assert len(ids)==len(set(ids)), ids
    await expect(cards.get_by_role('button',name=re.compile('Read in Clarity'))).to_have_count(0)
    hrefs=await cards.get_by_role('link',name=re.compile('^View at')).evaluate_all('e=>e.map(x=>x.href)')
    assert all(re.fullmatch(r'https://www\.gutenberg\.org/ebooks/\d+',h) for h in hrefs), hrefs
    assert await cards.locator('img').count()==0
    assert not any(w in u.lower() for u in seen for w in ('pride','prejudice')), seen
    assert all('/book-index/gutenberg/' in u for u in seen), seen
    assert not log['external'], log['external']
    await asyncio.sleep(0); print(f'{width}: classic in {took*1000:.0f} ms, {len(seen)} index files, {log["bytes"]/1024:.0f} KB uncompressed; same-title editions {n}')
    await page.screenshot(path=str(OUT/f'classic-{width}.png'))
    assert await dlg.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    # two translations
    await search.fill('madame bovary flaubert'); await go.click()
    en=dlg.locator('[data-provider-id="gutenberg-2413"]'); fr=dlg.locator('[data-provider-id="gutenberg-14155"]')
    await expect(en).to_contain_text('English · Translated by Eleanor Marx Aveling'); await expect(fr).to_contain_text('Gustave Flaubert · French')
    await dlg.get_by_role('combobox',name='Language').click(); await page.get_by_role('option',name='French',exact=True).click()
    await go.click(); await expect(fr).to_be_visible(); await expect(en).to_have_count(0)
    await dlg.get_by_role('combobox',name='Language').click(); await page.get_by_role('option',name='All languages',exact=True).click()
    # a current book nobody here may host, and an unknown ISBN
    for q,href in [('Synthetic Recent Novel Zyxwv','https://openlibrary.org/search?q=Synthetic%20Recent%20Novel%20Zyxwv'),('9780000000002','https://openlibrary.org/search?q=9780000000002')]:
     await search.fill(q); await go.click()
     await expect(dlg.get_by_role('status')).to_have_text(NOT_CONFIRMED)
     await expect(dlg.get_by_text('this does not mean no copy exists')).to_be_visible()
     await expect(dlg.get_by_role('button',name=re.compile('Read in Clarity'))).to_have_count(0)
     await expect(dlg.get_by_role('link',name=re.compile('^Search Open Library'))).to_have_attribute('href',href)
     await expect(dlg.get_by_role('link',name=re.compile('^Check a library'))).to_have_attribute('href',re.compile(r'^https://search\.worldcat\.org/'))
     await expect(dlg.get_by_role('link',name=re.compile('^Accessible editions'))).to_have_attribute('href','https://www.bookshare.org/parents-and-students')
     web=dlg.get_by_role('link',name=re.compile(r'^Search the web \(external, unverified\)'))
     assert 'pdf' not in (await web.get_attribute('href')).lower()
    # a passage is never sent anywhere
    await search.fill('my-private-notes.pdf')
    await expect(dlg.get_by_role('link',name=re.compile('^Search Open Library'))).to_have_attribute('href','https://openlibrary.org/')
    await expect(dlg.get_by_role('link',name=re.compile('^Search the web'))).to_have_count(0)
    # throttled or failing index, then recovery
    log['fail']=429; await search.fill('quixote'); await go.click()
    alert=dlg.get_by_role('alert'); await expect(alert).to_contain_text('could not be loaded')
    log['fail']=None; await alert.get_by_role('button',name='Try again').click()
    await expect(cards.first).to_be_visible()
    # offline: other sources say so, the list in the app still works
    await c.set_offline(True); await search.fill('zanzibar'); await go.click()
    await expect(dlg.get_by_role('alert')).to_contain_text('cannot be searched while you are offline')
    await search.fill('empty chair'); await expect(dlg.get_by_role('button',name=re.compile('^Read in Clarity'))).to_have_count(1)
    await c.set_offline(False)
    assert not log['external'], log['external']
    # an other-source number never opens in the reader
    await page.goto(BASE+'/read/gutenberg-1342?from=p1&to=p2',wait_until='domcontentloaded')
    await expect(page.get_by_text('This link points to a book that is not in Clarity’s list.')).to_be_visible()
    await expect(page.locator('.reading-chunk')).to_have_count(0)
    print('PASS',width)
   except Exception:
    print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(OUT/'failure.png'));raise
   await c.close()
  # a manually removed record disappears at once, without a new import
  original=REMOVED.read_text()
  try:
   REMOVED.write_text(original.replace('REMOVED_GUTENBERG_RECORDS: RemovedRecord[] = [];',"REMOVED_GUTENBERG_RECORDS: RemovedRecord[] = [{ id: 1342, date: '2026-12-21', reason: 'check' }];"))
   c,page,dlg,log=await session(b,1280,1800,True)
   await dlg.get_by_role('searchbox',name='Title, author or ISBN').fill('pride and prejudice'); await page.keyboard.press('Enter')
   await expect(dlg.locator('[data-provider-id="gutenberg-42671"]')).to_be_visible()
   await expect(dlg.locator('[data-provider-id="gutenberg-1342"]')).to_have_count(0)
   print('PASS removed record'); await c.close()
  finally:
   REMOVED.write_text(original)
  await b.close()
asyncio.run(main())
