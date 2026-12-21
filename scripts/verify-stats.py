"""Guest check of the Stats panel. Synthetic text and isolated browser profiles only; every outside request is blocked.
Time is driven by a fake clock, so seconds and the day boundary are exact."""
import asyncio, json, re, os, datetime
from zoneinfo import ZoneInfo
TZ=ZoneInfo('America/Chicago')
from playwright.async_api import async_playwright, expect
OUT='/tmp/browser/stats'; os.makedirs(OUT,exist_ok=True)
expect.set_options(timeout=10000)
URL='http://localhost:8080'
P=lambda i:f"Paragraph {i} is synthetic filler written only for testing the reader, with enough plain words to wrap across more than one line on a wide desktop screen."
W=len(P(1).split())  # 27 words, so 3.6 s on screen before it counts
LONG="\n\n".join(P(i) for i in range(1,31))
SHORT="\n\n".join(P(i) for i in range(1,3))
KEY='clearread-reading-stats'
FAKE_SPEECH="""(()=>{let cur=null;const fake={speaking:false,paused:false,pending:false,onvoiceschanged:null,getVoices:()=>[],
 speak(u){cur=u;fake.speaking=true;setTimeout(()=>u.onstart&&u.onstart({}),0)},pause(){fake.paused=true},resume(){fake.paused=false},
 cancel(){fake.speaking=false;cur=null},addEventListener(){},removeEventListener(){}};
 Object.defineProperty(window,'speechSynthesis',{value:fake,configurable:true});})();"""
async def ctx(b,width,when,seed=''):
    c=await b.new_context(viewport={'width':width,'height':1800},timezone_id='America/Chicago',has_touch=width<768)
    await c.add_init_script("if(location.origin==='http://localhost:8080'){%s;if(!localStorage.getItem('t-init')){localStorage.setItem('t-init','1');localStorage.setItem('clearread-onboarding-shown','true');localStorage.setItem('clearread-initial-setup-shown','true');%s}}"%(FAKE_SPEECH,seed))
    sent=[]
    async def route(r):
        # The preview's own reconnect check would reload the page when the fake clock jumps; hold it still.
        if r.request.url.endswith('/__ws'): return await r.abort()
        if r.request.url.startswith(URL): return await r.continue_()
        sent.append(r.request.url); await r.abort()
    await c.route('**/*',route)
    page=await c.new_page(); errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    await page.clock.install(time=when)
    await page.goto(URL,wait_until='domcontentloaded')
    await expect(page.get_by_role('heading',name='What would you like to read?',exact=True)).to_be_visible()
    await page.clock.pause_at(when+datetime.timedelta(seconds=5))
    return c,page,errors,sent
async def stats(page): return await page.evaluate("k=>JSON.parse(localStorage.getItem(k)||'null')",KEY)
async def tick(page,ms): await page.clock.run_for(ms)
async def open_stats(page):
    await page.get_by_role('button',name=re.compile('^Open tools')).click(); await tick(page,400)
    await page.get_by_role('tab',name='Stats',exact=True).click(); await tick(page,400)
    await expect(page.get_by_role('heading',name='Reading statistics',exact=True)).to_be_visible()
async def start(page,text):
    await page.get_by_label('Paste or type text').fill(text); await tick(page,600)
    await page.get_by_role('button',name='Start reading',exact=True).click(); await tick(page,300)
    await expect(page.locator('[data-paragraph-id]').first).to_be_visible()
async def gone(page,loc):
    # Closing animations end in real time, but the frame that removes the dialog runs on the fake clock.
    for _ in range(400):
        await tick(page,50)
        if await loc.count()==0: return
    raise AssertionError('still open')
tid=lambda page,t: page.get_by_test_id(t)
async def fail(page,tag):
    print('FAILED',tag); print(await page.locator('body').aria_snapshot()); await page.screenshot(path=f'{OUT}/{tag}-failure.png')

async def fresh(b):
    c,page,errors,sent=await ctx(b,1280,datetime.datetime(2026,12,20,10,0,0,tzinfo=TZ)); tag='fresh'
    try:
        await open_stats(page)
        await expect(page.get_by_text('Set Your Reading Goal')).to_have_count(0)
        await expect(page.get_by_text('No daily goal. A goal is optional.')).to_be_visible()
        await expect(page.get_by_role('heading',name='Today · Sun, Dec 20')).to_be_visible()
        await expect(page.get_by_role('heading',name='Last 7 days · Mon, Dec 14 to Sun, Dec 20')).to_be_visible()
        await expect(tid(page,'today-read')).to_have_text('0'); await expect(tid(page,'all-read')).to_have_text('0')
        await expect(tid(page,'all-time')).to_have_text('No time recorded'); await expect(tid(page,'today-time')).to_have_text('Not recorded')
        await expect(tid(page,'chart-read-summary')).to_have_text('Estimated words read: nothing recorded in the last 7 days.')
        await expect(tid(page,'chart-read').locator('li')).to_have_count(0)
        await expect(tid(page,'earlier')).to_have_count(0)
        await page.get_by_role('button',name='Set a goal').click(); await page.get_by_role('button',name='Cancel').click()
        assert await page.evaluate("localStorage.getItem('clearread-reading-goal')") is None
        print(tag,'check ok: fresh session shows true zeros, text instead of empty charts, readable dates, no goal demanded')
        # paste without reading
        await page.get_by_label('Paste or type text').fill(LONG); await tick(page,30000)
        s=await stats(page); assert 'encounteredWords' not in s and 'activeSeconds' not in s,s
        print(tag,'check ok: pasting and waiting 30 s on the start screen records no words and no time')
        await page.get_by_role('button',name='Start reading',exact=True).click(); await tick(page,300)
        await expect(page.locator('[data-paragraph-id]').first).to_be_visible(); await tick(page,1700)
        s=await stats(page); assert 'encounteredWords' not in s,s
        await expect(tid(page,'all-time')).to_have_text('Under 1 min')
        print(tag,'check ok: opening the text counts no words; 2 s of time shows as "Under 1 min"')
        # jump to the end, then resize
        await page.locator('[data-paragraph-id]').last.scroll_into_view_if_needed(); await tick(page,1000)
        await page.set_viewport_size({'width':1100,'height':1400}); await tick(page,1000)
        s=await stats(page); assert 'encounteredWords' not in s,s
        print(tag,'check ok: jumping to the end and resizing count no words by themselves')
        await tick(page,9000)
        s=await stats(page); n=s['encounteredWords']
        assert n in (W,2*W,3*W) and n==s['encounteredDaily']['2026-12-20'],s
        await expect(tid(page,'today-read')).to_have_text(str(n)); await expect(tid(page,'week-read')).to_have_text(str(n))
        await expect(tid(page,'chart-read').locator('li')).to_have_count(7)
        await expect(tid(page,'chart-read').locator('li').last).to_have_text(re.compile(rf'^Sun, Dec 20\s*{n}$'))
        await expect(tid(page,'chart-read').locator('li').first).to_contain_text('Not recorded')
        await expect(tid(page,'chart-read-summary')).to_contain_text(f'Estimated words read: {n} in total, on 1 of the last 7 days')
        print(tag,f'check ok: staying at the end counts only what stayed on screen ({n} of {30*W} words), shown without hover')
        # idle: nothing after a minute without input
        await tick(page,200000); s=await stats(page); idle_words,idle_time=s['encounteredWords'],s['activeSeconds']
        await tick(page,60000); s=await stats(page)
        assert s['encounteredWords']==idle_words and s['activeSeconds']==idle_time and idle_time<80,s
        assert idle_words<=16*W+3*W,s
        print(tag,f'check ok: counting stops after a minute without input ({idle_time} s, {idle_words} words)')
        await tid(page,'chart-read').screenshot(path=f'{OUT}/{tag}-chart.png')
        await page.screenshot(path=f'{OUT}/{tag}.png')
        assert not errors,errors; assert not sent,sent
    except Exception: await fail(page,tag); raise
    await c.close()

async def narration(b):
    c,page,errors,sent=await ctx(b,1280,datetime.datetime(2026,12,20,10,0,0,tzinfo=TZ)); tag='narration'
    try:
        await open_stats(page); await start(page,SHORT)
        box=page.locator('[data-narrating]')
        await page.get_by_role('button',name='Listen',exact=True).click(); await tick(page,300)
        await expect(box).to_have_attribute('data-narrating','true'); await tick(page,1500)
        s=await stats(page); assert 'encounteredWords' not in s,s
        print(tag,'check ok: 2 s of playback counts no words')
        await page.get_by_role('button',name='Pause',exact=True).click(); await tick(page,300)
        await expect(box).to_have_attribute('data-narrating','false')
        await tick(page,200000); s=await stats(page); paused=s['activeSeconds']
        assert paused<=4 and 'encounteredWords' not in s,s
        print(tag,f'check ok: while narration is paused neither time nor words are counted ({paused} s after 200 s paused)')
        await page.get_by_role('button',name='Resume listening',exact=True).click(); await tick(page,300)
        await expect(box).to_have_attribute('data-narrating','true')
        await tick(page,120000); s=await stats(page)
        assert s['activeSeconds']>=paused+115 and s['encounteredWords']==2*W,s
        await expect(tid(page,'all-time')).to_have_text('2 min')
        print(tag,'check ok: while narration speaks, time keeps running without input and each paragraph counts once')
        await page.get_by_role('button',name='Stop listening',exact=True).click(); await tick(page,500)
        await page.get_by_role('button',name='Listen',exact=True).click(); await tick(page,30000)
        s=await stats(page); assert s['encounteredWords']==2*W and s['encounteredDaily']['2026-12-20']==2*W,s
        print(tag,'check ok: replaying the same text adds no words')
        before=await stats(page)
        await page.reload(wait_until='domcontentloaded'); await page.get_by_role('button',name=re.compile('^Open tools')).wait_for(); await tick(page,1500); await expect(page.locator('[data-paragraph-id]').first).to_be_visible()
        await tick(page,30000); s=await stats(page)
        assert s['encounteredWords']==2*W and s['activeSeconds']>=before['activeSeconds'],s
        await open_stats(page); await expect(tid(page,'today-read')).to_have_text(str(2*W)); await expect(tid(page,'all-read')).to_have_text(str(2*W))
        print(tag,'check ok: after a reload the figures are kept and the same paragraphs are not counted again')
        assert not errors,errors; assert not sent,sent
    except Exception: await fail(page,tag); raise
    await c.close()

async def midnight(b):
    c,page,errors,sent=await ctx(b,1280,datetime.datetime(2026,12,20,23,59,48,tzinfo=TZ)); tag='midnight'
    try:
        await open_stats(page); await start(page,SHORT)   # the reader opens at about 23:59:55
        await tick(page,4500); s=await stats(page); assert s['encounteredDaily']=={'2026-12-20':W},s
        await tick(page,9000); s=await stats(page)
        assert s['encounteredDaily']=={'2026-12-20':W,'2026-12-21':W} and s['encounteredWords']==2*W,s
        await expect(page.get_by_role('heading',name='Today · Mon, Dec 21')).to_be_visible()
        await expect(tid(page,'today-read')).to_have_text(str(W)); await expect(tid(page,'week-read')).to_have_text(str(2*W)); await expect(tid(page,'all-read')).to_have_text(str(2*W))
        rows=tid(page,'chart-read').locator('li')
        await expect(rows.nth(5)).to_have_text(re.compile(rf'^Sun, Dec 20\s*{W}$')); await expect(rows.nth(6)).to_have_text(re.compile(rf'^Mon, Dec 21\s*{W}$'))
        print(tag,'check ok: across local midnight each paragraph lands on its own day and is counted once; Today, Last 7 days and All time agree')
        assert not errors,errors
    except Exception: await fail(page,tag); raise
    await c.close()

async def old(b,width):
    # 20:00 on Dec 20 in Chicago is already Dec 21 in UTC: the earlier version asked for "today" in UTC.
    seed={"totalWordsRead":288,"totalTimeMinutes":0,"totalWordsAdded":1,"dailyStats":[{"date":"2026-12-20","wordsRead":288,"timeSpentMinutes":0,"wordsAdded":1}],"sessionStartTime":None}
    js="localStorage.setItem('%s',%s);localStorage.setItem('clearread-reading-goal','500')"%(KEY,json.dumps(json.dumps(seed)))
    c,page,errors,sent=await ctx(b,width,datetime.datetime(2026,12,20,20,0,0,tzinfo=TZ),js); tag=f'old-{width}'
    try:
        utc_day=await page.evaluate("new Date().toISOString().split('T')[0]"); assert utc_day=='2026-12-21',utc_day
        await open_stats(page)
        await expect(tid(page,'goal-text')).to_have_text('Daily goal: 0 of 500 estimated words read today')
        await expect(tid(page,'earlier-loaded')).to_have_text('288'); await expect(tid(page,'earlier-time')).to_have_text('None stored')
        await expect(tid(page,'all-saved')).to_have_text('1'); await expect(tid(page,'all-time')).to_have_text('Not recorded')
        await expect(tid(page,'all-read')).to_have_text('0'); await expect(tid(page,'today-saved')).to_have_text('1')
        assert await stats(page)==seed, await stats(page)
        print(tag,'check ok: an old record loads unchanged and shows 0 of 500 today, 288 words loaded, no time stored, 1 saved, each with its period')
        over=await page.locator('#tool-panel').evaluate("e=>e.scrollWidth-e.clientWidth"); assert over<=0,over
        await page.locator('#tool-panel').screenshot(path=f'{OUT}/{tag}.png')
        # reset: cancel, then confirm
        await page.get_by_role('button',name='Reset statistics…').click(); await tick(page,400)
        dialog=page.get_by_role('alertdialog',name='Reset reading statistics?')
        await expect(dialog.get_by_test_id('reset-scope')).to_contain_text('Earlier records: 288 words loaded, with 1 daily entry')
        await expect(dialog).to_contain_text('It keeps your saved words and flashcards, saved readings, notes, settings and your daily goal of 500.')
        await dialog.get_by_role('button',name='Keep statistics').click(); await gone(page,dialog)
        assert await stats(page)==seed
        await expect(page.get_by_role('button',name='Reset statistics…')).to_be_focused()
        print(tag,'check ok: cancelling Reset changes nothing and returns focus')
        await page.get_by_role('button',name='Reset statistics…').click(); await tick(page,400)
        await dialog.get_by_role('button',name='Reset statistics',exact=True).click(); await gone(page,dialog)
        await expect(tid(page,'earlier')).to_have_count(0); await expect(tid(page,'all-saved')).to_have_text('0')
        s=await stats(page); assert s['totalWordsRead']==0 and s['dailyStats']==[],s
        assert await page.evaluate("localStorage.getItem('clearread-reading-goal')")=='500'
        print(tag,'check ok: confirmed Reset clears only the statistics; the goal stays')
        await page.get_by_role('button',name='Change goal').click(); await page.get_by_label('Daily goal, in estimated words read').fill('300')
        await page.get_by_role('button',name='Save goal').click()
        await expect(tid(page,'goal-text')).to_have_text('Daily goal: 0 of 300 estimated words read today')
        await page.get_by_role('button',name='Remove goal').click()
        await expect(page.get_by_text('No daily goal. A goal is optional.')).to_be_visible()
        assert await page.evaluate("localStorage.getItem('clearread-reading-goal')") is None
        print(tag,'check ok: the goal changes only when asked and can be removed')
        assert not errors,errors
    except Exception: await fail(page,tag); raise
    await c.close()

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(headless=True)
        await fresh(b); await narration(b); await midnight(b); await old(b,1280); await old(b,390)
        await b.close()
    print('ALL STATS CHECKS PASSED')
asyncio.run(main())
