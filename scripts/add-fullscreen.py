#!/usr/bin/env python3
"""Adds a Fullscreen button (and the F key) to every lesson in public/lessons. Safe to re-run."""
import glob, os, sys
root = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'public', 'lessons')
CSS = '''<style id="wb-fs-css">
html.wb-fs body{position:fixed;inset:0;height:100vh;padding:6px 10px 8px;gap:6px;overflow:hidden;z-index:9999}
html.wb-fs header{display:none}
html.wb-fs .wrap{max-width:none;flex:1;min-height:0;display:flex}
html.wb-fs .board{flex:1;min-height:0;display:flex;border-width:3px}
html.wb-fs svg{width:100%;height:100%}
html.wb-fs #caption{max-width:none;font-size:clamp(18px,3.2vh,34px);min-height:0;padding:6px 14px}
html.wb-fs #dots,html.wb-fs .controls{max-width:none}
html.wb-fs #overlay h2{font-size:clamp(28px,6vh,60px)}
html.wb-fs #overlay .sub{font-size:clamp(15px,2.6vh,24px)}
</style>'''
JS = '''<script id="wb-fs-js">
(function(){var b=document.getElementById("fs"),d=document.documentElement;if(!b)return;
function on(){return d.classList.contains("wb-fs")}
function set(v){d.classList.toggle("wb-fs",v);b.textContent=v?"\\u2922 Exit fullscreen":"\\u26F6 Fullscreen"}
function toggle(){var v=!on();set(v);try{if(v){var p=d.requestFullscreen&&d.requestFullscreen();if(p&&p.catch)p.catch(function(){})}else if(document.fullscreenElement){document.exitFullscreen()}}catch(e){}}
b.onclick=toggle;
document.addEventListener("fullscreenchange",function(){if(!document.fullscreenElement&&on())set(false)});
document.addEventListener("keydown",function(e){if(e.ctrlKey||e.metaKey||e.altKey)return;if(e.code==="KeyF")toggle();else if(e.code==="Escape"&&on()&&!document.fullscreenElement)set(false)});
})();
</script>'''
BTN = '<button id="fs" title="Fullscreen (F)">⛶ Fullscreen</button>'
n = 0
for f in sorted(glob.glob(os.path.join(root, 'p*.html'))):
    s = open(f, encoding='utf8').read()
    if 'id="fs"' in s: continue
    a = s.find('id="speak"')
    if a < 0: print('skip', f); continue
    e = s.index('</button>', a) + len('</button>')
    s = s[:e] + '\n      ' + BTN + s[e:]
    s = s.replace('</head>', CSS + '\n</head>', 1).replace('</body>', JS + '\n</body>', 1)
    open(f, 'w', encoding='utf8').write(s); n += 1
print('patched', n)
