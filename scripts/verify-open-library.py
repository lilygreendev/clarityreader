"""Open Library search inside Clarity: the deliberate button, the results, and the failure words.
Synthetic queries only. The real server function is used for two searches; the rest are stubbed."""
import asyncio, re
from pathlib import Path
from playwright.async_api import async_playwright, expect

OUT = Path("/tmp/browser/openlibrary"); OUT.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=20000)
BASE = 'http://localhost:8080'

BUSY_TEXT = 'Only one Open Library search runs at a time for everyone using Clarity. Try again in a moment.'
REJECTED_TEXT = 'That search looks like a passage, file name or link, so it will not be sent.'
UNAVAILABLE_TEXT = 'Open Library could not be reached. Try again in a moment.'
EXPLAINED = 'to Clarity’s own server, which then asks Open Library'


async def session(b, width, height, handler):
    """Open the finder with the server function routed through `handler`."""
    c = await b.new_context(viewport={'width': width, 'height': height}, has_touch=width < 768)
    log = {'function': [], 'external': []}

    async def route(r):
        u = r.request.url
        if '/functions/v1/open-library-search' in u:
            log['function'].append(u)
            return await handler(r)
        if not u.startswith(BASE):
            if 'fonts.g' not in u:
                log['external'].append(u)
            return await r.abort()
        await r.continue_()

    await c.route('**/*', route)
    page = await c.new_page()
    page.on('pageerror', lambda e: print('PAGEERROR', e))
    await page.goto(BASE, wait_until='domcontentloaded')
    d = page.get_by_role('dialog')
    await expect(d).to_be_visible()
    await page.keyboard.press('Escape')
    await expect(d).to_be_hidden()
    if width < 768:
        await page.get_by_role('button', name='Expand sidebar').click()
    await page.get_by_role('button', name='Find a book', exact=True).click()
    dlg = page.get_by_role('dialog', name='Find a book')
    await expect(dlg).to_be_visible()
    return c, page, dlg, log


def block(dlg):
    return dlg.locator('[data-open-library]')


async def check_cards(dlg, at_least):
    """Every result is a pointer to openlibrary.org, and none of them offers to open in Clarity."""
    cards = dlg.get_by_role('list', name='Open Library titles').get_by_role('listitem')
    await expect(cards.first).to_be_visible(timeout=20000)
    n = await cards.count()
    assert n >= at_least, n
    for i in range(n):
        card = cards.nth(i)
        href = await card.get_by_role('link', name=re.compile(r'^View at Open Library')).get_attribute('href')
        assert href.startswith('https://openlibrary.org/works/'), href
        assert await card.get_by_role('button', name=re.compile('Read in Clarity')).count() == 0
    assert await dlg.get_by_role('button', name='Search Open Library', exact=True).count() == 1


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)

        # 1. The real path: the button is a deliberate action, and results are links only.
        async def passthrough(r): return await r.continue_()
        c, page, dlg, log = await session(b, 390, 844, passthrough)
        try:
            search = dlg.get_by_role('searchbox', name='Title, author or ISBN')
            button = dlg.get_by_role('button', name='Search Open Library', exact=True)
            await expect(button).to_be_visible()
            await expect(block(dlg)).to_contain_text(EXPLAINED)
            # nothing leaves the device while typing
            seen = []
            page.on('request', lambda r: seen.append(r.url))
            await search.press_sequentially('moby dick', delay=20)
            assert seen == [], seen
            assert log['function'] == [], log['function']
            await button.click()
            await check_cards(dlg, 1)
            assert len(log['function']) == 1, log['function']
            assert not log['external'], log['external']
            await page.screenshot(path=str(OUT / '1_phone_real.png'))
            print('PASS real search on a phone')
        except Exception:
            print(await page.locator('body').aria_snapshot())
            raise
        await c.close()
        await asyncio.sleep(1.5)

        # 2. A busy answer says the shared limit was reached, and Try again works.
        state = {'mode': 'busy'}

        async def busy_then_ok(r):
            if state['mode'] == 'busy':
                return await r.fulfill(status=429, content_type='application/json', body='{"error":"busy"}')
            return await r.fulfill(status=200, content_type='application/json', body=(
                '{"results":[{"provider":"Open Library","providerId":"/works/OL26158026W",'
                '"title":"Moby Dick","authors":"Herman Melville","firstPublishYear":1947,"languages":["eng"]}],'
                '"total":1,"page":1}'))

        c, page, dlg, log = await session(b, 390, 844, busy_then_ok)
        try:
            await dlg.get_by_role('searchbox', name='Title, author or ISBN').fill('moby dick')
            await dlg.get_by_role('button', name='Search Open Library', exact=True).click()
            await expect(block(dlg)).to_contain_text(BUSY_TEXT)
            await page.screenshot(path=str(OUT / '2_phone_busy.png'))
            state['mode'] = 'ok'
            await block(dlg).get_by_role('button', name='Try again').click()
            await check_cards(dlg, 1)
            assert len(log['function']) == 2, log['function']
            print('PASS busy message with a working Try again')
        except Exception:
            print(await page.locator('body').aria_snapshot())
            raise
        await c.close()

        # 3. A passage is refused on the device: no request at all.
        async def empty(r):
            return await r.fulfill(status=200, content_type='application/json', body='{"results":[],"total":0,"page":1}')

        c, page, dlg, log = await session(b, 390, 844, empty)
        try:
            await dlg.get_by_role('searchbox', name='Title, author or ISBN').fill(
                'Call me Ishmael. Some years ago — never mind how long precisely — having little or no money in my purse, and nothing particular to interest me on shore.')
            await dlg.get_by_role('button', name='Search Open Library', exact=True).click()
            await expect(block(dlg)).to_contain_text(REJECTED_TEXT)
            assert log['function'] == [], log['function']
            print('PASS passage-like query is refused without a request')
        except Exception:
            print(await page.locator('body').aria_snapshot())
            raise
        await c.close()

        # 4. An unreachable source says so plainly.
        async def down(r):
            return await r.fulfill(status=502, content_type='application/json', body='{"error":"unavailable"}')

        c, page, dlg, log = await session(b, 390, 844, down)
        try:
            await dlg.get_by_role('searchbox', name='Title, author or ISBN').fill('moby dick')
            await dlg.get_by_role('button', name='Search Open Library', exact=True).click()
            await expect(block(dlg)).to_contain_text(UNAVAILABLE_TEXT)
            print('PASS unreachable source message')
        except Exception:
            print(await page.locator('body').aria_snapshot())
            raise
        await c.close()
        await asyncio.sleep(1.5)

        # 5. The real path again, on a desktop window.
        c, page, dlg, log = await session(b, 1280, 1800, passthrough)
        try:
            await dlg.get_by_role('searchbox', name='Title, author or ISBN').fill('pride and prejudice')
            await dlg.get_by_role('button', name='Search Open Library', exact=True).click()
            await check_cards(dlg, 1)
            assert len(log['function']) == 1, log['function']
            assert not log['external'], log['external']
            await page.screenshot(path=str(OUT / '3_desktop_real.png'))
            print('PASS real search on a desktop')
        except Exception:
            print(await page.locator('body').aria_snapshot())
            raise
        await c.close()

        await b.close()


asyncio.run(main())
