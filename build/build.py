import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'project')
LOGIC = open(os.path.join(HERE, 'logic.js')).read()

MONO = "font-family: 'JetBrains Mono', ui-monospace, monospace"
SERIF = "font-family: 'Spectral', Georgia, serif"
EYE = "font-size: 10px; letter-spacing: 0.18em; text-transform: uppercase; color: #a3a198"
BTN = "font-family: inherit; font-size: 11px; letter-spacing: 0.06em; padding: 0 16px; min-height: 44px; background: transparent; color: #f2f0e8; border: 1px solid #f2f0e8; cursor: pointer"
BTN_Q = "font-family: inherit; font-size: 11px; letter-spacing: 0.06em; padding: 0 14px; min-height: 44px; min-width: 44px; background: transparent; color: #f2f0e8; border: 1px solid #2c2b28; cursor: pointer"

HEAD = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>__TITLE__</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&family=Spectral:ital,wght@0,400;0,500;1,400&display=swap">
<style>
body{margin:0}
a{color:#f2f0e8}a:hover{color:#ff7a1a}
input[type=range]{accent-color:#f2f0e8;width:100%;height:44px;margin:0;background:transparent}
@keyframes beat{0%{transform:scale(1)}10%{transform:scale(1.16)}22%{transform:scale(1)}34%{transform:scale(1.07)}48%{transform:scale(1)}100%{transform:scale(1)}}
@keyframes ring{0%{transform:scale(1);opacity:.55}70%{transform:scale(1.9);opacity:0}100%{transform:scale(1.9);opacity:0}}
.beat{animation:beat var(--d) ease-out infinite}
.beat-ring{animation:ring var(--d) ease-out infinite}
@media (prefers-reduced-motion: reduce){.beat,.beat-ring{animation:none}}
</style>
</helmet>
'''

TAIL = '''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"span":{"editor":"enum","default":"night","options":["night","day"]},"palette":{"editor":"enum","default":"thermal","options":["thermal","aurora","mono"]},"bpm":{"editor":"range","default":62,"min":40,"max":140,"step":1,"unit":"bpm"},"$preview":{"width":1440,"height":__H__}}'>
__LOGIC__
</script>
</body>
</html>
'''

TOPBAR = f'''<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 0 24px; min-height: 56px; border-bottom: 1px solid #2c2b28">
<div style="font-weight: 700">ring <span style="font-weight: 400; color: #a3a198">/ nights</span></div>
__TABS__
<div style="margin-left: auto; display: flex; flex-wrap: wrap; align-items: center; gap: 16px; {EYE}">
<span>gen 3 · battery 74%</span>
<span>{{{{syncLabel}}}}</span>
<button onClick="{{{{ sync }}}}" style="{BTN_Q}">Sync now</button>
</div>
</div>
'''

LEGEND = f'''<div style="display: flex; flex-wrap: wrap; gap: 18px; padding: 12px 24px; border-top: 1px solid #2c2b28; font-size: 11px; color: #a3a198">
<div style="display: flex; align-items: center; gap: 7px"><span style="width: 10px; height: 10px; background: {{{{cA}}}}"></span>Awake</div>
<div style="display: flex; align-items: center; gap: 7px"><span style="width: 10px; height: 10px; background: {{{{cR}}}}"></span>REM</div>
<div style="display: flex; align-items: center; gap: 7px"><span style="width: 10px; height: 10px; background: {{{{cL}}}}"></span>Light</div>
<div style="display: flex; align-items: center; gap: 7px"><span style="width: 10px; height: 10px; background: {{{{cD}}}}"></span>Deep</div>
<span>line height is heart rate; colour is sleep stage</span>
<span style="margin-left: auto">sample data</span>
</div>
'''

AXIS = '''<div style="position: relative; height: 16px; font-size: 10px; color: #a3a198; letter-spacing: 0.06em">
<sc-for list="{{ axis }}" as="x" hint-placeholder-count="6">
<span style="position: absolute; left: {{ x.left }}">{{ x.label }}</span>
</sc-for>
</div>
'''

YAXIS = '''<div aria-hidden="true" style="position: absolute; left: {{selLeft}}; top: {{selTop}}; width: {{ridgeW}}; height: {{ridgeH}}; pointer-events: none">
<sc-for list="{{ ticks }}" as="k" hint-placeholder-count="3">
<div style="position: absolute; left: 0; right: 0; top: {{ k.top }}; border-top: 1px solid rgba(242, 240, 232, 0.16)"></div>
<span style="position: absolute; left: 100%; top: {{ k.top }}; margin: -7px 0 0 8px; font-size: 10px; color: #f2f0e8">{{ k.label }}</span>
</sc-for>
<span style="position: absolute; left: 100%; top: 0; margin-left: 8px; font-size: 10px; letter-spacing: 0.06em; color: #a3a198">bpm</span>
</div>
'''


def table(labels):
    if labels == 'buttons':
        lab = '''<sc-for list="{{ nights }}" as="n" hint-placeholder-count="14">
<button onClick="{{ n.pick }}" aria-label="{{ n.aria }}" style="position: absolute; left: -104px; top: {{ n.btnTop }}; width: 96px; height: 44px; padding: 0; text-align: left; font-family: inherit; font-size: 10px; letter-spacing: 0.06em; background: transparent; border: 0; cursor: pointer; color: {{ n.labelColor }}">{{ n.label }}</button>
</sc-for>
'''
    else:
        lab = '''<sc-for list="{{ nights }}" as="n" hint-placeholder-count="14">
<div style="position: absolute; left: -104px; top: {{ n.labelTop }}; width: 96px; font-size: 10px; letter-spacing: 0.06em; color: {{ n.labelColor }}">{{ n.label }}</div>
</sc-for>
'''
    return '''<div style="padding-left: 104px">
<div ref="{{ tableRef }}" onWheel="{{ onWheel }}" style="position: relative; height: {{tableH}}">
''' + lab + '''<sc-for list="{{ nights }}" as="n" hint-placeholder-count="14">
<div aria-hidden="true" style="position: absolute; left: {{ n.left }}; top: {{ n.top }}; width: {{ridgeW}}; height: {{ridgeH}}">
<div style="position: absolute; inset: 0; background: #0e0e0d; clip-path: {{ n.area }}; opacity: {{ n.occ }}"></div>
<div style="position: absolute; inset: 0; background: {{ n.grad }}; clip-path: {{ n.area }}; opacity: {{ n.fill }}"></div>
<div style="position: absolute; inset: 0; background: {{ n.grad }}; clip-path: {{ n.band }}; opacity: {{ n.lineOp }}"></div>
</div>
</sc-for>
''' + YAXIS + '''</div>
<div style="width: {{ridgeW}}; margin-top: 8px">
''' + AXIS + '''</div>
<div style="margin-top: 10px; font-size: 11px; color: #a3a198">Scroll over the wave to move through the nights.</div>
</div>
'''


SCRUB_NIGHTS = f'''<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px">
<button onClick="{{{{ prev }}}}" aria-label="Earlier night" style="{BTN_Q}">←</button>
<div style="flex: 999 1 200px; min-width: 0"><input type="range" min="0" max="{{{{ nMax }}}}" step="1" value="{{{{ selIdx }}}}" onChange="{{{{ setSel }}}}" aria-label="Scrub through the nights"></div>
<button onClick="{{{{ next }}}}" aria-label="Later night" style="{BTN_Q}">→</button>
</div>
'''

DETAIL = f'''<div style="display: flex; flex-direction: column; gap: 10px">
<div style="position: relative; height: 200px; border-bottom: 1px solid #2c2b28">
<sc-for list="{{{{ ticks }}}}" as="k" hint-placeholder-count="3">
<div aria-hidden="true" style="position: absolute; left: 0; right: 0; top: {{{{ k.top }}}}; border-top: 1px solid #1f1e1c"></div>
<span style="position: absolute; left: 0; top: {{{{ k.top }}}}; font-size: 10px; color: #a3a198; padding-top: 3px">{{{{ k.label }}}} bpm</span>
</sc-for>
<div aria-hidden="true" style="position: absolute; inset: 0; background: {{{{selGrad}}}}; clip-path: {{{{selArea}}}}; opacity: 0.22"></div>
<div role="img" aria-label="Heart rate through the night, coloured by sleep stage" style="position: absolute; inset: 0; background: {{{{selGrad}}}}; clip-path: {{{{selDet}}}}"></div>
<div aria-hidden="true" style="position: absolute; top: 0; bottom: 0; left: {{{{curLeft}}}}; width: 1px; background: #f2f0e8"></div>
</div>
<div aria-hidden="true" style="display: flex; height: 56px; align-items: flex-start">
<sc-for list="{{{{ segs }}}}" as="s" hint-placeholder-count="12">
<div style="flex-grow: {{{{ s.grow }}}}; flex-basis: 0; height: {{{{ s.h }}}}; margin-top: {{{{ s.top }}}}; background: {{{{ s.bg }}}}"></div>
</sc-for>
</div>
{AXIS}<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px">
<div style="flex: 999 1 260px; min-width: 0"><input type="range" min="0" max="{{{{ tMax }}}}" step="1" value="{{{{ t }}}}" onChange="{{{{ setT }}}}" aria-label="Scrub through this night"></div>
<div style="flex: 0 0 auto; font-size: 12px"><span style="color: #a3a198">at</span> {{{{curTime}}}} · {{{{curStage}}}} · {{{{curHr}}}}</div>
</div>
</div>
'''


def stat(label, hole):
    return f'<div style="display: flex; justify-content: space-between; gap: 16px; padding: 10px 0; border-bottom: 1px solid #2c2b28"><span style="color: #a3a198">{label}</span><span>{{{{{hole}}}}}</span></div>\n'


STATS = ('<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); column-gap: 32px">\n'
         + stat('in bed', 'selBedWake') + stat('deep', 'selDeep') + stat('rem', 'selRem') + stat('light', 'selLight')
         + stat('awake', 'selAwake') + stat('heart rate asleep', 'selRange') + stat('hrv', 'selHrv') + '</div>\n')

HEART = f'''<div style="display: flex; flex-direction: column; gap: 16px">
<div style="{EYE}">live heart</div>
<sc-if value="{{{{ heartOff }}}}" hint-placeholder-val="{{{{ true }}}}">
<div style="display: flex; flex-direction: column; gap: 16px; align-items: flex-start">
<div style="{SERIF}; font-size: 26px; line-height: 1.2">Off.</div>
<div style="color: #a3a198; line-height: 1.6; max-width: 320px">Starting it connects to the ring and reads your pulse for two minutes, then stops by itself.</div>
<button onClick="{{{{ startHeart }}}}" style="{BTN}">Start live heart</button>
</div>
</sc-if>
<sc-if value="{{{{ heartOn }}}}" hint-placeholder-val="{{{{ false }}}}">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 24px">
<div style="position: relative; width: 120px; height: 120px; --d: {{{{beatDur}}}}">
<div class="beat-ring" aria-hidden="true" style="position: absolute; inset: 22px; border-radius: 50%; border: 1px solid #ff7a1a"></div>
<div class="beat" aria-hidden="true" style="position: absolute; inset: 22px; border-radius: 50%; border: 1px solid #f2f0e8; display: flex; align-items: center; justify-content: center"><div style="width: 10px; height: 10px; border-radius: 50%; background: #ff7a1a"></div></div>
</div>
<div style="display: flex; flex-direction: column; gap: 8px; align-items: flex-start">
<div style="font-size: 64px; font-weight: 500; letter-spacing: -0.04em; line-height: 0.9">{{{{bpm}}}}</div>
<div style="{EYE}">bpm · {{{{ibi}}}} ms · stops in {{{{leftLabel}}}}</div>
<button onClick="{{{{ stopHeart }}}}" style="{BTN_Q}">Stop</button>
</div>
</div>
</sc-if>
</div>
'''

TODAY = f'''<div style="display: flex; flex-direction: column; gap: 16px">
<div style="{EYE}">today so far</div>
<div style="{SERIF}; font-size: 26px; line-height: 1.2">About 5,300 steps.</div>
<div style="color: #a3a198; line-height: 1.6; max-width: 320px">Estimated from how active you were, not counted. 38 minutes of moderate movement as of the last sync.</div>
</div>
'''

GLYPHS = f'''<sc-for list="{{{{ nights }}}}" as="n" hint-placeholder-count="14">
<button onClick="{{{{ n.pick }}}}" aria-label="{{{{ n.aria }}}}" style="display: flex; flex-direction: column; gap: 8px; padding: 12px; min-height: 44px; text-align: left; font-family: inherit; font-size: 10px; letter-spacing: 0.06em; color: #f2f0e8; background: transparent; border: 1px solid {{{{ n.tileBorder }}}}; cursor: pointer">
<span aria-hidden="true" style="display: block; height: __GH__px; background: {{{{ n.grad }}}}; clip-path: {{{{ n.gly }}}}"></span>
<span style="display: flex; justify-content: space-between; gap: 6px"><span>{{{{ n.label }}}}</span><span style="color: #a3a198">{{{{ n.asleep }}}}</span></span>
</button>
</sc-for>
'''


def trend(title, key, note):
    return f'''<div style="display: flex; flex-direction: column; gap: 12px">
<div style="{EYE}">{title}</div>
<div aria-hidden="true" style="display: flex; align-items: flex-end; gap: 4px; height: 72px; border-bottom: 1px solid #2c2b28">
<sc-for list="{{{{ nights }}}}" as="n" hint-placeholder-count="14">
<div style="flex: 1 1 0; height: {{{{ n.{key} }}}}; background: {{{{ n.barBg }}}}"></div>
</sc-for>
</div>
<div style="color: #a3a198">{note}</div>
</div>
'''


ROOT = f"background: #0e0e0d; color: #f2f0e8; {MONO}; font-size: 12px; display: flex; flex-direction: column"

# ---- 1 · Long page ----
LONG = f'''<div style="min-height: 1880px; {ROOT}">
{TOPBAR.replace('__TABS__', '')}
<div style="width: 100%; max-width: 1360px; margin: 0 auto; box-sizing: border-box; padding: 56px 40px 64px; display: flex; flex-direction: column; gap: 64px">
<div style="display: flex; flex-wrap: wrap; gap: 48px; align-items: flex-end">
<div style="flex: 1 1 320px; display: flex; flex-direction: column; gap: 18px">
<div style="{EYE}">night of {{{{selLabel}}}}</div>
<h1 style="margin: 0; {SERIF}; font-size: 84px; font-weight: 500; letter-spacing: -0.02em; line-height: 0.98">{{{{selAsleep}}}}</h1>
<p style="margin: 0; {SERIF}; font-size: 22px; line-height: 1.4; color: #c9c6ba">{{{{selLine}}}}</p>
<div style="color: #a3a198">{{{{selBedWake}}}}</div>
</div>
<div style="flex: 999 1 620px; min-width: 0; display: flex; flex-direction: column; gap: 18px">
{table('text')}{SCRUB_NIGHTS}</div>
</div>
<div style="display: flex; flex-direction: column; gap: 24px">
<div style="{EYE}">this night, minute by minute</div>
{DETAIL}{STATS}</div>
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 48px; border-top: 1px solid #2c2b28; padding-top: 40px">
{HEART}{TODAY}</div>
<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 48px; border-top: 1px solid #2c2b28; padding-top: 40px">
{trend('lowest heart rate · 14 nights', 'barH', 'The white bar is the night you have open.')}{trend('hrv · 14 nights', 'hrvH', 'Higher usually means better recovered.')}</div>
</div>
<div style="margin-top: auto">{LEGEND}</div>
</div>
'''

# ---- 2 · Split: wavetable navigator + night ----
SPLIT = f'''<div style="min-height: 1080px; {ROOT}">
{TOPBAR.replace('__TABS__', '')}
<div style="flex: 1; display: flex; flex-wrap: wrap">
<div style="flex: 1 1 620px; min-width: 0; box-sizing: border-box; padding: 32px 28px 28px 24px; border-right: 1px solid #2c2b28; display: flex; flex-direction: column; gap: 18px">
<div style="{EYE}">14 nights · pick one</div>
{table('buttons')}{SCRUB_NIGHTS}</div>
<div style="flex: 999 1 560px; min-width: 0; box-sizing: border-box; padding: 32px 40px 36px; display: flex; flex-direction: column; gap: 28px">
<div style="display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px 32px">
<div style="display: flex; flex-direction: column; gap: 12px">
<div style="{EYE}">night of {{{{selLabel}}}}</div>
<h1 style="margin: 0; {SERIF}; font-size: 64px; font-weight: 500; letter-spacing: -0.02em; line-height: 0.98">{{{{selAsleep}}}}</h1>
</div>
<p style="margin: 0 0 6px; {SERIF}; font-size: 20px; line-height: 1.4; color: #c9c6ba">{{{{selLine}}}}</p>
</div>
{DETAIL}{STATS}<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 40px; padding-top: 12px">
{HEART}{TODAY}</div>
</div>
</div>
{LEGEND}</div>
'''

# ---- 3 · Stage ----
TABS = f'''<div style="display: flex; gap: 8px">
<button onClick="{{{{ showNights }}}}" style="{BTN_Q}; border-color: {{{{tabNights}}}}">Nights</button>
<button onClick="{{{{ showHeart }}}}" style="{BTN_Q}; border-color: {{{{tabHeart}}}}">Heart</button>
</div>'''

STAGE = f'''<div style="min-height: 960px; {ROOT}">
{TOPBAR.replace('__TABS__', TABS)}
<sc-if value="{{{{ viewNights }}}}" hint-placeholder-val="{{{{ true }}}}">
<div style="flex: 1; display: flex; flex-direction: column; gap: 28px; box-sizing: border-box; padding: 36px 32px 28px">
{table('text')}<div style="display: flex; flex-wrap: wrap; align-items: flex-end; gap: 16px 48px">
<div style="flex: 1 1 360px; display: flex; flex-direction: column; gap: 10px">
<div style="{EYE}">night of {{{{selLabel}}}} · {{{{selBedWake}}}}</div>
<h1 style="margin: 0; {SERIF}; font-size: 96px; font-weight: 500; letter-spacing: -0.02em; line-height: 0.95">{{{{selAsleep}}}}</h1>
<p style="margin: 0; {SERIF}; font-size: 22px; line-height: 1.4; color: #c9c6ba">{{{{selLine}}}}</p>
</div>
<div style="flex: 0 1 300px; display: flex; flex-direction: column">
{stat('deep', 'selDeep')}{stat('rem', 'selRem')}{stat('heart rate asleep', 'selRange')}</div>
</div>
</div>
</sc-if>
<sc-if value="{{{{ viewHeart }}}}" hint-placeholder-val="{{{{ false }}}}">
<div style="flex: 1; display: flex; align-items: center; justify-content: center; padding: 64px 32px">
{HEART}</div>
</sc-if>
{LEGEND}</div>
'''

CFGS = {
    'DeskLong.dc.html': ('Desktop 1: long page', LONG, 1880, '{ H: 440, rh: 130, dx: 10, w: 84 }'),
    'DeskSplit.dc.html': ('Desktop 2: nights beside the night', SPLIT, 1080, '{ H: 700, rh: 110, dx: 6, w: 84 }'),
    'DeskStage.dc.html': ('Desktop 3: stage', STAGE, 960, '{ H: 470, rh: 170, dx: 12, w: 82 }'),
}
for name, (title, body, h, cfg) in CFGS.items():
    src = HEAD.replace('__TITLE__', title) + body + TAIL.replace('__H__', str(h)).replace('__LOGIC__', LOGIC.replace('__CFG__', cfg).rstrip())
    assert '__' not in src.replace('__proto__', ''), name
    open(os.path.join(OUT, name), 'w').write(src)
    print(name, len(src))
