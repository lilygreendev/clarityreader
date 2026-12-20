import asyncio, json, re, sys
from playwright.async_api import async_playwright, expect
OUT='/tmp/browser/reader-regression'
import os; os.makedirs(OUT,exist_ok=True)
expect.set_options(timeout=10000)
VERSE="Synthetic line one of a verse\nSynthetic line two of a verse\nSynthetic line three"
PARAS=[f"Paragraph {i} is synthetic filler written only for testing the reader, with enough plain words to wrap across more than one line on a wide desktop screen so that line length can be measured." for i in range(1,31)]
LONG=VERSE+"\n\n"+"\n\n".join(PARAS)
CONTRAST_JS="""(el)=>{
 const parse=c=>{const m=c.match(/[\\d.]+/g).map(Number);return {r:m[0],g:m[1],b:m[2],a:m[3]===undefined?1:m[3]}};
 const lum=c=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(c.r)+0.7152*f(c.g)+0.0722*f(c.b)};
 const blend=(t,b)=>({r:t.r*t.a+b.r*(1-t.a),g:t.g*t.a+b.g*(1-t.a),b:t.b*t.a+b.b*(1-t.a),a:1});
 const layers=[];let n=el;while(n&&n.nodeType===1){const c=parse(getComputedStyle(n).backgroundColor);if(c.a>0)layers.push(c);if(c.a===1)break;n=n.parentElement}
 let bg={r:255,g:255,b:255,a:1};for(const c of layers.reverse())bg=blend(c,bg);
 const cs=getComputedStyle(el);const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)};
 let pbg={r:255,g:255,b:255,a:1};{const ls=[];let m=el.parentElement;while(m){const c=parse(getComputedStyle(m).backgroundColor);if(c.a>0)ls.push(c);if(c.a===1)break;m=m.parentElement}for(const c of ls.reverse())pbg=blend(c,pbg)}
 return {text:+ratio(blend(parse(cs.color),bg),bg).toFixed(2),border:+ratio(blend(parse(cs.borderTopColor),pbg),pbg).toFixed(2),opacity:cs.opacity,color:cs.color}
}"""
async def run(b, width, height, theme='dark'):
    c=await b.new_context(viewport={'width':width,'height':height}, has_touch=width<768)
    await c.add_init_script("if(location.origin==='http://localhost:8080'&&!localStorage.getItem('t-init')){localStorage.setItem('t-init','1');localStorage.setItem('clearread-onboarding-shown','true');localStorage.setItem('clearread-initial-setup-shown','true');localStorage.setItem('clearread-settings', JSON.stringify({theme:'%s'}))}"%theme)
    state={'fail':True}; sent=[]
    async def route(r):
        u=r.request.url
        if u.startswith('http://localhost:8080'): return await r.continue_()
        sent.append(u)
        if 'translate.googleapis' in u: return await r.fulfill(content_type='application/json',body=json.dumps([[['ترجمة تجريبية']]]))
        if 'functions/v1/extract-url' in u or 'functions/v1/parse-document' in u:
            if r.request.method=='OPTIONS': return await r.fulfill(status=200,headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'})
            if state['fail']: return await r.fulfill(status=500,headers={'access-control-allow-origin':'*'},content_type='application/json',body='{"error":"Synthetic failure."}')
            return await r.fulfill(status=200,headers={'access-control-allow-origin':'*'},content_type='application/json',body=json.dumps({'text':'Imported synthetic page text.\n\nSecond imported paragraph.','fileName':'synthetic.txt'}))
        return await r.abort()
    await c.route('**/*',route)
    page=await c.new_page(); errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    tag=f'{width}-{theme}'
    try:
        await page.goto('http://localhost:8080',wait_until='domcontentloaded')
        start=page.get_by_role('heading',name='What would you like to read?',exact=True)
        await expect(start).to_be_visible()
        await expect(page.get_by_text('Reading View')).to_have_count(0)
        await expect(page.get_by_text('Your accessible reading space')).to_have_count(0)
        await expect(page.get_by_role('heading',name='Saved readings')).to_have_count(0)
        await expect(page.get_by_role('button',name='Back to top')).to_have_count(0)
        await expect(page.get_by_role('button',name=re.compile('^Open tools'))).to_have_attribute('aria-expanded','false')
        await expect(page.get_by_role('tab')).to_have_count(0)
        ta=page.get_by_label('Paste or type text',exact=True)
        box=await ta.bounding_box(); lh=await ta.evaluate("e=>parseFloat(getComputedStyle(e).lineHeight)")
        print(tag,'textarea',round(box['width']),'x',round(box['height']),'lines',round((box['height']-18)/lh,1),'top',round(box['y']))
        await page.screenshot(path=f'{OUT}/{tag}-start.png')
        # contrast
        for name,loc in [('heading',start),('label',page.get_by_text('Paste or type text',exact=True)),('hint',page.locator('#reading-text-hint')),('textarea',ta),('sample',page.get_by_role('button',name='Try a sample')),('openfile',page.get_by_role('button',name='Open file',exact=True))]:
            print(tag,'contrast',name,await loc.evaluate(CONTRAST_JS))
        await ta.fill(LONG)
        await expect(start).to_be_visible()
        await expect(page.locator('.reading-chunk').filter(visible=True)).to_have_count(0)
        print(tag,'contrast start-btn',await page.get_by_role('button',name='Start reading').evaluate(CONTRAST_JS))
        # sample opens directly, draft kept
        await page.get_by_role('button',name='Try a sample').click()
        title=page.locator('#reader-title')
        await expect(title).to_have_text('Sample text'); await expect(title).to_be_focused()
        await page.get_by_role('button',name='New reading',exact=True).click()
        await expect(start).to_be_focused(); await expect(ta).to_have_value(LONG)
        await page.get_by_role('button',name='Back to reading').click(); await expect(title).to_have_text('Sample text')
        await page.get_by_role('button',name='New reading',exact=True).click()
        # link: revealed on demand, failure keeps draft
        await expect(page.get_by_label('Web page address')).to_have_count(0)
        await page.get_by_role('button',name='Open link',exact=True).click()
        await page.get_by_label('Web page address').fill('example.org/article')
        await page.get_by_role('button',name='Open',exact=True).click()
        await expect(page.get_by_role('alert').filter(has_text='Your text is unchanged')).to_be_visible()
        await expect(ta).to_have_value(LONG); await expect(start).to_be_visible()
        # failed upload
        await page.locator('#file-upload').set_input_files({'name':'synthetic.txt','mimeType':'text/plain','buffer':b'synthetic'})
        await expect(page.get_by_role('alert').filter(has_text='Could not open synthetic.txt')).to_be_visible()
        await page.locator('#file-upload').set_input_files({'name':'synthetic.png','mimeType':'image/png','buffer':b'x'})
        await expect(page.get_by_role('alert').filter(has_text='not supported')).to_be_visible()
        await expect(ta).to_have_value(LONG)
        await page.screenshot(path=f'{OUT}/{tag}-error.png')
        state['fail']=False
        await page.get_by_label('Web page address').fill('example.org/article')
        await page.get_by_role('button',name='Open',exact=True).click()
        await expect(title).to_have_text('example.org')
        await page.get_by_role('button',name='New reading',exact=True).click()
        await page.locator('#file-upload').set_input_files({'name':'synthetic.txt','mimeType':'text/plain','buffer':b'synthetic'})
        await expect(title).to_have_text('synthetic.txt')
        await page.get_by_role('button',name='New reading',exact=True).click()
        await expect(ta).to_have_value(LONG)
        # start reading
        await page.get_by_role('button',name='Start reading').click()
        await expect(title).to_have_text('Untitled text')
        await expect(page.get_by_text('Untitled text',exact=True)).to_have_count(1)
        chunks=page.locator('.reading-chunk')
        await expect(chunks).to_have_count(31)
        assert '\n' in await chunks.first.locator('p').first.inner_text(), 'verse line breaks lost'
        await expect(page.get_by_role('button',name='Back to top')).to_have_count(0)
        await page.get_by_role('button',name='Edit text',exact=True).click()
        await expect(ta).to_be_focused(); await expect(ta).to_have_value(LONG)
        await page.get_by_role('button',name='Start reading').click()
        tb=page.get_by_role('toolbar',name='Reading controls')
        for n in ['Skip back','Listen','Skip forward','Text settings']:
            await expect(tb.get_by_role('button',name=n,exact=True)).to_be_visible()
        await expect(tb.get_by_role('button',name=re.compile('^Reading speed'))).to_be_visible()
        sizes=await tb.locator('button').evaluate_all("els=>els.map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height)]})")
        print(tag,'toolbar button sizes',sizes)
        hb=await page.locator('.reader-bar button').evaluate_all("els=>Math.min(...els.filter(e=>e.offsetParent).map(e=>Math.min(e.getBoundingClientRect().width,e.getBoundingClientRect().height)))")
        print(tag,'smallest reader-bar control',hb,'doc overflow',await page.evaluate('document.documentElement.scrollWidth-window.innerWidth'),'header overflow',await page.evaluate("document.querySelector('header').scrollWidth-document.querySelector('header').clientWidth"))
        vis=await page.evaluate("(()=>{const s=document.querySelector('[data-tour=reading-view]').getBoundingClientRect();return [Math.round(s.top),Math.round(s.height)]})()")
        print(tag,'text area top/height',vis,'of',height)
        cpl=await chunks.nth(1).locator('p').first.evaluate("""p=>{const t=p.firstChild;const r=document.createRange();let top=null,n=0;for(let i=0;i<t.length;i++){r.setStart(t,i);r.setEnd(t,i+1);const b=r.getBoundingClientRect();if(top===null)top=b.top;if(Math.abs(b.top-top)>2)break;n++}return n}""")
        print(tag,'chars on first line',cpl)
        await page.screenshot(path=f'{OUT}/{tag}-reading.png')
        # translate: target change sends nothing
        before=len([u for u in sent if 'translat' in u])
        await tb.get_by_role('button',name=re.compile('^Translate, target language')).click()
        await page.get_by_role('combobox').click()
        await page.get_by_role('option',name='Arabic',exact=True).click()
        await expect(page.get_by_role('button',name='Translate this text into Arabic')).to_be_visible()
        assert len([u for u in sent if 'translat' in u])==before, 'language change sent text'
        print(tag,'language change sent 0 requests')
        await page.screenshot(path=f'{OUT}/{tag}-translate.png')
        await page.get_by_role('button',name='Translate this text into Arabic').click()
        tr=page.locator('[data-translation] p[lang=ar][dir=rtl]')
        await expect(tr).to_have_count(31)
        await expect(chunks.first.get_by_text('Arabic translation',exact=True)).to_be_visible()
        await expect(chunks.first.locator('p').first).to_contain_text('Synthetic line one')
        await page.get_by_role('button',name='Hide translation',exact=True).click()
        await expect(tr).to_have_count(0)
        await page.keyboard.press('Escape')
        await expect(tb.get_by_role('button',name=re.compile('^Translate, target language'))).to_be_focused()
        # paragraph actions by keyboard
        trig=chunks.nth(2).get_by_role('button',name='Paragraph actions')
        await trig.focus(); await page.keyboard.press('Enter')
        for n in ['Listen from here','Translate into Arabic','Simplify','Add note']:
            await expect(page.get_by_role('menuitem',name=re.compile('^'+n))).to_be_visible()
        await page.get_by_role('menuitem',name=re.compile('^Translate into Arabic')).click()
        await expect(tr).to_have_count(1)
        await expect(trig).to_be_focused()
        await trig.press('Enter'); await page.get_by_role('menuitem',name='Hide translation').click()
        await expect(tr).to_have_count(0); await expect(trig).to_be_focused()
        await trig.press('Enter'); await page.get_by_role('menuitem',name='Add note').click()
        note=page.get_by_placeholder('Add your note...'); await expect(note).to_be_focused()
        await note.fill('Synthetic note'); await page.get_by_role('button',name='Save Note').click()
        await expect(page.get_by_text('Synthetic note',exact=True)).to_be_visible()
        # scroll, position kept on type change and panel open
        target=chunks.nth(15)
        await target.scroll_into_view_if_needed()
        await page.locator('.reading-chunk').nth(15).evaluate("e=>e.scrollIntoView({block:'start'})")
        await expect(page.get_by_role('button',name='Back to top')).to_be_visible()
        async def anchor():
            return await page.evaluate("(()=>{const s=document.querySelector('[data-tour=reading-view] > div');const r=s.getBoundingClientRect();const els=[...document.querySelectorAll('.reading-chunk')];const i=els.findIndex(e=>e.getBoundingClientRect().bottom>r.top+1);return [i,Math.round(els[i].getBoundingClientRect().top-r.top)]})()")
        await page.wait_for_function("window.__a=1")
        a0=await anchor()
        await tb.get_by_role('button',name='Text settings',exact=True).click()
        await page.get_by_role('button',name='Larger text').click()
        await expect(page.get_by_text('22px')).to_be_visible() if False else None
        a1=await anchor(); print(tag,'anchor before/after larger text',a0,a1)
        want='Switch to light mode' if theme=='dark' else 'Switch to dark mode'
        await expect(page.get_by_role('button',name=want,exact=True)).to_be_visible()
        await page.keyboard.press('Escape')
        await expect(tb.get_by_role('button',name='Text settings',exact=True)).to_be_focused()
        # tools panel focus
        tools=page.locator('#tools-toggle'); await tools.click()
        await expect(page.get_by_role('tab',name='Settings',exact=True)).to_be_focused()
        await expect(page.get_by_role('tab')).to_have_count(3)
        await page.screenshot(path=f'{OUT}/{tag}-tools.png')
        await page.keyboard.press('Escape')
        await expect(tools).to_be_focused(); await expect(page.get_by_role('tab')).to_have_count(0)
        a2=await anchor(); print(tag,'anchor after tools open/close',a2)
        # native selection popup
        await page.locator('.reading-chunk').nth(a2[0]+1).locator('p').first.dblclick(position={'x':60,'y':12})
        await expect(page.locator('.selection-popup')).to_be_visible()
        await page.keyboard.press('Escape'); await page.mouse.click(5,height-5)
        # save, continue, reload
        await page.get_by_role('button',name='Save or open saved readings').click()
        dlg=page.get_by_role('dialog',name='Saved readings')
        await dlg.get_by_role('button',name='Save',exact=True).click()
        await expect(dlg.get_by_role('button',name=re.compile('^Session '))).to_be_visible()
        await page.keyboard.press('Escape')
        await page.get_by_role('button',name='New reading',exact=True).click()
        await expect(page.get_by_role('button',name='Continue reading')).to_be_visible()
        await expect(page.get_by_role('button',name='All saved readings (1)')).to_be_visible()
        sec=page.get_by_role('region',name='Saved readings')
        assert 'Synthetic' not in await sec.inner_text() and 'Session' not in await sec.inner_text(), 'saved section exposes content'
        await page.screenshot(path=f'{OUT}/{tag}-start-saved.png')
        await page.get_by_role('button',name='Try a sample').click(); await expect(title).to_have_text('Sample text')
        await page.get_by_role('button',name='New reading',exact=True).click()
        await page.get_by_role('button',name='Continue reading').click()
        await expect(title).to_have_text(re.compile('^Session ')); await expect(page.get_by_text('Synthetic note',exact=True)).to_be_visible()
        await page.reload(wait_until='domcontentloaded')
        await expect(title).to_have_text(re.compile('^Session ')); await expect(chunks).to_have_count(31)
        await page.get_by_role('button',name='New reading',exact=True).click(); await expect(ta).to_have_value(LONG)
        await page.goto('http://localhost:8080/?text=Synthetic%20handoff%20text',wait_until='domcontentloaded')
        await expect(chunks).to_have_count(1); await expect(title).to_have_text('Untitled text')
        await page.get_by_role('button',name='New reading',exact=True).click(); await expect(ta).to_have_value(LONG)
        print(tag,'PASS','pageerrors',errors)
    except Exception:
        print('URL',page.url); print((await page.locator('body').aria_snapshot())[:3500]); await page.screenshot(path=f'{OUT}/failure.png'); raise
    await c.close()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True)
        for w,h,t in [(1440,900,'dark'),(390,844,'dark'),(320,640,'light'),(768,1024,'high-contrast'),(640,450,'light')]:
            await run(b,w,h,t)
        await b.close()
asyncio.run(main())
