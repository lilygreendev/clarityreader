import asyncio, re
from pathlib import Path
from playwright.async_api import async_playwright, expect
BASE="http://localhost:8080"; SH=Path("/tmp/browser/short"); SH.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=10000)
SKIP="try{localStorage.setItem('clearread-onboarding-shown','true');localStorage.setItem('clearread-initial-setup-shown','true');}catch(e){}"
MEASURE="""() => { const d=[...document.querySelectorAll('[role=dialog],[role=alertdialog]')].pop(); const r=d.getBoundingClientRect(); const c=[...d.querySelectorAll('button')].reverse().find(b=>/close/i.test(b.getAttribute('aria-label')||b.innerText)); const cr=c?c.getBoundingClientRect():null;
  return {top:Math.round(r.top), bottom:Math.round(r.bottom), vh:innerHeight, scrollable:d.scrollHeight>d.clientHeight+1, canScroll:getComputedStyle(d).overflowY, closeVisible: cr? (cr.top>=0&&cr.bottom<=innerHeight&&cr.right<=innerWidth):null, pageOverflow:document.documentElement.scrollWidth-innerWidth} }"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True)
        for (w,h,zoom) in ((320,568,False),(390,664,False),(860,686,False),(390,664,True)):
            for fresh in (True, False):
                c=await b.new_context(viewport={"width":w,"height":h})
                if not fresh: await c.add_init_script(SKIP)
                page=await c.new_page(); errs=[]
                page.on("pageerror", lambda e: errs.append(str(e)[:200]))
                await page.goto(BASE+"/", wait_until="domcontentloaded")
                if zoom: await page.add_style_tag(content="html{font-size:200% !important}")
                async def m(label):
                    await page.wait_for_timeout(450); r=await page.evaluate(MEASURE)
                    ok = r["top"]>=0 and (r["bottom"]<=r["vh"] or r["canScroll"] in ("auto","scroll")) and r["closeVisible"] is not False and r["pageOverflow"]<=1
                    print(("ok  " if ok else "BAD ")+f"{w}x{h}{' 200%' if zoom else ''} {label}: {r}")
                if fresh:
                    await expect(page.get_by_role("dialog")).to_be_visible(); await m("welcome")
                    await page.get_by_role("dialog").screenshot(path=str(SH/f"welcome{w}{'z' if zoom else ''}.png"))
                    await page.get_by_role("button", name="Get Started").click(); await page.wait_for_timeout(600)
                    if await page.get_by_role("dialog").count(): await m("after welcome")
                else:
                    await expect(page.get_by_role("textbox", name="Reading text")).to_be_attached()
                    await page.get_by_role("button", name="Help and tour").click(); await m("help")
                    await page.get_by_role("button", name="Keyboard Shortcuts").click(); await m("shortcuts"); await page.keyboard.press("Escape"); await expect(page.get_by_role("button", name="Help and tour")).to_be_focused(); print("ok  focus back on Help after shortcuts")
                    await page.get_by_role("button", name="Help and tour").click(); await page.get_by_role("button", name="Watch Video Tutorials").click(); await m("videos"); await page.keyboard.press("Escape")
                    await page.get_by_role("button", name="Sign in").click(); await m("sign in"); await page.keyboard.press("Escape")
                    await expect(page.get_by_role("dialog")).to_have_count(0)
                    ex=page.get_by_role("button", name="Expand sidebar")
                    if w<768: await ex.click()
                    await page.get_by_role("button", name="Find a book").click(); await m("find a book"); await page.keyboard.press("Escape")
                print("   errors:", errs) if errs else None
                await c.close()
        await b.close()
asyncio.run(main())
