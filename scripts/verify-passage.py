import asyncio, json, re
from pathlib import Path
from playwright.async_api import async_playwright, expect
OUT = Path("/tmp/browser/passage"); OUT.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=15000)
BASE = "http://localhost:8080"
LINK = BASE + "/read/empty-chair-en-v1?from=p2&to=p3"
P = lambda n: f'[data-paragraph-id="empty-chair-en-v1-p{n}"]'
DRAFT = "Alpha synthetic draft paragraph for passage tests."
SPY = """
window.__spoken = [];
const s = window.speechSynthesis;
if (s) { s.speak = (u) => { window.__spoken.push(u.text); }; }
window.__printed = 0; window.print = () => { window.__printed++; };
"""

async def top_offset(page, n):
    return await page.evaluate("""(sel) => { const el = document.querySelector(sel); const sc = el.closest('.h-full.overflow-y-auto');
      return Math.round(el.getBoundingClientRect().top - sc.getBoundingClientRect().top); }""", P(n))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)
        for width, height in [(390, 600), (1280, 1800)]:
            c = await b.new_context(viewport={"width": width, "height": height}, has_touch=width < 768)
            await c.add_init_script(SPY)
            external = []; hold = {"delay": 0}
            async def route(r):
                u = r.request.url
                if u.startswith(BASE): return await r.continue_()
                external.append(u)
                if "translate.googleapis.com" in u:
                    if hold["delay"]: await asyncio.sleep(hold["delay"])
                    try: return await r.fulfill(status=200, content_type="application/json", body=json.dumps([[["TRADUCCION SINTETICA", "x"]]]))
                    except Exception: return
                return await r.abort()
            await c.route("**/*", route); page = await c.new_page()
            page.on("pageerror", lambda e: print("PAGEERROR", e))
            chunks = page.locator(".reading-chunk")
            about = page.get_by_role("region", name="About this book")
            try:
                # 1 fresh browser lands on the passage, no walls
                await page.goto(LINK, wait_until="domcontentloaded")
                await expect(chunks).to_have_count(2)
                await expect(page.get_by_role("dialog")).to_have_count(0)
                ids = await page.locator("[data-paragraph-id]").evaluate_all("e=>e.map(x=>x.dataset.paragraphId)")
                assert ids == ["empty-chair-en-v1-p2", "empty-chair-en-v1-p3"], ids
                await expect(page.locator(P(2))).to_contain_text("Paragraph 2")
                await expect(page.locator(P(3))).to_contain_text("Paragraph 3")
                await expect(page.locator(P(2)).locator(".reading-chunk p").first).to_have_text("At first she cropped it out. By October, she was tired of fixing the same picture. “Who are you saving that seat for?” she asked.")
                await expect(about).to_contain_text("Clarity Reader demo")
                await expect(about).to_contain_text("Source: Clarity Reader (local sample)")
                await expect(page.get_by_role("region", name="Shared passage", exact=True)).to_contain_text("paragraphs 2 to 3 of 4")
                await expect(page.locator(P(2))).to_be_in_viewport()
                await expect(page.get_by_text("Sign in to", exact=False)).to_have_count(0)
                assert await page.evaluate("localStorage.getItem('clearread-initial-setup-shown')") is None
                await page.screenshot(path=str(OUT / f"landing-{width}.png"))
                await page.reload(wait_until="domcontentloaded")
                await expect(chunks).to_have_count(2); await expect(page.get_by_role("dialog")).to_have_count(0)
                print("1 ok landing + reload", width)

                # 2 narration covers the passage only
                await page.get_by_role("button", name="Listen").click()
                spoken = " ".join(await page.evaluate("window.__spoken"))
                if spoken:
                    assert "At first she cropped" in spoken and "timer" in spoken and "In November" not in spoken and "Every Thursday" not in spoken, spoken
                    print("2 ok narration text ends at paragraph 3")
                else:
                    print("2 NOT EXERCISED: no speech request reached the browser voice in this test browser")
                await page.keyboard.press("Escape")

                # 3 extra parameters never stay in the address
                await page.goto(LINK + "&note=secret&text=At+first", wait_until="domcontentloaded")
                await expect(chunks).to_have_count(2)
                await expect(page).to_have_url(LINK)
                print("3 ok extras stripped")

                # 4 continue / full text keeps the paragraph, numbers stay
                await page.get_by_role("button", name="Continue reading from paragraph 4").click()
                await expect(chunks).to_have_count(4)
                await expect(page.locator(P(4))).to_be_focused()
                await page.goto(LINK, wait_until="domcontentloaded")
                await page.get_by_role("button", name="See full text", exact=True).click()
                await expect(chunks).to_have_count(4)
                await expect(page.locator(P(2))).to_be_focused()
                await expect(page.locator(P(2))).to_be_in_viewport()
                print("4 ok full text, p2 offset", await top_offset(page, 2))

                # 5 find my place
                await page.get_by_role("button", name="Find my place", exact=True).click()
                box = page.get_by_label("A few words you remember from this text")
                panel = page.get_by_role("region", name="Find my place")
                await box.fill('EVERY   thursday,'); await box.press("Enter")
                await expect(panel.get_by_role("status")).to_contain_text("Found in 2 places")
                await expect(panel.get_by_role("button", name=re.compile("^Place"))).to_have_count(2)
                await box.fill("page 12"); await box.press("Enter")
                await expect(panel.get_by_role("status")).to_contain_text("Those words are not in this text. Try fewer words, or check that this is the same edition")
                await box.fill('"does THAT thing'); await box.press("Enter")
                await expect(panel.get_by_role("status")).to_have_text("Found in paragraph 3.")
                await expect(page.locator(P(3))).to_be_focused()
                stored = await page.evaluate("JSON.stringify({...localStorage,...sessionStorage})")
                assert "does THAT" not in stored and "thursday" not in stored.lower(), stored
                assert not external, external
                await page.screenshot(path=str(OUT / f"find-{width}.png"))
                await panel.get_by_role("button", name="Close").click()
                print("5 ok find my place")

                # 6 the paragraph stays put when layout changes
                if width >= 768: await page.set_viewport_size({"width": width, "height": 560})
                await page.locator(P(3)).evaluate("e=>e.scrollIntoView({block:'start'})")
                before = await top_offset(page, 3)
                await page.get_by_title("Increase font size").click(); await page.get_by_title("Increase font size").click()
                await expect(page.locator(P(3))).to_be_in_viewport()
                after_font = await top_offset(page, 3)
                await page.get_by_role("button", name="Dark theme").click()
                after_theme = await top_offset(page, 3)
                await page.set_viewport_size({"width": height, "height": width} if width < 768 else {"width": 1000, "height": 480})
                await expect(page.locator(P(3))).to_be_in_viewport()
                after_turn = await top_offset(page, 3)
                room = await page.evaluate("""(sel) => { const sc = document.querySelector(sel).closest('.h-full.overflow-y-auto'); return [Math.round(sc.scrollTop), sc.scrollHeight - sc.clientHeight, sc.clientHeight]; }""", P(3))
                print("6 scroll position, furthest possible, window height", room)
                await page.set_viewport_size({"width": width, "height": height})
                print("6 anchor offsets", before, after_font, after_theme, after_turn)
                assert abs(after_font - before) <= 2 and abs(after_theme - before) <= 2 and abs(after_turn - before) <= 2
                await page.get_by_role("button", name="Light theme").click()

                # 7 translation: labelled, asked for by the reader, and a late reply never lands
                await page.locator(P(2)).hover()
                await page.locator(P(2)).get_by_role("button", name="Translate", exact=True).click()
                await expect(page.locator(P(2))).to_contain_text("Machine translation you asked for. Not part of this edition.")
                await expect(page.locator(P(2))).to_contain_text("TRADUCCION SINTETICA")
                assert any("translate.googleapis.com" in u for u in external)
                hold["delay"] = 1.5
                await page.locator(P(3)).hover()
                async with page.expect_response(re.compile("translate.googleapis.com")):
                    await page.locator(P(3)).get_by_role("button", name="Translate", exact=True).click()
                    await about.get_by_role("button", name="Back to my text", exact=True).click()
                    await expect(page).to_have_url(BASE + "/")
                    await expect(chunks).to_have_count(0)
                    await page.go_back()
                    await expect(chunks).to_have_count(2)
                hold["delay"] = 0
                await expect(page.locator(P(3)).get_by_role("button", name="Translate", exact=True)).to_be_enabled()
                await expect(page.get_by_text("TRADUCCION SINTETICA")).to_have_count(0)
                print("7 ok translation label + stale reply dropped; back navigation reopened the passage")

                # 8 share passage
                await page.get_by_role("button", name="Share passage", exact=True).click()
                dlg = page.get_by_role("dialog", name="Share passage")
                await expect(dlg.get_by_label("Link")).to_have_value("https://clarityreader.app/read/empty-chair-en-v1?from=p2&to=p3")
                await expect(dlg.get_by_role("heading", name="Paragraphs 2 to 3 of The Empty Chair")).to_be_visible()
                await dlg.get_by_role("combobox", name="End paragraph").click()
                await page.get_by_role("option", name=re.compile(r"^1\. ")).click()
                await expect(dlg.get_by_role("alert")).to_contain_text("The end paragraph comes before the start")
                await expect(dlg.get_by_label("Link")).to_have_count(0)
                await dlg.get_by_role("combobox", name="End paragraph").click()
                await page.get_by_role("option", name=re.compile(r"^4\. ")).click()
                await expect(dlg.get_by_label("Link")).to_have_value("https://clarityreader.app/read/empty-chair-en-v1?from=p2&to=p4")
                await dlg.screenshot(path=str(OUT / f"share-{width}.png"))
                await dlg.get_by_role("button", name="Print these paragraphs").click()
                await page.wait_for_function("window.__printed === 1")
                await page.emulate_media(media="print")
                sheet = page.locator("[data-print-passage]")
                await expect(sheet).to_be_visible(); await expect(dlg).to_be_hidden()
                await expect(sheet).to_contain_text("Paragraphs 2 to 4 of 4")
                nums = await sheet.locator("li > span:first-child").all_inner_texts()
                assert nums == ["2.", "3.", "4."], nums
                assert "Every Thursday" not in await sheet.inner_text() and "TRADUCCION" not in await sheet.inner_text()
                await expect(page.get_by_role("banner")).to_be_hidden()
                await page.pdf(path=str(OUT / f"print-{width}.pdf"))
                await page.emulate_media(media="screen")
                await page.keyboard.press("Escape")
                print("8 ok share dialog + print copy")

                # 9 bad links explain themselves and open nothing
                for path, text in [
                    ("/read/empty-chair-en-v1?from=p3&to=p2", "ends before it starts"),
                    ("/read/empty-chair-en-v1?from=p9&to=p9", "names a paragraph that this edition does not have"),
                    ("/read/empty-chair-en-v2?from=p2&to=p3", "made for a different edition"),
                    ("/read/gutenberg-22440?from=p1", "may not show the text of this book"),
                    ("/read/no-such-book", "not in Clarity’s list"),
                ]:
                    await page.goto(BASE + path, wait_until="domcontentloaded")
                    alert = page.get_by_role("alert").filter(has_text="This passage can’t be opened")
                    await expect(alert).to_contain_text(text)
                    await expect(chunks).to_have_count(0); await expect(about).to_have_count(0)
                    await expect(page.get_by_role("dialog")).to_have_count(0)
                await page.screenshot(path=str(OUT / f"problem-{width}.png"))
                await page.goto(BASE + "/read/empty-chair-en-v2?from=p2&to=p3", wait_until="domcontentloaded")
                await page.get_by_role("button", name="Open “The Empty Chair” from the start").click()
                await expect(page).to_have_url(BASE + "/read/empty-chair-en-v1"); await expect(chunks).to_have_count(4)
                await page.go_back()
                await expect(page.get_by_role("alert").filter(has_text="different edition")).to_be_visible(); await expect(chunks).to_have_count(0)
                print("9 ok recovery messages + back")

                # 10 a link beats a remembered place; the place is offered, and can be forgotten
                await page.evaluate("""localStorage.setItem('clearread-book-place', '{"empty-chair-en-v1":"p3"}')""")
                await page.goto(LINK, wait_until="domcontentloaded")
                await expect(chunks).to_have_count(2)
                await expect(page.get_by_role("region", name="Remembered place")).to_have_count(0)
                assert await page.evaluate("localStorage.getItem('clearread-book-place')") == '{"empty-chair-en-v1":"p3"}'
                await page.goto(BASE + "/read/empty-chair-en-v1", wait_until="domcontentloaded")
                place = page.get_by_role("region", name="Remembered place")
                await expect(place).to_contain_text("Last time you stopped at paragraph 3. It is kept in this browser only.")
                await place.get_by_role("button", name="Go to paragraph 3").click()
                await expect(page.locator(P(3))).to_be_focused()
                await page.goto(BASE + "/read/empty-chair-en-v1", wait_until="domcontentloaded")
                await page.get_by_role("region", name="Remembered place").get_by_role("button", name="Forget my place").click()
                await expect(page.get_by_role("region", name="Remembered place")).to_have_count(0)
                assert await page.evaluate("localStorage.getItem('clearread-book-place')") is None
                print("10 ok link precedence, resume offer, forget")

                # 11 own text: find my place works, no share, draft survives a link visit
                await page.goto(BASE + "/", wait_until="domcontentloaded")
                d = page.get_by_role("dialog"); await expect(d).to_be_visible(); await page.keyboard.press("Escape"); await expect(d).to_be_hidden()
                if width < 768: await page.get_by_role("button", name="Expand sidebar").click()
                await page.get_by_role("textbox", name="Reading text").fill(DRAFT)
                await expect(chunks).to_have_count(1)
                if width < 768: await page.get_by_role("button", name="Collapse sidebar").click(force=True)
                await expect(page.get_by_role("button", name="Share passage")).to_have_count(0)
                await expect(page.get_by_role("button", name="Find my place", exact=True)).to_be_visible()
                await page.goto(LINK, wait_until="domcontentloaded"); await expect(chunks).to_have_count(2)
                await about.get_by_role("button", name="Back to my text", exact=True).click()
                await expect(page).to_have_url(BASE + "/"); await expect(chunks).to_have_count(1)
                await expect(chunks).to_contain_text(DRAFT)
                leaked = [u for u in external if "translate.googleapis.com" not in u and "fonts" not in u and "jsdelivr" not in u]
                print("11 ok own text; other outside requests:", leaked)

                # 12 a /read link ignores text= and url= and never touches the draft
                await page.evaluate("sessionStorage.setItem('clearread-draft', %s)" % json.dumps(DRAFT))
                hits = []
                page.on("request", lambda r: hits.append(r.url) if "extract-url" in r.url else None)
                await page.goto(LINK + "&text=INJECTED%20TEXT", wait_until="domcontentloaded")
                await expect(chunks).to_have_count(2)
                ids = await page.locator("[data-paragraph-id]").evaluate_all("e=>e.map(x=>x.dataset.paragraphId)")
                assert ids == ["empty-chair-en-v1-p2", "empty-chair-en-v1-p3"], ids
                assert await page.evaluate("sessionStorage.getItem('clearread-draft')") == DRAFT
                await page.goto(LINK + "&url=https%3A%2F%2Fexample.com%2Fpage", wait_until="domcontentloaded")
                await expect(chunks).to_have_count(2)
                assert await page.evaluate("sessionStorage.getItem('clearread-draft')") == DRAFT
                assert not hits, hits
                # the extension path still works on the front page
                await page.goto(BASE + "/?text=EXTENSION%20SELECTION", wait_until="domcontentloaded")
                await expect(chunks).to_contain_text("EXTENSION SELECTION")
                print("12 ok /read ignores text= and url=; front page still accepts them")

                # 13 an old jump does not steal focus back when the text changes
                two = DRAFT + "\n\n" + DRAFT.replace("Alpha", "Beta")
                await page.evaluate("sessionStorage.setItem('clearread-draft', %s)" % json.dumps(two))
                await page.goto(BASE + "/", wait_until="domcontentloaded")
                if await page.get_by_role("dialog").count():
                    await page.keyboard.press("Escape"); await expect(page.get_by_role("dialog")).to_have_count(0)
                await expect(chunks).to_have_count(2)
                await page.get_by_role("button", name="Find my place", exact=True).click()
                await page.get_by_label("A few words you remember from this text").fill("Beta synthetic")
                await page.get_by_role("button", name="Find", exact=True).click()
                await page.wait_for_function("document.activeElement && document.activeElement.hasAttribute('data-paragraph-id')")
                if width < 768: await page.get_by_role("button", name="Expand sidebar").click()
                box = page.get_by_role("textbox", name="Reading text")
                # typing into the first paragraph leaves the jumped-to paragraph untouched
                await box.fill("Extra words. " + two)
                await page.wait_for_timeout(900)
                active = await page.evaluate("document.activeElement ? document.activeElement.getAttribute('aria-label') : null")
                assert active == "Reading text", active
                print("13 ok an old jump does not steal focus while typing")

                print("doc width", await page.evaluate("document.documentElement.scrollWidth"), "PASS", width)
            except Exception:
                print("URL", page.url); print(await page.locator("body").aria_snapshot()); await page.screenshot(path=str(OUT / "failure.png")); raise
            await c.close()
        await b.close()
asyncio.run(main())
