"""Sweep of every screen, panel and window at phone and desktop sizes in the light, dark and high-contrast themes: contrast, tap sizes, control names, overflow. Synthetic text only; the dictionary lookup uses the public dictionary."""
import asyncio, sys, json, re
from playwright.async_api import async_playwright, expect
BASE="http://localhost:8080"
expect.set_options(timeout=15000)
SKIP="try{localStorage.setItem('clearread-onboarding-shown','true');localStorage.setItem('clearread-initial-setup-shown','true');}catch(e){}"
AUDIT = r"""async (minT) => {
 await Promise.all(document.getAnimations().filter(a=>a.effect&&a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));
 await new Promise(r=>setTimeout(r,350));
 const vis = el => { const r=el.getBoundingClientRect(); const s=getComputedStyle(el); if(!r.width||!r.height||s.visibility==='hidden'||s.display==='none'||+s.opacity===0) return false; if(el.closest('[inert],[aria-hidden=true],.sr-only')) return false; const d=el.closest('details:not([open])'); if(d&&!el.closest('summary')) return false; if(r.right<=0||r.left>=innerWidth) return false;
   const cx=Math.min(Math.max(r.left+r.width/2,0),innerWidth-1), cy=r.top+r.height/2; if(cy<0||cy>=innerHeight) return 'off'; const t=document.elementFromPoint(cx,cy); return !!t && (el.contains(t)||t.contains(el)) ? true : 'covered'; };
 const name = el => (el.getAttribute('aria-label')||'').trim() || (el.getAttribute('aria-labelledby')?(el.getAttribute('aria-labelledby').split(' ').map(i=>document.getElementById(i)?.innerText||'').join(' ')).trim():'') || (el.labels&&el.labels[0]?el.labels[0].innerText.trim():'') || (el.innerText||'').trim() || (el.getAttribute('title')||'').trim() || (el.querySelector&&el.querySelector('img[alt]')?.alt)||'';
 const out={small:[],unnamed:[],low:[],covered:[],overflow:document.documentElement.scrollWidth-innerWidth, clipped:[]};
 const desc = el => (name(el)||el.outerHTML.slice(0,80)).replace(/\s+/g,' ').slice(0,40);
 for(const el of document.querySelectorAll('button,a[href],input:not([type=hidden]):not([type=file]),select,textarea,[role=button],[role=tab],[role=switch],[role=slider],[role=combobox],[role=checkbox],[role=radio],[role=menuitem]')){
   if(el.disabled) continue; const v=vis(el); if(!v) continue;
   const r=el.getBoundingClientRect();
   if(v==='covered'){ const t=document.elementFromPoint(Math.min(Math.max(r.left+r.width/2,0),innerWidth-1),r.top+r.height/2); out.covered.push(desc(el)+' <- '+(t.closest('[data-sonner-toast]')?'toast':t.outerHTML.slice(0,70))); }
   if(!name(el) && !(el.placeholder)) out.unnamed.push(el.outerHTML.slice(0,110));
   if(el.classList.contains('sr-only')) continue;
   let rw=r.width, rh=r.height; const af=getComputedStyle(el,'::after'); if(af.content!=='none'&&af.position==='absolute'){ rw=Math.max(rw,parseFloat(af.width)||0); rh=Math.max(rh,parseFloat(af.height)||0); }
   const lab=el.closest('label'); if(lab&&el.matches('input[type=checkbox]')){ const lr=lab.getBoundingClientRect(); rw=Math.max(rw,lr.width); rh=Math.max(rh,lr.height); }
   if(Math.min(rw,rh)<minT-0.5) { if(el.tagName==='A' && getComputedStyle(el).display==='inline') continue; out.small.push(desc(el)+' '+Math.round(r.width)+'x'+Math.round(r.height)); }
   if(r.right>innerWidth+1||r.left<-1) out.clipped.push(desc(el));
 }
 const parse = c => { const m=c.match(/[\d.]+/g).map(Number); return m.length<4?[...m,1]:m };
 const lum = ([r,g,b]) => { const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)}; return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b) };
 const backOf = el => { const layers=[]; let img=false; for(let e=el;e;e=e.parentElement){ const s=getComputedStyle(e); if(s.backgroundImage!=='none') img=true; const c=parse(s.backgroundColor); if(c[3]>0){ layers.push(c); if(c[3]>=1) break; } } let base=[255,255,255]; for(let i=layers.length-1;i>=0;i--){ const c=layers[i]; base=base.map((v,k)=>v*(1-c[3])+c[k]*c[3]); } return [base,img]; };
 const seen=new Set();
 const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 while(w.nextNode()){ const n=w.currentNode; if(!n.nodeValue.trim()) continue; const el=n.parentElement; if(seen.has(el)) continue; seen.add(el);
   if(vis(el)!==true) continue; if(el.closest('[disabled],[aria-disabled=true]')) continue;
   const s=getComputedStyle(el); const fg=parse(s.color); const [bg,img]=backOf(el); if(img) continue;
   let op=1; for(let e=el;e;e=e.parentElement) op*=+getComputedStyle(e).opacity;
   const a=fg[3]*op; const f=fg.slice(0,3).map((v,k)=>v*a+bg[k]*(1-a));
   const l1=lum(f), l2=lum(bg); const ratio=(Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05);
   const px=parseFloat(s.fontSize), big=px>=24||(px>=18.66&&+s.fontWeight>=700);
   if(ratio<(big?3:4.5)) out.low.push(n.nodeValue.trim().slice(0,28)+' '+ratio.toFixed(2)+' ['+(el.className||'').toString().slice(0,60)+']');
 }
 return out }"""
TOTAL=[]
async def audit(page, label, w):
    r = await page.evaluate(AUDIT, 44 if w<700 else 24)
    bad = {k:v for k,v in r.items() if (v if k!='overflow' else v>1)}
    for k in ('small','unnamed','low','covered','clipped'):
        if k in bad: bad[k]=sorted(set(bad[k]))
    print(f"[{w}] {label}: " + ("clean" if not bad else json.dumps(bad, ensure_ascii=False)[:2600]))
    if bad: TOTAL.append(label)
async def run(b, w, theme):
    c=await b.new_context(viewport={"width":w,"height":1800}); await c.add_init_script(SKIP)
    await c.grant_permissions(["clipboard-read","clipboard-write"])
    page=await c.new_page(); errs=[]
    page.on("pageerror", lambda e: errs.append("PAGE "+str(e)[:200]))
    page.on("console", lambda m: m.type in("error","warning") and errs.append(m.type+" "+m.text[:200]))
    tag=f"{theme}"
    async def step(label, fn):
        try:
            await fn(); await audit(page, tag+" "+label, w)
        except Exception as e:
            print(f"[{w}] {tag} {label}: STEP FAILED {str(e)[:300]}")
            print((await page.locator('body').aria_snapshot())[:1800])
            TOTAL.append(label+" stepfail")
        d=page.get_by_role("dialog")
        for _ in range(3):
            if await d.count(): await page.keyboard.press("Escape")
    await page.goto(BASE+"/", wait_until="domcontentloaded")
    ta=page.get_by_role("textbox", name="Reading text"); await expect(ta).to_be_attached()
    side=page.locator("aside")
    async def open_side():
        ex=page.get_by_role("button", name="Expand sidebar")
        if await ex.count(): await ex.click(); await expect(page.get_by_role("button", name="Collapse sidebar").first).to_be_visible()
    async def close_side():
        co=page.get_by_role("button", name="Collapse sidebar")
        if w<700 and await co.count(): await co.first.click(); await expect(page.get_by_role("button", name="Expand sidebar")).to_be_visible()
    if theme!="light":
        await open_side(); await page.get_by_role("tab", name="Settings").click()
        await page.get_by_role("tabpanel").get_by_role("button", name={"dark":"Dark","high":"High"}[theme], exact=True).click()
        await page.get_by_role("tab", name="Input").click()
    async def s_empty(): await open_side()
    await step("empty, panel open", s_empty)
    async def s_sample():
        await page.get_by_role("button", name="Try Sample").click(); await expect(page.locator(".reading-chunk").first).to_be_visible()
    await step("sample, panel open", s_sample)
    async def s_reader(): await close_side()
    await step("sample, reader", s_reader)
    for t in ("Settings","Words","Stats"):
        async def s_tab(t=t):
            await open_side(); await page.get_by_role("tab", name=t).click(); await expect(page.get_by_role("tabpanel", name=t)).to_be_visible()
        await step("tab "+t, s_tab)
    async def s_sessions():
        await page.get_by_role("tab", name="Input").click(); await page.get_by_role("button", name="Save", exact=True).click()
    await step("save session", s_sessions)
    async def s_sess_open(): await page.get_by_role("button", name="Sessions (").click()
    await step("sessions list", s_sess_open)
    async def s_book(): await page.get_by_role("button", name="Find a book").click(); await expect(page.get_by_role("dialog")).to_be_visible()
    await step("find a book", s_book)
    async def s_cloud(): await page.get_by_role("button", name="Import from Cloud").click()
    await step("import from cloud", s_cloud)
    await close_side()
    async def s_help(): await page.get_by_role("button", name="Help and tour").click()
    await step("help", s_help)
    async def s_sign(): await page.get_by_role("button", name="Sign in").click(); await expect(page.get_by_role("dialog")).to_be_visible()
    await step("sign in", s_sign)
    async def s_export(): await page.get_by_role("button", name="Export").click()
    await step("export", s_export)
    await page.keyboard.press("Escape")
    async def s_share(): await page.get_by_role("button", name="Share").click()
    await step("share", s_share)
    await page.keyboard.press("Escape")
    async def s_note(): await page.get_by_role("button", name="Add note").first.click()
    await step("add note", s_note)
    async def s_note_saved():
        tb=page.locator("textarea").last; await tb.fill("Synthetic note about this paragraph."); await page.get_by_role("button", name="Save Note").click()
        await expect(page.get_by_text("Synthetic note about this paragraph.")).to_be_visible()
    await step("saved note", s_note_saved)
    async def s_translated():
        await page.route("**/translate.googleapis.com/**", lambda r: r.fulfill(status=200, content_type="application/json", body='[[["Texto sintetico traducido para la prueba.","x",null,null,1]],null,"en"]'))
        await page.get_by_role("button", name="Translate", exact=True).first.click()
        await expect(page.get_by_text("Texto sintetico traducido").first).to_be_visible()
    await step("translated paragraph", s_translated)
    async def s_flash():
        await open_side(); await page.get_by_role("tab", name="Words").click()
        await page.evaluate("0")
        await page.get_by_role("textbox", name="Look up a word").fill("harbour"); await page.get_by_role("button", name="Look up word").click()
        await expect(page.get_by_role("button", name="Remove harbour")).to_be_visible(timeout=20000)
        await page.locator("[data-sonner-toast]").first.wait_for(state="detached", timeout=15000)
    await step("saved word", s_flash)
    async def s_flash2():
        await page.get_by_role("button", name="Flashcards").click(); await expect(page.get_by_role("dialog", name="Flashcards")).to_be_visible()
    await step("flashcards", s_flash2)
    async def s_flash3():
        await page.get_by_role("button", name="Flashcards").click(); d=page.get_by_role("dialog", name="Flashcards"); await expect(d).to_be_visible()
        await d.get_by_role("button", name="Show the definition").click(); await expect(d.get_by_text("Any place of shelter")).to_be_visible(); await page.wait_for_timeout(700)
    await step("flashcard back", s_flash3)
    async def s_confirm():
        await page.get_by_role("tab", name="Input").click()
        if not await page.get_by_role("button", name=re.compile("^Delete Session")).count(): await page.get_by_role("button", name="Sessions (").click()
        await page.get_by_role("button", name=re.compile("^Delete Session")).click(); await expect(page.get_by_role("alertdialog")).to_be_visible()
    await step("delete confirm", s_confirm)
    await close_side()
    async def s_speed(): await page.get_by_role("button", name="1.0x").click()
    await step("speed menu", s_speed)
    await page.keyboard.press("Escape")
    async def s_select():
        await page.locator(".reading-chunk").first.evaluate("""el=>{const r=document.createRange();const t=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);const n=t.nextNode();r.setStart(n,0);r.setEnd(n,Math.min(12,n.nodeValue.length));const s=getSelection();s.removeAllRanges();s.addRange(r);const b=r.getBoundingClientRect();el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:b.right,clientY:b.bottom}));document.dispatchEvent(new Event('selectionchange'));}""")
        await expect(page.get_by_role("button", name="Translate").filter(has_text="Translate").or_(page.locator("[data-selection-popup]")).first).to_be_visible(timeout=4000)
    await step("selection popup", s_select)
    for path,what in (("/privacy","Privacy"),("/settings",None),("/shared/not-a-real-id",None),("/nope",None),("/read/empty-chair-en-v1?p=p2-p3",None),("/read/gutenberg-22440",None)):
        async def s_route(path=path):
            await page.goto(BASE+path, wait_until="domcontentloaded"); await page.wait_for_timeout(2000)
        await step("route "+path, s_route)
    print(f"[{w}] {tag} errors:", sorted(set(errs))[:12])
    await c.close()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True)
        for w,theme in [(390,"light"),(1280,"light"),(320,"dark"),(1280,"dark"),(390,"high"),(1280,"high")]:
            if len(sys.argv)>1 and f"{w}{theme}" not in sys.argv[1:]: continue
            await run(b,w,theme)
        await b.close()
    print("TOTAL states with findings:", len(TOTAL))
asyncio.run(main())
