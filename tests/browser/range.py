# The merge check (docs/hero-shooter-pivot.md Q45): title -> Training range -> a featured hero -> spawn -> fire at a
# dummy and see its health drop -> quit -> Caterpie -> hold F for a Breakthrough, in capture mode, with screenshots.
# Run by hand at merge time, not in `npm run check` (setup once: tools/README.md "Python checks"):
#   python3 -m venv .venv && .venv/bin/pip install -r tests/browser/requirements.txt
#   npx playwright install chromium         (only if the Chromium build is not downloaded yet)
#   .venv/bin/python -I tests/browser/range.py <path/to/index.html | http://host/path/> <outdir> [WxH] [--short]
# --short (task QM6, D75) stops before the first shot: the title, the hero pick, the start of a match, the spawn, the
# engines, the preparation and the map, no console error. It is for the page opened from the disk (gate range-3d); the
# complete play runs on the staged site (gate site-3d), and from the disk too when the way the page loads changed
# (docs/tasks/QM6.md "Record" has the table of all checks). The first line says which form ran.
# It checks the shipped page (task X1a): the 3D range on the whole 3D stack, and it asserts that Rapier and recast loaded
# at boot and the run uses them, that the run plays the generated range (`authored:range`, with colliders) and that the
# three.js scene draws it through its builders. (X1b-1: the page has no tile game, so the `--query` that opened it with
# `tiles=1` went.) An http(s) address is opened as it is (the staged site under a Pages-style subpath:
# tools/sitecheck.mjs).
# Exits 1 when a step fails, printing what it saw. Console errors and page errors are listed at the end and fail it too.
import sys, time, json, os
from playwright.sync_api import sync_playwright

SHORT = '--short' in sys.argv[1:]
argv = [a for a in sys.argv[1:] if a != '--short']
print('form: ' + ('short' if SHORT else 'complete'))
html, out = argv[0], argv[1]
page_url = html if html.startswith('http://') or html.startswith('https://') else 'file://' + os.path.abspath(html)
W, H = (int(x) for x in (argv[2] if len(argv) > 2 else '1280x720').split('x'))
os.makedirs(out, exist_ok=True)
BTN_BASIC, BTN_TOUCH = 16, 32  # src/sim/types.ts BTN
fails = []

def check(ok, what):
    print(('ok   ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': W, 'height': H})
    logs = []
    pg.on('console', lambda m: logs.append(f'{m.type}: {m.text}') if m.type == 'error' and 'GPU stall' not in m.text else None)
    pg.on('pageerror', lambda e: logs.append(f'PAGEERROR: {e}'))
    pg.goto(page_url + '?capture=1')
    for _ in range(120):
        if pg.evaluate("() => !!(window.pokewatch && document.querySelector('.title-actions'))"): break
        time.sleep(0.5)
    # capture mode: nothing steps on its own; advance(s, {frames: s * 60}) runs one tick per drawn frame (CLAUDE.md)
    # the page fetches a match's Pokémon art before the match starts (docs/ROADMAP.md "Item 3: A1 plan")
    settle = lambda: pg.wait_for_function("() => window.pokewatch && !window.pokewatch.loading", timeout=60000)
    # F282: one frame per advance call, then the browser's next animation frame, as a browser paces frames. A burst of
    # frames in one call returns before SwiftShader has drawn them, and the next screenshot waits for the whole backlog
    # (34-37 s under load after SM-D's preparation, against the screenshot's 30 s). The same ticks and draws as one call
    # of round(s * 60) frames: each frame steps s / n.
    adv = lambda s, inp=None: pg.evaluate("""async ([s, inp]) => { const pw = window.pokewatch, n = Math.round(s * 60);
      for (let k = 0; k < n; k++) { pw.advance(s / n, { frames: 1, input: inp || undefined }); await new Promise((r) => requestAnimationFrame(r)); } }""", [s, inp])
    # the crosshair on enemy i: a ray from 4.5 m behind the hero's chest through the enemy's centre, and the ground point
    # under it, as the browser sends them (src/main.ts sampleInput); held for `s` seconds with `btn` down; paced one
    # frame per animation frame, as adv is (F282)
    def fire_at(i, s, btn):
        pg.evaluate("""async ([i, s, btn]) => { const pw = window.pokewatch, n = Math.round(s * 60);
          for (let k = 0; k < n; k++) { const c = pw.ctx, P = c.player, E = c.enemies;
            const tx = E.x[i], ty = E.y[i] + E.tall[i] / 2, tz = E.z[i], ox = P.x, oy = P.y + 1.2, oz = P.z;
            let dx = tx - ox, dy = ty - oy, dz = tz - oz; const L = Math.hypot(dx, dy, dz); dx /= L; dy /= L; dz /= L;
            const aim = { ox: Math.fround(ox - dx * 4.5), oy: Math.fround(oy - dy * 4.5), oz: Math.fround(oz - dz * 4.5), dx: Math.fround(dx), dy: Math.fround(dy), dz: Math.fround(dz) };
            pw.advance(1 / 60, { frames: 1, input: { btn, aim, aimX: tx, aimZ: tz, aimDev: 'mouse' } });
            await new Promise((r) => requestAnimationFrame(r)); } }""", [i, s, btn])
    state = lambda: pg.evaluate("""() => { const c = window.pokewatch.ctx; if (!c) return null; const E = c.enemies, d = [];
      for (let i = 0; i < E.hi; i++) if (E.alive[i]) d.push({ i, id: c.speciesIndex[E.species[i]].id, hp: +E.hp[i].toFixed(1), max: +E.maxHp[i].toFixed(1), x: +E.x[i].toFixed(1), z: +E.z[i].toFixed(1) });
      return { state: c.state, t: +c.time.toFixed(2), species: c.player.species.id, hp: Math.round(c.player.hp), x: +c.player.x.toFixed(1), z: +c.player.z.toFixed(1), breakT: +(c.player.breakT ?? 0).toFixed(2), map: c.world.model.meta.id, enemies: d }; }""")

    # what must be loaded, used and drawn: read at the spawn in the short form, after the shots in the complete one
    def engines():
        # X1b-3: the flags went (every run carries its physics and navigation bridges): the engine lines read the bridges
        ph = pg.evaluate("() => { const c = window.pokewatch.ctx, B = c && c.physics; return { engine: B ? 'rapier' : null, boot: window.pokewatchPhysics || null, queries: B && B.physics ? B.physics.stats.queries : 0 }; }")
        print('physics', json.dumps(ph))
        check(ph['engine'] == 'rapier' and ph['boot'] is not None and ph['queries'] > 0, 'physics: the run asks Rapier (initialised at boot)')
        nv = pg.evaluate("() => { const c = window.pokewatch.ctx, B = c && c.nav; return { engine: B ? 'navmesh' : null, boot: window.pokewatchNav || null, builds: B ? B.builds : 0, polys: B && B.nav ? B.nav.graphs.map((g) => g.n) : [], answers: B ? B.answers : null }; }")
        print('nav', json.dumps(nv))
        check(nv['engine'] == 'navmesh' and nv['boot'] is not None and nv['builds'] == 1 and len(nv['polys']) == 3 and min(nv['polys']) > 0, 'nav: the run built its navmeshes on recast-navigation (initialised at boot)')
        sp = pg.evaluate("() => { const c = window.pokewatch.ctx; return { distance: c && c.rules.aim.distance.on, aim: c && c.aim.state, three: !!window.pokewatchThree, backend: window.pokewatchThree ? window.pokewatchThree.backend : null }; }")
        print('shipped', json.dumps(sp))
        check(sp['distance'] is True and sp['three'], 'shipped: the aim distance rule on, the three.js scene drawn')

    def prepared():
        # task SM-D (docs/RENDER3D.md "Preparing the pipelines"): the match started only after the scene had compiled its
        # pipelines, and the first shots, hits and effects compiled none of their own
        pr = pg.evaluate("() => { const r = window.pokewatchThree.report(); return { prepare: r.prepare, pipelines: r.pipelines }; }")
        print('prepare', json.dumps(pr), 'pipelines at spawn', p0)
        check(bool(pr['prepare']) and pr['prepare']['pipelines'] > 0, 'shipped: the scene was prepared before the match\'s first frame')
        return pr

    def drawn():
        # task G1b: the run plays the generated 3D range (rules.world.source 'mesh'), and the scene draws it through its
        # presentation record (the builders), front faces only
        mw = pg.evaluate("() => { const c = window.pokewatch.ctx, W = c && c.world, t = window.pokewatchThree ? window.pokewatchThree.report() : null; return { source: W && W.model ? 'mesh' : null, map: c && c.rules.world.map, model: W && W.model ? W.model.meta.source : null, colliders: W && W.model ? W.model.colliders.length : 0, scene: t && t.mesh ? { source: t.mesh.source, front: t.mesh.front, builders: Object.keys(t.mesh.builders || {}).length, triangles: t.world ? t.world.triangles : 0 } : null }; }")
        print('mesh', json.dumps(mw))
        check(mw['source'] == 'mesh' and mw['map'] == 'range' and mw['model'] == 'authored:range' and mw['colliders'] > 0, 'mesh: the run plays the generated 3D range')
        check(bool(mw['scene']) and mw['scene']['source'] == 'authored:range' and mw['scene']['front'] and mw['scene']['builders'] >= 10 and mw['scene']['triangles'] > 0, 'mesh: the scene draws the range through its builders, front faces only')

    def pick(hero):
        pg.locator('.mode', has_text='Training range').first.click()
        pg.locator('.title-actions button', has_text='Play').first.click()
        time.sleep(0.5)
        pg.locator(f'.mon.hero[aria-label^="{hero},"]').first.click()
        time.sleep(0.3)

    time.sleep(1)
    pg.screenshot(path=f'{out}/1-title.png')
    check(pg.locator('.tagline', has_text='A Pokémon hero shooter fan game').count() == 1, 'title: the hero-shooter tagline')
    check(pg.locator('.mode').count() == 1, 'title: one mode, the Training range')

    # a featured hero: Charmander
    pick('Charmander')
    pg.screenshot(path=f'{out}/2-hero-pick.png')
    check(pg.locator('.mon.hero.featured').count() >= 4, 'hero pick: the featured lines are listed first')
    pg.locator('.select-actions button', has_text='Start').first.click()
    time.sleep(0.5)
    settle()
    # task SM-D: the scene's pipelines when the match has drawn its first second (the preparation made them before it)
    pipes = lambda: pg.evaluate("() => window.pokewatchThree ? window.pokewatchThree.report().pipelines : null")
    adv(1.0)
    p0 = pipes()
    s0 = state()
    pg.screenshot(path=f'{out}/3-spawn.png')
    print('spawn', json.dumps({k: v for k, v in (s0 or {}).items() if k != 'enemies'}))
    check(bool(s0) and s0['state'] == 'play' and s0['species'] == 'charmander' and s0['map'] == 'range', 'spawn: Charmander playing on the range')
    # the Snorlax dummy (6 m right, 12 m out: a clear line; the Geodude dummy stands behind a cover rock)
    dummy = next((e for e in (s0 or {}).get('enemies', []) if e['id'] == 'snorlax'), None)
    check(dummy is not None, 'spawn: the Snorlax dummy stands on the firing field')

    if SHORT:
        engines()
        prepared()
        drawn()
    else:
        # fire: hold the primary for 3 s with the crosshair on the dummy
        for k in range(6):
            if dummy: fire_at(dummy['i'], 0.5, BTN_BASIC)
            if k == 1: pg.screenshot(path=f'{out}/4-firing.png')
        adv(0.3)
        s1 = state()
        d1 = next((e for e in s1['enemies'] if e['i'] == dummy['i']), None) if dummy else None
        pg.screenshot(path=f'{out}/5-dummy-hit.png')
        print('dummy before', json.dumps(dummy), 'after', json.dumps(d1))
        check(bool(d1) and d1['hp'] < d1['max'], 'fire: the dummy\'s health dropped')
        engines()
        pr = prepared()
        check(p0 is not None and pr['pipelines'] == p0, 'shipped: firing at the dummy made no new pipeline (no first-use compile)')
        drawn()

        # quit to the title, then Caterpie: hold F (Touch) for a Breakthrough into Metapod
        pg.evaluate("() => window.pokewatch.ui.hooks.quit()")
        time.sleep(0.5)
        pick('Caterpie')
        pg.locator('.select-actions button', has_text='Start').first.click()
        time.sleep(0.5)
        settle()
        adv(1.0)
        c0 = state()
        check(bool(c0) and c0['species'] == 'caterpie', 'Caterpie playing')
        adv(0.6, {'btn': BTN_TOUCH})
        c1 = state()
        pg.screenshot(path=f'{out}/6-breakthrough.png')
        print('holding F', json.dumps({k: v for k, v in (c1 or {}).items() if k != 'enemies'}))
        check(bool(c1) and c1['breakT'] > 0, 'hold F: the Breakthrough has started (breakT > 0)')
        adv(2.6)
        c2 = state()
        pg.screenshot(path=f'{out}/7-metapod.png')
        print('after', json.dumps({k: v for k, v in (c2 or {}).items() if k != 'enemies'}))
        check(bool(c2) and c2['species'] == 'metapod', 'Breakthrough: Caterpie became Metapod')

    print('\n'.join(logs[-30:]) or 'no console errors')
    if logs: fails.append(f'{len(logs)} console / page errors')
    b.close()

print('PASS' if not fails else 'FAILED: ' + '; '.join(fails))
sys.exit(1 if fails else 0)
