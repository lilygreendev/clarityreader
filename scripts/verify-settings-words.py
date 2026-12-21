"""Guest check of the Settings and Words panels. Synthetic text only; every outside request is stubbed or blocked."""
import asyncio, json, re, os
from playwright.async_api import async_playwright, expect
OUT='/tmp/browser/settings-words'; os.makedirs(OUT,exist_ok=True)
expect.set_options(timeout=10000)
URL='http://localhost:8080'
PARAS=[f"Paragraph {i} is synthetic filler written only for testing the reader, with enough plain words to wrap across more than one line on a wide desktop screen." for i in range(1,31)]
LONG="\n\n".join(PARAS)
ENTRY=lambda w:[{"word":w,"phonetic":"/ˈtɛst/","meanings":[{"partOfSpeech":"noun","definitions":[{"definition":f"A synthetic meaning of {w}.","example":f"One {w} here."},{"definition":"A second synthetic meaning."}]},{"partOfSpeech":"verb","definitions":[{"definition":"To act in a synthetic way."}]}]}]
COLORS_JS="""(sw)=>{
 const parse=c=>{const m=c.match(/[\\d.]+/g).map(Number);return {r:m[0],g:m[1],b:m[2],a:m[3]===undefined?1:m[3]}};
 const lum=c=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b)};
 const blend=(t,b)=>({r:t.r*t.a+b.r*(1-t.a),g:t.g*t.a+b.g*(1-t.a),b:t.b*t.a+b.b*(1-t.a),a:1});
 const bgOf=(el)=>{const ls=[];let n=el;while(n&&n.nodeType===1){const c=parse(getComputedStyle(n).backgroundColor);if(c.a>0)ls.push(c);if(c.a===1)break;n=n.parentElement}let bg={r:255,g:255,b:255,a:1};for(const c of ls.reverse())bg=blend(c,bg);return bg};
 const ratio=(a,b)=>{const x=lum(a),y=lum(b);return +((Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)).toFixed(2)};
 const track=bgOf(sw), panel=bgOf(sw.parentElement), thumb=bgOf(sw.firstElementChild);
 const border=blend(parse(getComputedStyle(sw).borderTopColor),panel);
 return {state:sw.getAttribute('aria-checked'),thumb_vs_track:ratio(thumb,track),outline_vs_panel:Math.max(ratio(border,panel),ratio(track,panel)),focus:getComputedStyle(sw).boxShadow!=='none'}
}"""
async def ctx(b,width,height,extra=''):
    c=await b.new_context(viewport={'width':width,'height':height},has_touch=width<768)
    await c.add_init_script("if(location.origin==='http://localhost:8080'&&!localStorage.getItem('t-init')){localStorage.setItem('t-init','1');localStorage.setItem('clearread-onboarding-shown','true');localStorage.setItem('clearread-initial-setup-shown','true');%s}"%extra)
    sent=[]
    async def route(r):
        u=r.request.url
        if u.startswith(URL): return await r.continue_()
        sent.append(u)
        m=re.search(r'dictionaryapi\.dev/api/v2/entries/en/(.+)$',u)
        if m:
            w=m.group(1)
            if w=='zzzxq': return await r.fulfill(status=404,headers={'access-control-allow-origin':'*'},content_type='application/json',body='{"title":"No Definitions Found"}')
            if w=='neterr': return await r.abort()
            return await r.fulfill(status=200,headers={'access-control-allow-origin':'*'},content_type='application/json',body=json.dumps(ENTRY(w)))
        return await r.abort()
    await c.route('**/*',route)
    page=await c.new_page(); errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    return c,page,errors,sent
stored=lambda page,key: page.evaluate("k=>JSON.parse(localStorage.getItem(k)||'null')",key)
async def open_tools(page,tab):
    await page.get_by_role('button',name=re.compile('^Open tools')).click()
    await page.get_by_role('tab',name=tab,exact=True).click()
    await expect(page.get_by_role('tab',name=tab,exact=True)).to_have_attribute('aria-selected','true')

async def settings(b,width):
    c,page,errors,sent=await ctx(b,width,1800)
    tag=f'settings-{width}'
    try:
        await page.goto(URL,wait_until='domcontentloaded')
        await expect(page.get_by_role('heading',name='What would you like to read?',exact=True)).to_be_visible()
        await open_tools(page,'Settings')
        preset=lambda name: page.get_by_role('button',name=re.compile('^'+name))
        state=page.get_by_test_id('preset-state')
        # unmodified first-time defaults
        await expect(preset('Standard')).to_have_attribute('aria-pressed','true')
        await expect(state).to_have_text('Selected')
        await expect(page.get_by_test_id('preset-changes')).to_have_count(0)
        assert (await stored(page,'clearread-settings'))['fontSize']==18
        print(tag,'check ok: first-time defaults (18 px) are kept and shown as an unmodified Standard preset')
        for familiar in ['Default','Dyslexia Mode','ADHD Mode','Low Vision Mode']:
            await expect(page.get_by_text(f'Also called {familiar}',exact=True)).to_be_visible()
        # two-sentence preview on the empty reader
        prev=page.get_by_test_id('settings-preview')
        await expect(prev.locator('.reading-chunk')).to_have_count(2)
        await expect(page.get_by_test_id('settings-inplace-note')).to_have_count(0)
        await expect(page.get_by_role('button',name='Undo last change')).to_be_disabled()
        print(tag,'check ok: familiar names shown, two-sentence preview on the empty reader, undo off before any change')
        # each preset
        want={'Wider spacing':('dyslexia','OpenDyslexic','20px'),'Focus':('adhd','Lexend','22px'),'Large print':('low-vision','Atkinson Hyperlegible','26px'),'Standard':('default','Verdana','20px')}
        for name,(pid,font,size) in want.items():
            await preset(name).click()
            await expect(preset(name)).to_have_attribute('aria-pressed','true')
            await expect(state).to_have_text('Selected')
            await expect(page.locator('button[aria-pressed="true"][data-preset]')).to_have_count(1)
            await expect(prev.locator('.reading-chunk').first).to_have_css('font-size',size)
            fam=await prev.locator('.reading-chunk').first.evaluate("e=>getComputedStyle(e).fontFamily")
            assert font in fam,(name,fam)
            s=await stored(page,'clearread-settings'); assert s['readingMode']==pid and s['fontFamily']==font,s
            if pid=='low-vision':
                await expect(page.locator('html')).to_have_class(re.compile('theme-high-contrast'))
            if pid=='adhd':
                await expect(prev.locator('.bionic-bold').first).to_be_visible()
                await expect(prev.locator('.reading-chunk').nth(1)).to_have_class(re.compile('opacity-30'))
            await prev.screenshot(path=f'{OUT}/{tag}-preview-{pid}.png')
            print(tag,f'check ok: preset {name} applies {font} {size}, is marked Selected and saved')
        # Standard after Large print keeps the independently set colour mode, and is still unmodified
        await expect(page.locator('html')).to_have_class(re.compile('theme-high-contrast'))
        await expect(page.get_by_role('button',name='High contrast',exact=True)).to_have_attribute('aria-pressed','true')
        await expect(page.get_by_role('button',name='High',exact=True)).to_have_count(0)
        await page.get_by_role('button',name='Light',exact=True).click()
        await expect(state).to_have_text('Selected')
        # customized preset
        await preset('Focus').click()
        bold=page.get_by_role('switch',name='Bold word beginnings')
        await expect(bold).to_have_attribute('aria-checked','true')
        await bold.click()
        await expect(bold).to_have_attribute('aria-checked','false')
        await expect(state).to_have_text('Customized')
        await expect(page.get_by_test_id('preset-changes')).to_contain_text('bold word beginnings')
        # an aid that is not part of the preset does not mark it
        mark=page.get_by_role('switch',name='Mark difficult passages')
        await expect(mark).to_have_attribute('aria-checked','false')
        await mark.click()
        await expect(prev.get_by_text('Difficult passage')).to_be_visible()
        await expect(page.get_by_test_id('preset-changes')).not_to_contain_text('difficult')
        await expect(page.get_by_text('Complex Indicators')).to_have_count(0)
        signal=page.get_by_role('switch',name='Highlight signal words')
        await signal.click()
        await expect(prev.locator('.keyword-highlight')).to_have_text('First')
        await page.get_by_role('button',name='Blue',exact=True).click()
        dim=page.get_by_role('switch',name='Dim other paragraphs')
        await expect(dim).to_have_attribute('aria-checked','true')
        print(tag,'check ok: turning one preset value off marks Focus as Customized; other aids stay independent')
        # persistence
        await page.reload(wait_until='domcontentloaded')
        await open_tools(page,'Settings')
        await expect(state).to_have_text('Customized')
        await expect(preset('Focus')).to_have_attribute('aria-pressed','true')
        await expect(page.get_by_role('switch',name='Mark difficult passages')).to_have_attribute('aria-checked','true')
        await expect(page.get_by_role('button',name='Blue',exact=True)).to_have_attribute('aria-pressed','true')
        s=await stored(page,'clearread-settings'); assert s['bionicReading'] is False and s['highlightColor']=='blue' and s['focusMode'] is True,s
        print(tag,'check ok: custom settings survive a reload')
        # undo
        size=page.get_by_role('slider',name='Text size')
        await page.get_by_role('button',name='Typography',exact=True).click()
        await size.focus()
        for _ in range(3): await page.keyboard.press('ArrowRight')
        await expect(size).to_have_attribute('aria-valuenow','25')
        undo=page.get_by_role('button',name='Undo last change')
        await undo.click()
        await expect(size).to_have_attribute('aria-valuenow','22')
        print(tag,'check ok: three quick steps of one slider undo as one change')
        await preset('Large print').click()
        await expect(page.locator('html')).to_have_class(re.compile('theme-high-contrast'))
        await undo.click()
        await expect(preset('Focus')).to_have_attribute('aria-pressed','true')
        await expect(state).to_have_text('Customized')
        await expect(page.locator('html')).not_to_have_class(re.compile('theme-high-contrast'))
        await page.get_by_role('button',name='Reset to defaults').click()
        await expect(preset('Standard')).to_have_attribute('aria-pressed','true')
        await expect(page.get_by_role('switch',name='Mark difficult passages')).to_have_attribute('aria-checked','false')
        await undo.click()
        await expect(preset('Focus')).to_have_attribute('aria-pressed','true')
        await expect(page.get_by_role('switch',name='Mark difficult passages')).to_have_attribute('aria-checked','true')
        await expect(undo).to_be_disabled()
        print(tag,'check ok: undo restores the previous preset, and a reset can be undone')
        # switches: visible in both states and themes, keyboard focus and operation
        for theme in ['Light','Dark','High contrast']:
            await page.get_by_role('button',name=theme,exact=True).click()
            for sw in [page.get_by_role('switch',name='Bold word beginnings'),page.get_by_role('switch',name='Dim other paragraphs')]:
                await sw.focus()
                await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab')
                # colours fade for 150 ms after a colour-mode change, so wait for the settled values
                h=await sw.element_handle()
                try:
                    await page.wait_for_function("(sw)=>{const m=("+COLORS_JS+")(sw);return m.thumb_vs_track>=3&&m.outline_vs_panel>=3&&m.focus}",arg=h,timeout=3000)
                finally:
                    print(tag,'switch',theme,await sw.evaluate(COLORS_JS))
        sw=page.get_by_role('switch',name='Bold word beginnings')
        await sw.focus(); await page.keyboard.press('Space')
        await expect(sw).to_have_attribute('aria-checked','true')
        await page.get_by_text('Bold word beginnings',exact=True).click()
        await expect(sw).to_have_attribute('aria-checked','false')
        print(tag,'check ok: switches show thumb, track and focus at 3:1 or more in both states and all three colour modes; Space and the label operate them')
        await page.get_by_role('tabpanel').screenshot(path=f'{OUT}/{tag}-panel.png')
        assert not await page.evaluate("document.documentElement.scrollWidth>innerWidth+1"),'sideways scroll'
        # in place with a document open
        if width>=768:
            await page.get_by_role('button',name='Close tools',exact=True).first.click()
        else:
            await page.keyboard.press('Escape') if False else await page.get_by_role('button',name='Close tools',exact=True).first.click()
        await page.get_by_label('Paste or type text',exact=True).fill(LONG)
        await page.get_by_role('button',name='Start reading').click()
        await expect(page.locator('.reading-chunk').filter(visible=True).first).to_be_visible()
        if width>=768:
            await open_tools(page,'Settings')
            await expect(page.get_by_test_id('settings-preview')).to_have_count(0)
            await expect(page.get_by_test_id('settings-inplace-note')).to_be_visible()
            await page.evaluate("""()=>{const p=document.querySelectorAll('[data-paragraph-id]')[14];let s=p.parentElement;while(s&&!(s.scrollHeight>s.clientHeight+5&&/auto|scroll/.test(getComputedStyle(s).overflowY)))s=s.parentElement;window.__s=s;s.scrollTop+=p.getBoundingClientRect().top-s.getBoundingClientRect().top-40}""")
            first="""()=>{const s=window.__s,r=s.getBoundingClientRect();const ps=[...document.querySelectorAll('[data-paragraph-id]')];const i=ps.findIndex(p=>{const b=p.getBoundingClientRect();return b.top<r.bottom&&b.bottom>r.top+48});return {i,delta:Math.round(ps[i].getBoundingClientRect().top-r.top)}}"""
            await page.wait_for_function("()=>window.__s.scrollTop>100")
            before=await page.evaluate(first)
            for name in ['Wider spacing','Large print','Standard','Focus']:
                await preset(name).click()
                await expect(preset(name)).to_have_attribute('aria-pressed','true')
                try:
                    await page.wait_for_function("(b)=>{const s=window.__s,p=document.querySelectorAll('[data-paragraph-id]')[b.i];return Math.abs(p.getBoundingClientRect().top-s.getBoundingClientRect().top-b.delta)<=2}",arg=before,timeout=4000)
                except Exception:
                    print(tag,'in place FAILED after',name,'before',before,'now',await page.evaluate(first),await page.evaluate("({top:window.__s.scrollTop,h:window.__s.scrollHeight,c:window.__s.clientHeight})")); raise
                after=await page.evaluate(first)
                print(tag,f'in place after {name}: paragraph {before["i"]+1} offset {before["delta"]} -> first visible {after["i"]+1} offset {after["delta"]}')
            print(tag,'check ok: with a document open there is no sample, and each preset keeps the paragraph being read in place')
            # shortcut keys still work
            await page.locator('#reader-title').click()
            await page.keyboard.press('Control+b')
            await expect(page.get_by_role('tab')).to_have_count(0)
            await expect(page.get_by_role('button',name=re.compile('^Open tools'))).to_be_focused()
            await page.locator('#reader-title').click()  # shortcuts are ignored while a button has focus (unchanged behaviour)
            await page.keyboard.press('Control+b')
            await expect(page.get_by_role('tab',name='Settings',exact=True)).to_be_visible()
            await page.keyboard.press('?')
            await expect(page.get_by_role('dialog')).to_be_visible()
            await page.keyboard.press('Escape')
            print(tag,'check ok: Ctrl+B and ? shortcuts still work; closing the tools returns focus to the Tools button')
        print(tag,'PASS pageerrors',errors,'outside requests',sent)
        assert not errors,errors
    except Exception:
        print(tag,'FAILED'); print(await page.locator('body').aria_snapshot()); await page.screenshot(path=f'{OUT}/{tag}-failure.png'); raise
    await c.close()

async def words(b,width):
    legacy=json.dumps([{"id":"old1","word":"brisk","definition":"**Word**: brisk\n**Means**: quick and lively\n**Example**: A brisk walk.","createdAt":1}])
    c,page,errors,sent=await ctx(b,width,1800,"localStorage.setItem('clearread-dictionary',%s)"%json.dumps(legacy))
    tag=f'words-{width}'
    try:
        await page.goto(URL,wait_until='domcontentloaded')
        await expect(page.get_by_role('heading',name='What would you like to read?',exact=True)).to_be_visible()
        await open_tools(page,'Words')
        panel=page.get_by_role('tabpanel')
        result=page.get_by_test_id('lookup-result')
        field=page.get_by_label('Look up a word',exact=True)
        btn=page.get_by_role('button',name='Look up',exact=True)
        await expect(btn).to_be_disabled()
        await expect(panel.get_by_role('heading',name=re.compile(r'Saved words \(1\)'))).to_be_visible()
        # existing saved data still reads, word shown once
        row=panel.get_by_role('button',name='brisk',exact=True)
        await row.click()
        await expect(row).to_have_attribute('aria-expanded','true')
        item=panel.get_by_role('listitem').filter(has_text='quick and lively')
        await expect(item.get_by_text('brisk',exact=True)).to_have_count(1)
        await expect(item.get_by_text('Word:')).to_have_count(0)
        print(tag,'check ok: a word saved before this change still opens, with the word shown once')
        # keyboard lookup: Enter looks up and does not save
        await field.focus(); await page.keyboard.type('lantern'); await page.keyboard.press('Enter')
        await expect(page.get_by_test_id('lookup-word-title')).to_have_text('lantern')
        await expect(result.get_by_text('lantern',exact=True)).to_have_count(1)
        order=await result.evaluate("e=>{const t=e.innerText;return [t.indexOf('lantern'),t.indexOf('/ˈtɛst/'),t.indexOf('noun'),t.indexOf('A synthetic meaning')]}")
        assert order==sorted(order) and order[0]>=0,order
        assert len(await stored(page,'clearread-dictionary'))==1
        await expect(field).to_be_focused()
        print(tag,'check ok: Enter looks up; word, pronunciation, part of speech, definition in that order; nothing saved yet')
        # save with the keyboard
        await page.keyboard.press('Tab'); await page.keyboard.press('Tab')
        save=page.get_by_role('button',name='Save word',exact=True)
        await expect(save).to_be_focused()
        await page.keyboard.press('Enter')
        await expect(result.get_by_text('Already in your saved words')).to_be_visible()
        await expect(panel.get_by_role('heading',name=re.compile(r'Saved words \(2\)'))).to_be_visible()
        d=await stored(page,'clearread-dictionary'); assert [w['word'] for w in d]==['lantern','brisk'] and 'source' not in d[0],d
        # duplicate
        await field.fill('  Lantern '); await page.keyboard.press('Enter')
        await expect(result.get_by_text('Already in your saved words')).to_be_visible()
        await expect(save).to_have_count(0)
        assert len(await stored(page,'clearread-dictionary'))==2
        n=len([u for u in sent if 'dictionaryapi' in u]); assert n==1,sent
        print(tag,'check ok: saving is a separate step; a repeated word is not saved or looked up twice')
        # missing definition and unreachable dictionary
        await field.fill('zzzxq'); await btn.click()
        await expect(result).to_contain_text('No definition found for “zzzxq”')
        await expect(result).to_contain_text('Nothing was saved')
        await field.fill('neterr'); await btn.click()
        await expect(result).to_contain_text('could not be reached')
        assert len(await stored(page,'clearread-dictionary'))==2
        await expect(field).to_have_value('neterr')
        print(tag,'check ok: a missing definition and an unreachable dictionary explain themselves and save nothing')
        # remove with undo
        await panel.get_by_role('button',name='Remove brisk from saved words').click()
        await expect(panel.get_by_role('heading',name=re.compile(r'Saved words \(1\)'))).to_be_visible()
        await page.get_by_role('button',name='Undo',exact=True).click()
        await expect(panel.get_by_role('heading',name=re.compile(r'Saved words \(2\)'))).to_be_visible()
        d=await stored(page,'clearread-dictionary'); assert [w['word'] for w in d]==['lantern','brisk'],d
        # filter
        await page.get_by_label('Filter saved words').fill('lan')
        await expect(panel.get_by_role('listitem')).to_have_count(1)
        await page.get_by_label('Filter saved words').fill('')
        await panel.screenshot(path=f'{OUT}/{tag}-panel.png')
        # flashcards
        await panel.get_by_role('button',name='Flashcards').click()
        close=page.get_by_role('button',name='Close flashcards',exact=True)
        await expect(close).to_be_visible()
        await page.screenshot(path=f'{OUT}/{tag}-flashcards.png')
        await close.click()
        await expect(close).to_have_count(0)
        print(tag,'check ok: remove can be undone, filter works, Flashcards opens and closes')
        # returning to the text
        await page.get_by_role('button',name='Close tools',exact=True).first.click()
        await expect(page.get_by_role('button',name=re.compile('^Open tools'))).to_be_focused()
        await page.get_by_role('button',name='Try a sample').click()
        para=page.locator('[data-paragraph-id]').filter(visible=True).nth(1)
        cid=await para.get_attribute('data-paragraph-id')
        await para.locator('p').first.dblclick(position={'x':60,'y':12})
        add=page.get_by_role('button',name='Add to dictionary',exact=True)
        await add.click()
        await expect(page.get_by_text('Added to dictionary!')).to_be_visible()
        d=await stored(page,'clearread-dictionary'); assert d[0].get('source')=={'edition':'sample','chunkId':cid},d[0]
        picked=d[0]['word']
        await page.keyboard.press('Escape')
        await open_tools(page,'Words')
        await panel.get_by_role('button',name=picked,exact=True).click()
        go=panel.get_by_role('button',name='Go to its paragraph')
        await go.click()
        await page.wait_for_function("(id)=>document.activeElement&&document.activeElement.dataset.paragraphId===id",arg=cid)
        if width<768: await expect(page.get_by_role('tab')).to_have_count(0)
        print(tag,f'check ok: a word picked in the sample ("{picked}") links back to its paragraph, which takes focus')
        # a pasted (private) text never gets a link
        if width<768: pass
        else: await page.get_by_role('button',name='Close tools',exact=True).first.click()
        await page.get_by_role('button',name='New reading').click()
        await page.get_by_label('Paste or type text',exact=True).fill('Private synthetic sentence about a heron.\n\nSecond private paragraph about a meadow.')
        await page.get_by_role('button',name='Start reading').click()
        p2=page.locator('[data-paragraph-id]').filter(visible=True).nth(1)
        await p2.locator('p').first.dblclick(position={'x':60,'y':12})
        await add.click()
        await page.wait_for_function("()=>JSON.parse(localStorage.getItem('clearread-dictionary')).length===4")
        d=await stored(page,'clearread-dictionary'); assert 'source' not in d[0] and d[0]['word']!=picked,d[0]
        await page.keyboard.press('Escape')
        await open_tools(page,'Words')
        await panel.get_by_role('button',name=picked,exact=True).click()
        await expect(panel.get_by_role('button',name='Go to its paragraph')).to_have_count(0)
        print(tag,'check ok: a word from pasted text stores no position, and the sample link is hidden while another text is open')
        assert not await page.evaluate("document.documentElement.scrollWidth>innerWidth+1"),'sideways scroll'
        print(tag,'PASS pageerrors',errors,'outside requests',[u.split('?')[0] for u in sent])
        assert not errors,errors
    except Exception:
        print(tag,'FAILED'); print(await page.locator('body').aria_snapshot()); await page.screenshot(path=f'{OUT}/{tag}-failure.png'); raise
    await c.close()

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True)
        import sys
        which=sys.argv[1] if len(sys.argv)>1 else 'all'
        if which in('all','settings'):
            await settings(b,1280); await settings(b,390)
        if which in('all','words'):
            await words(b,1280); await words(b,390)
        await b.close()
asyncio.run(main())
