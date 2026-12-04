#!/usr/bin/env python3
"""Guards run before every push: `python3 tools/guards.py` (exit 1 = do not push).

1. Size guard (tools/size_guard.py): a big file does not grow, a new file stays under the limit.
2. Deleted stays deleted: each entry says what was removed and why, so a copy from an old
   branch is caught.
3. The front end still parses (node --check), when node is available.
4. Characterization tests of web/grid.js (tools/grid_test.js).
5. Browser regressions (tools/ui_regress.js, mocked API), when playwright is available.
6. The Edge Function (tools/api_test.js): parses, constant-time passwords, teacher only reaches
   login/submit, POST only (no feed).
7. The timetable platform (web/timetable/): every file parses, tt-vocab.js is what tools/tt_vocab.js
   makes from the engine, tools/tt_test.js passes (model, generation, evaluation, swaps, round trip),
   tools/tt_ui_test.js (browser: demo, generation, swap and undo, print, Excel round trip).
   tools/tt_wiz_test.js (browser: the step-by-step wizard from an empty page to a generated timetable),
   and tools/tt_schools_test.js (browser: «المدارس», each school's last 3 timetables, one import for every format).
"""
import os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
fails = []


def read(rel):
    with open(os.path.join(ROOT, rel), encoding='utf-8') as f:
        return f.read()


# 1. Size guard
r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'size_guard.py')], cwd=ROOT)
if r.returncode:
    fails.append('size guard failed (see above)')

# 2. Deleted stays deleted
# 2026-10-14 cleanup: the sheet-row table of a constraint had no caller since the details
# screen dropped it.
if re.search(r'function sheetRow\b', read('web/app.js')):
    fails.append('⛔ sheetRow came back in web/app.js — removed 2026-10-14, nothing called it')
if 'table.sr' in read('web/legacy.html'):
    fails.append('⛔ the table.sr style came back in web/legacy.html — removed 2026-10-14 with sheetRow')
# 2026-10-14 cleanup: the first Apps Script version (CLAUDE.md: «قديم غير مستعمل»).
for old in ('Code.gs', 'Index.html'):
    if os.path.exists(os.path.join(ROOT, old)):
        fails.append('⛔ ' + old + ' came back — the old Apps Script version was removed 2026-10-14 (unused)')

# 2026-12-03 consolidation: the timetable's steps are the sidebar, so the separate home page and the
# duplicate tabs (subjects, reports, out) were merged into their steps.
if os.path.exists(os.path.join(ROOT, 'web', 'timetable', 'tt-home.js')):
    fails.append('⛔ web/timetable/tt-home.js came back — merged into the steps 2026-12-03 (no separate home page)')
for dup in ("U.addTab('reports'", "U.addTab('out'", "U.addTab('subjects'", "U.addTab('home'", "U.addTab('wiz'"):
    for js in os.listdir(os.path.join(ROOT, 'web', 'timetable')):
        if js.endswith('.js') and dup in read('web/timetable/' + js):
            fails.append('⛔ ' + dup + ' came back in web/timetable/' + js + ' — a duplicate of a step, merged 2026-12-03')

# 3. Syntax
if shutil.which('node'):
    for js in ('web/app.js', 'web/grid.js'):
        r = subprocess.run(['node', '--check', os.path.join(ROOT, js)], capture_output=True, text=True)
        if r.returncode:
            fails.append(js + ' does not parse: ' + r.stderr.strip()[:300])

# 4. grid.js characterization
if shutil.which('node'):
    r = subprocess.run(['node', os.path.join(ROOT, 'tools', 'grid_test.js')], capture_output=True, text=True)
    print(r.stdout.strip())
    if r.returncode:
        fails.append('tools/grid_test.js failed (see above)')

# 5. Browser regressions of the 2026-10-14 review (skipped without playwright: exit 2)
if shutil.which('node'):
    env = dict(os.environ)
    env.setdefault('NODE_PATH', '/opt/node-tools/node_modules')
    r = subprocess.run(['node', os.path.join(ROOT, 'tools', 'ui_regress.js')], capture_output=True, text=True, env=env, timeout=600)
    out = '\n'.join(l for l in r.stdout.splitlines() if l.startswith(('ok', 'FAIL', 'ui_regress')))
    print(out)
    if r.returncode == 1:
        fails.append('browser regressions failed (tools/ui_regress.js, see above)')

# 6. Edge Function checks (skipped without typescript: exit 2)
if shutil.which('node'):
    r = subprocess.run(['node', os.path.join(ROOT, 'tools', 'api_test.js')], capture_output=True, text=True)
    print(r.stdout.strip())
    if r.returncode == 1:
        fails.append('tools/api_test.js failed (see above)')

# 7. The timetable platform
if shutil.which('node'):
    tt = os.path.join(ROOT, 'web', 'timetable')
    for js in sorted(os.listdir(tt)):
        if js.endswith('.js'):
            r = subprocess.run(['node', '--check', os.path.join(tt, js)], capture_output=True, text=True)
            if r.returncode:
                fails.append('web/timetable/' + js + ' does not parse: ' + r.stderr.strip()[:300])
    r = subprocess.run(['node', os.path.join(ROOT, 'tools', 'tt_vocab.js'), '--check'], capture_output=True, text=True)
    if r.returncode:
        fails.append('web/timetable/tt-vocab.js is stale: run node tools/tt_vocab.js (' + (r.stdout + r.stderr).strip()[:200] + ')')
    r = subprocess.run(['node', os.path.join(ROOT, 'tools', 'tt_test.js')], capture_output=True, text=True, timeout=600)
    print('\n'.join(l for l in r.stdout.splitlines() if l.startswith(('ok', 'FAIL', 'tt_test'))))
    if r.returncode:
        fails.append('tools/tt_test.js failed (see above)')
    env = dict(os.environ); env.setdefault('NODE_PATH', '/opt/node-tools/node_modules')
    r = subprocess.run(['node', os.path.join(ROOT, 'tools', 'tt_ui_test.js')], capture_output=True, text=True, env=env, timeout=600)
    print('\n'.join(l for l in r.stdout.splitlines() if l.startswith(('ok', 'FAIL', 'tt_ui_test'))))
    if r.returncode == 1:
        fails.append('tools/tt_ui_test.js failed (see above)')
    r = subprocess.run(['node', os.path.join(ROOT, 'tools', 'tt_wiz_test.js')], capture_output=True, text=True, env=env, timeout=600)
    print('\n'.join(l for l in r.stdout.splitlines() if l.startswith(('ok', 'FAIL', 'tt_wiz_test'))))
    if r.returncode == 1:
        fails.append('tools/tt_wiz_test.js failed (see above)')
    r = subprocess.run(['node', os.path.join(ROOT, 'tools', 'tt_schools_test.js')], capture_output=True, text=True, env=env, timeout=600)
    print('\n'.join(l for l in r.stdout.splitlines() if l.startswith(('ok', 'FAIL', 'tt_schools_test'))))
    if r.returncode == 1:
        fails.append('tools/tt_schools_test.js failed (see above)')

if fails:
    print('\n'.join(fails))
    sys.exit(1)
print('guards: all pass')
