"""File and link imports, translation limits, Clear/Undo, phone layout and contrast. Synthetic files only; EPUB and the broken link use the real backend."""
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

def make_fixtures():
    import os, zipfile
    from reportlab.pdfgen import canvas
    from reportlab.lib.pagesizes import letter
    from PIL import Image, ImageDraw
    os.chdir(HERE)
    def body(c):
        c.setFont("Helvetica", 12); c.drawString(72, 720, "ALPHA synthetic heading")
        y = 690
        for t in ["BRAVO first paragraph of the synthetic test document, long enough to count.", "It continues on a second line so the paragraph has plenty of letters in it."]:
            c.drawString(72, y, t); y -= 14
        y -= 16
        c.drawString(72, y, "CHARLIE second paragraph follows the first one and carries more text."); y -= 40
        for i, t in enumerate(["FOXTROT right column line one.", "GOLF right column line two.", "HOTEL right column line three."]): c.drawString(330, y - 14 * i, t)
        for i, t in enumerate(["DELTA left column line one.", "ECHO left column line two.", "INDIA left column line three."]): c.drawString(72, y - 14 * i, t)
    for name, comp in [("selectable.pdf", 1), ("uncompressed.pdf", 0)]:
        c = canvas.Canvas(name, pagesize=letter, pageCompression=comp); body(c); c.save()
    img = Image.new("RGB", (600, 300), "white"); ImageDraw.Draw(img).text((20, 20), "SCANNED synthetic page", fill="black"); img.save("scan.png")
    c = canvas.Canvas("scanned.pdf", pagesize=letter); c.drawImage("scan.png", 72, 400, width=400, height=200); c.save()
    open("plain.txt", "w").write("TXT synthetic first paragraph.\n\nTXT synthetic second paragraph.")
    z = zipfile.ZipFile("book.epub", "w")
    z.writestr("mimetype", "application/epub+zip")
    z.writestr("META-INF/container.xml", '<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>')
    z.writestr("OEBPS/content.opf", '<package><manifest><item id="c1" href="c1.xhtml"/><item id="c2" href="c2.xhtml"/></manifest><spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>')
    for i, n in [(1, "ALPHA"), (2, "BRAVO")]:
        z.writestr(f"OEBPS/c{i}.xhtml", f"<html><head><title>HIDDENTITLE{i}</title><style>p{{color:red}}</style></head><body><h1>{n} chapter heading</h1><p>{n} synthetic chapter paragraph text.</p></body></html>")
    z.close()
make_fixtures()
F = lambda n: str(HERE / n)
async def toasts(page): return await page.locator("[data-sonner-toast]").all_inner_texts()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)
        page = None
        try:
            # ---- imports (guest, real backend) ----
            c, page, errs = await ctx(b)
            reqs = []
            page.on("request", lambda r: "/functions/v1/" in r.url and reqs.append(r.url.split("/functions/v1/")[1]))
            await page.goto(BASE + "/", wait_until="domcontentloaded")
            ta = page.get_by_role("textbox", name="Reading text")
            await ta.fill("PREVIOUS synthetic text that should survive a failed import.")
            chunks = page.locator(".reading-chunk")
            await expect(chunks).to_have_count(1)
            for name in ["selectable.pdf", "uncompressed.pdf"]:
                await page.set_input_files("#file-upload", F(name))
                await expect(chunks.first).to_contain_text("ALPHA synthetic heading")
                texts = await chunks.all_inner_texts()
                joined = " | ".join(t.split("\n")[0] for t in texts)
                order = [joined.find(w) for w in ["ALPHA", "BRAVO", "CHARLIE", "DELTA", "ECHO", "INDIA", "FOXTROT", "GOLF", "HOTEL"]]
                assert all(o >= 0 for o in order) and order == sorted(order), joined
                assert len(texts) == 5, texts
                assert "second line so the paragraph" in texts[1] and "BRAVO" in texts[1], texts[1]
                print("B1 ok", name, "paragraphs:", len(texts), "| reading order ALPHA..HOTEL correct | uploads:", reqs)
                assert not reqs
            await expect(page.get_by_text("Your previous text was replaced.")).to_be_visible()
            await page.locator('[data-sonner-toast][data-removed="false"]').get_by_role("button", name="Undo").click()
            await expect(chunks.first).to_contain_text("PREVIOUS synthetic text"); await expect(ta).to_have_value(re.compile("^PREVIOUS"))
            print("B2 ok import can be undone")
            await page.set_input_files("#file-upload", F("plain.txt"))
            await expect(chunks).to_have_count(2); assert not reqs
            print("B3 ok .txt read on the device, uploads:", reqs)
            await page.locator('[data-sonner-toast][data-removed="false"]').get_by_role("button", name="Undo").click(); await expect(chunks).to_have_count(1)
            await page.set_input_files("#file-upload", F("scanned.pdf"))
            await expect(page.get_by_role("dialog")).to_contain_text("account")
            await expect(page.get_by_text("This PDF is a scan with no selectable text")).to_be_visible()
            assert not reqs, reqs
            await expect(chunks.first).to_contain_text("PREVIOUS synthetic text")
            raw = [t for t in await toasts(page) if "non-2xx" in t or "Edge Function" in t]; assert not raw
            await page.keyboard.press("Escape"); await expect(page.get_by_role("dialog")).to_have_count(0)
            print("B4 ok scanned PDF as guest: sign-in prompt, nothing uploaded, previous text kept")
            await page.set_input_files("#file-upload", F("book.epub"))
            await expect(chunks.first).to_contain_text("ALPHA chapter heading")
            all_text = " ".join(await chunks.all_inner_texts())
            assert "HIDDENTITLE" not in all_text and "color:red" not in all_text and all_text.find("ALPHA") < all_text.find("BRAVO"), all_text
            print("B5 ok EPUB: hidden titles gone, chapter order kept:", (await chunks.first.inner_text())[:40])
            # broken link
            link = page.get_by_role("textbox", name="Import from URL")
            await link.fill("https://no-such-host-clarity-synthetic.invalid/page")
            await page.get_by_role("button", name="Import", exact=True).click()
            await expect(page.get_by_text("This address could not be found")).to_be_visible()
            await expect(page.get_by_role("button", name="Try again")).to_be_visible()
            await expect(chunks.first).to_contain_text("ALPHA chapter heading"); await expect(link).to_have_value(re.compile("no-such-host"))
            print("B6 ok broken link: plain message + Try again, text kept; errors:", errs); await c.close()

            # ---- cancel an import ----
            c, page, errs = await ctx(b)
            async def hang(r): await asyncio.sleep(30)
            await page.route("**/functions/v1/extract-url", hang)
            await page.goto(BASE + "/", wait_until="domcontentloaded")
            await page.get_by_role("textbox", name="Reading text").fill("KEEP synthetic text.")
            await page.get_by_role("textbox", name="Import from URL").fill("https://example.com/slow")
            await page.get_by_role("button", name="Import", exact=True).click()
            await page.get_by_role("button", name="Cancel").click()
            await expect(page.get_by_text("Import cancelled. Your text is unchanged.")).to_be_visible()
            await expect(page.get_by_role("button", name="Import", exact=True)).to_be_enabled()
            await expect(page.locator(".reading-chunk").first).to_contain_text("KEEP synthetic text.")
            print("B7 ok link import can be cancelled"); await c.close()

            # ---- translation: timeout, retry, quota ----
            c, page, errs = await ctx(b)
            mode = {"v": "hang"}
            async def g(r):
                if mode["v"] == "hang": await asyncio.sleep(40); return
                if mode["v"] == "quota": return await r.fulfill(status=429, body="")
                await r.fulfill(content_type="application/json", body=json.dumps([[["Synthetic translation."]]]))
            async def t(r):
                if mode["v"] == "hang": await asyncio.sleep(40); return
                await r.fulfill(status=429, content_type="application/json", body='{"error":"Rate limit exceeded"}')
            await page.route("**/translate.googleapis.com/**", g); await page.route("**/functions/v1/translate", t)
            await page.goto(BASE + "/", wait_until="domcontentloaded")
            await page.get_by_role("textbox", name="Reading text").fill("TRANSLATE synthetic paragraph.")
            chunk = page.locator(".reading-chunk").first; await chunk.hover()
            import time; t0 = time.time()
            await chunk.get_by_role("button", name="Translate", exact=True).click()
            await expect(page.get_by_text("Translation took too long, so it was stopped.")).to_be_visible(timeout=20000)
            took = time.time() - t0; assert 13 < took < 18, took
            await expect(chunk).to_contain_text("TRANSLATE synthetic paragraph.")
            await chunk.hover(); await expect(chunk.get_by_role("button", name="Translate", exact=True)).to_be_enabled()
            mode["v"] = "ok"
            await page.get_by_role("button", name="Try again").click()
            await expect(page.get_by_text("Synthetic translation.", exact=True)).to_be_visible()
            print("B8 ok translation stopped after %.1fs with message; Try again worked" % took)
            await chunk.hover(); await chunk.get_by_role("button", name="Show original translation").click()
            mode["v"] = "quota"
            await chunk.hover(); await chunk.get_by_role("button", name="Translate", exact=True).click()
            await expect(page.get_by_text("Translation is busy right now.")).to_be_visible()
            await expect(page.get_by_role("button", name="Try again")).to_be_visible()
            print("B9 ok exhausted quota: plain message + Try again; errors:", errs); await c.close()

            # ---- clear and undo ----
            c, page, errs = await ctx(b)
            await page.goto(BASE + "/", wait_until="domcontentloaded")
            await page.get_by_role("textbox", name="Reading text").fill("CLEAR synthetic paragraph one.\n\nCLEAR synthetic paragraph two.")
            chunk = page.locator(".reading-chunk").nth(1); await chunk.hover()
            await chunk.get_by_role("button", name="Add note", exact=True).click()
            await page.get_by_placeholder("Add your note...").fill("NOTE-SYNTHETIC")
            await page.get_by_role("button", name="Save Note", exact=True).click()
            await expect(page.get_by_text("NOTE-SYNTHETIC", exact=True)).to_be_visible()
            await page.get_by_role("button", name="Clear", exact=True).click()
            await expect(page.locator(".reading-chunk")).to_have_count(0)
            await page.wait_for_function("!JSON.stringify(localStorage).includes('NOTE-SYNTHETIC') && !JSON.stringify(sessionStorage).includes('CLEAR synthetic')")
            await page.locator('[data-sonner-toast][data-removed="false"]').get_by_role("button", name="Undo").click()
            await expect(page.get_by_text("NOTE-SYNTHETIC", exact=True)).to_be_visible()
            await expect(page.locator(".reading-chunk")).to_have_count(2)
            print("B10 ok Clear removes the note from browser storage; Undo restores text and note; errors:", errs); await c.close()

            # ---- phones ----
            for w in (320, 390):
                c, page, errs = await ctx(b, w=w, h=844, has_touch=True)
                await page.goto(BASE + "/", wait_until="domcontentloaded")
                await page.get_by_role("button", name="Expand sidebar").click()
                await page.get_by_role("textbox", name="Reading text").fill("PHONE synthetic paragraph.")
                await expect(page.locator(".reading-chunk")).to_have_count(1)
                small = await page.evaluate("""() => [...document.querySelectorAll('aside button, aside input, aside textarea, main > button')].filter(e => e.getBoundingClientRect().width > 0 && e.getAttribute('role') !== 'tab').map(e => [e.innerText.trim().slice(0,20) || e.getAttribute('aria-label') || e.tagName, Math.round(e.getBoundingClientRect().height)]).filter(x => x[1] < 44)""")
                assert not small, small
                hidden = []
                for _ in range(45):
                    await page.keyboard.press("Tab")
                    if await page.evaluate("!!document.activeElement.closest('main > section')"): hidden.append(await page.evaluate("document.activeElement.getAttribute('aria-label')||document.activeElement.innerText"))
                assert not hidden, hidden
                await page.get_by_role("button", name="Collapse sidebar").click()
                await expect(page.get_by_role("button", name="Listen", exact=True)).to_be_visible()
                inside = 0
                for _ in range(30):
                    await page.keyboard.press("Tab")
                    if await page.evaluate("!!document.activeElement.closest('aside')"): inside += 1
                assert inside == 0, inside
                # browser text size doubled
                before = await page.evaluate("parseFloat(getComputedStyle(document.querySelector('.reading-chunk')).fontSize)")
                await page.evaluate("document.documentElement.style.fontSize='200%'")
                await page.wait_for_function("parseFloat(getComputedStyle(document.querySelector('.reading-chunk')).fontSize) >= %s" % (before * 2))
                after = await page.evaluate("parseFloat(getComputedStyle(document.querySelector('.reading-chunk')).fontSize)")
                overlap = await page.evaluate("""() => { const a=document.querySelector('header p').getBoundingClientRect(), b=document.querySelector('header [role=combobox]').getBoundingClientRect(); return !(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top) }""")
                sw = await page.evaluate("document.documentElement.scrollWidth")
                assert after == before * 2 and not overlap and sw <= w, (before, after, overlap, sw)
                await page.screenshot(path=str(HERE / f"phone{w}-200.png"))
                print(f"B11 ok {w}px: all panel controls >= 44px; no focus behind the open panel; closed panel not focusable; text {before}->{after}px at 200%; header overlap {overlap}; page width {sw}; errors:", errs)
                await c.close()

            # ---- contrast (light theme) ----
            c, page, errs = await ctx(b)
            await page.goto(BASE + "/", wait_until="domcontentloaded")
            res = await page.evaluate("""() => {
              const lum = c => { const [r,g,b] = c.match(/[\\d.]+/g).slice(0,3).map(v => { v/=255; return v<=0.03928? v/12.92 : Math.pow((v+0.055)/1.055,2.4) }); return 0.2126*r+0.7152*g+0.0722*b };
              const bg = el => { for (let e=el; e; e=e.parentElement) { const c=getComputedStyle(e).backgroundColor; const m=c.match(/[\\d.]+/g); if (m && (m.length<4 || +m[3]===1)) return c } return 'rgb(255,255,255)' };
              const flat = (fg, back) => fg;
              const out = [];
              for (const el of document.querySelectorAll('.text-muted-foreground, .text-primary-strong, [role=tab]')) {
                if (!el.getBoundingClientRect().width || !(el.innerText||'').trim()) continue;
                // translucent backgrounds are composited over the nearest opaque one
                let back = bg(el), top = null;
                for (let e=el; e; e=e.parentElement) { const m=getComputedStyle(e).backgroundColor.match(/[\\d.]+/g); if (m && m.length===4 && +m[3]>0 && +m[3]<1) { top = m.map(Number); break } if (m && (m.length<4||+m[3]===1)) break }
                let B = back.match(/[\\d.]+/g).slice(0,3).map(Number);
                if (top) B = B.map((v,i) => v*(1-top[3]) + top[i]*top[3]);
                const l1 = lum(getComputedStyle(el).color), l2 = lum(`rgb(${B.join(',')})`);
                out.push([el.innerText.trim().slice(0,24), +((Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05)).toFixed(2)]);
              }
              return out }""")
            low = [r for r in res if r[1] < 4.5]
            print("B12 contrast: checked", len(res), "labels; lowest", min(r[1] for r in res), "| under 4.5:", low)
            assert not low
            await c.close()
        except Exception:
            await fail(page); raise
        await b.close()
asyncio.run(main())
