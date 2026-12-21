"""Blocked or full storage, missing speech, no voices, and the crash screen. Synthetic text only."""
import asyncio, json, re, sys
from pathlib import Path
from playwright.async_api import async_playwright, expect
HERE = Path("/tmp/browser/verify-fixes"); HERE.mkdir(parents=True, exist_ok=True)
BASE = "http://localhost:8080"
expect.set_options(timeout=15000)
SKIP = "localStorage.setItem('clearread-onboarding-shown','true');localStorage.setItem('clearread-initial-setup-shown','true');"
async def ctx(b, w=1280, h=1800, init=None, skip=True, **kw):
    c = await b.new_context(viewport={"width": w, "height": h}, **kw)
    if skip: await c.add_init_script("try{%s}catch(e){}" % SKIP)
    if init: await c.add_init_script(init)
    page = await c.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    return c, page, errs
async def close_dialogs(page):
    d = page.get_by_role("dialog")
    for _ in range(3):
        if await d.count():
            await page.keyboard.press("Escape")
            await expect(d).to_have_count(0)
async def fail(page):
    print("FAILED at", page.url)
    print((await page.locator("body").aria_snapshot())[:3000])
BLOCK = """for (const k of ['localStorage','sessionStorage']) Object.defineProperty(window,k,{get(){throw new DOMException('denied','SecurityError')},configurable:true});"""
FULL = """Storage.prototype.setItem=function(){throw new DOMException('full','QuotaExceededError')};"""
NOSPEECH = """Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true});"""
NOSPEECH2 = """delete window.speechSynthesis; try{ delete Window.prototype.speechSynthesis }catch(e){}; window.SpeechSynthesisUtterance=undefined;"""
ZH = """
const v=[{name:'Ting',lang:'zh-CN',default:true,localService:true,voiceURI:'Ting'}];
window.__spoken=[];
Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>v,speak:(u)=>{window.__spoken.push(u.lang);setTimeout(()=>u.onstart&&u.onstart({}),10)},cancel(){},pause(){},resume(){},set onvoiceschanged(f){} }});
"""
CRASH = """sessionStorage.setItem('clearread-draft','CRASHTEXT synthetic paragraph that must stay readable.'); window.matchMedia=()=>{throw new Error('synthetic crash')};"""
async def typed(page, text="STORAGE synthetic paragraph."):
    await close_dialogs(page)
    await page.get_by_role("textbox", name="Reading text").fill(text)
    await expect(page.locator(".reading-chunk")).to_have_count(1)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)
        page = None
        try:
            # blocked storage
            c, page, errs = await ctx(b, init=BLOCK, skip=False)
            await page.goto(BASE + "/", wait_until="domcontentloaded")
            await expect(page.get_by_role("dialog")).to_be_visible(); await typed(page)
            await expect(page.get_by_text("This browser is not saving changes right now")).to_be_visible()
            await page.goto(BASE + "/privacy", wait_until="domcontentloaded")
            await expect(page.get_by_role("heading", level=1)).to_be_visible()
            await page.goto(BASE + "/read/empty-chair-en-v1?from=p2&to=p3", wait_until="domcontentloaded")
            await expect(page.locator(".reading-chunk")).to_have_count(2)
            print("A1 ok blocked storage: /, /privacy and passage link render; errors:", errs); await c.close()
            # full storage
            c, page, errs = await ctx(b, init=FULL, skip=False)
            await page.goto(BASE + "/", wait_until="domcontentloaded"); await typed(page)
            await page.get_by_role("tab", name="Settings", exact=True).click()
            await page.get_by_role("button", name=re.compile("Dyslexia Mode")).click()
            await expect(page.locator(".reading-chunk")).to_have_count(1)
            await page.goto(BASE + "/read/empty-chair-en-v1?from=p2&to=p3", wait_until="domcontentloaded")
            await expect(page.locator(".reading-chunk")).to_have_count(2)
            print("A2 ok full storage; errors:", errs); await c.close()
            # speech missing
            for name, init in [("undefined", NOSPEECH), ("deleted", NOSPEECH2)]:
                c, page, errs = await ctx(b, init=init)
                await page.goto(BASE + "/", wait_until="domcontentloaded"); await typed(page)
                await page.get_by_role("button", name="Listen", exact=True).click()
                await expect(page.get_by_text("No voice is available on this device")).to_be_visible()
                await expect(page.locator(".reading-chunk")).to_have_count(1)
                await page.get_by_role("tab", name="Settings", exact=True).click()
                await expect(page.get_by_role("heading", name="Quick Presets")).to_be_visible()
                print("A3 ok speech", name, "-> message shown, page alive; errors:", errs); await c.close()
            # no voices (this browser has none)
            c, page, errs = await ctx(b)
            await page.goto(BASE + "/", wait_until="domcontentloaded"); await typed(page)
            n = await page.evaluate("speechSynthesis.getVoices().length")
            await page.get_by_role("button", name="Listen", exact=True).click()
            await expect(page.get_by_text("No voice is available on this device")).to_be_visible()
            await expect(page.get_by_role("button", name="Listen", exact=True)).to_be_enabled()
            print("A4 ok no voices (browser voices: %d) -> message" % n, errs); await c.close()
            # only a Chinese voice
            c, page, errs = await ctx(b, init=ZH)
            await page.goto(BASE + "/", wait_until="domcontentloaded"); await typed(page)
            await page.get_by_role("button", name="Listen", exact=True).click()
            await expect(page.get_by_text("No English voice is available on this device")).to_be_visible()
            print("A5 ok unsupported voice language -> warning; spoken langs:", await page.evaluate("window.__spoken"), errs); await c.close()
            # crash screen keeps the text
            c, page, errs = await ctx(b, init=CRASH)
            await page.goto(BASE + "/", wait_until="domcontentloaded")
            await expect(page.get_by_role("heading", name="Something went wrong")).to_be_visible()
            await expect(page.get_by_text("CRASHTEXT synthetic paragraph that must stay readable.")).to_be_visible()
            await expect(page.get_by_role("button", name="Reload the page")).to_be_visible()
            print("A6 ok crash screen shows the text"); await c.close()
        except Exception:
            await fail(page); raise
        await b.close()
asyncio.run(main())
