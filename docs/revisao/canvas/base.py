INK='#14161A';G='#5F646C';AL='#A8360A';RU='#C9CAC4';PA='#F5F6F4'
HEAD='''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">
<style>
body{{margin:0}}
a{{color:#14161A}}a:hover{{color:#A8360A}}
.n{{font-family:'JetBrains Mono',monospace;font-variant-numeric:tabular-nums}}
.lr{{border-collapse:separate;border-spacing:0;overflow:clip;width:100%}}
.lr th,.lr td{{border-bottom:1px solid #C9CAC4;padding:11px 14px 11px 0;text-align:left;vertical-align:middle;font-size:14px;line-height:1.35}}
.lr thead th{{border-bottom:2px solid #14161A;font-size:12px;letter-spacing:0.08em;font-weight:600;padding-top:0}}
</style>
</helmet>
'''
TAIL='''</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
def st(k):
    c={'afazer':f'<circle cx="8" cy="8" r="6" fill="none" stroke="{INK}" stroke-width="1.6"/>',
       'and':f'<circle cx="8" cy="8" r="6" fill="none" stroke="{INK}" stroke-width="1.6"/><path d="M8 2 A6 6 0 0 0 8 14 Z" fill="{INK}"/>',
       'ok':f'<circle cx="8" cy="8" r="6.8" fill="{INK}"/><path d="M5 8.2 L7.2 10.4 L11.2 6" fill="none" stroke="#FFFFFF" stroke-width="1.6"/>',
       'atr':f'<path d="M8 1.5 L15 14.5 L1 14.5 Z" fill="{AL}"/>'}[k]
    return f'<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" style="flex:none">{c}</svg>'
def bars(n):
    r=''.join(f'<rect x="{k*7}" y="0" width="5" height="14" fill="{INK if k<n else "none"}" stroke="{INK}" stroke-width="1"/>' for k in range(4))
    return f'<svg width="28" height="14" viewBox="-0.5 -0.5 28 15" aria-hidden="true" style="flex:none">{r}</svg>'
NAV=[('Painel','94 elos soltos',True),('Objetivos','0 de 6 medidos',True),('Iniciativas','9 paradas',True),('Riscos','12 sem tratamento',True),('Tarefas','3 atrasadas',True),('Pessoas','12',False)]
def nav(active):
    items=''
    for t,p,al in NAV:
        a=t==active
        w='font-weight:700;box-shadow:inset 3px 0 0 #14161A;' if a else ''
        items+=f'<a href="#" style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:11px 0 11px 12px;border-bottom:1px solid {RU};text-decoration:none;font-size:15px;{w}"><span>{t}</span><span style="font-size:13px;color:{AL if al else G};{"font-weight:600;" if al else ""}white-space:nowrap">{p}</span></a>'
    return f'''<nav style="width:232px;flex:none;box-sizing:border-box;padding:28px 24px 28px 28px;border-right:1px solid {RU};display:flex;flex-direction:column;gap:24px">
<div style="display:flex;flex-direction:column;gap:2px"><b style="font-size:20px;font-stretch:76%;font-weight:800">Gestão de Riscos</b><span style="font-size:13px;color:{G}">registro de governança</span></div>
<div style="border-top:2px solid {INK};display:flex;flex-direction:column">{items}</div>
<div style="display:flex;flex-direction:column;gap:8px;font-size:14px;color:{G}"><a href="#" style="color:{G};text-decoration:none">Anotações</a><a href="#" style="color:{G};text-decoration:none">Buscar · Ctrl K</a></div>
</nav>'''
def topbar(crumb):
    return f'''<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid {RU};padding:14px 0;font-size:13px;color:{G}"><span>{crumb}</span><span style="display:flex;gap:20px;align-items:center"><span>Sincronizado há 12 s</span><span style="color:{INK};font-weight:600">Fernando R.</span></span></div>'''
def pend(items,title='FALTA PARA ESTA TELA DIZER A VERDADE'):
    rows=''.join(f'<a href="#" style="display:flex;justify-content:space-between;gap:12px;border-top:1px solid {RU};padding:11px 0;text-decoration:none;font-size:14px"><span>{a}</span><span class="n" style="white-space:nowrap">{b} ›</span></a>' for a,b in items)
    return f'''<aside style="border-left:2px solid {INK};padding-left:20px;display:flex;flex-direction:column;align-self:start">
<span style="font-size:12px;font-weight:600;letter-spacing:0.08em;padding-bottom:10px;line-height:1.4">{title}</span>{rows}<span style="border-top:1px solid {RU}"></span></aside>'''
def page(title,active,crumb,main,side,w=1440,h=1100):
    body=f'''<div style="width:{w}px;height:{h}px;box-sizing:border-box;background:{PA};color:{INK};font-family:'Archivo',sans-serif;display:flex;overflow:hidden">
{nav(active)}
<main style="flex:1;min-width:0;padding:0 48px 48px;display:flex;flex-direction:column">
{topbar(crumb)}
<div style="display:grid;grid-template-columns:minmax(0,1fr) 260px;column-gap:40px;padding-top:32px">
<div style="display:flex;flex-direction:column;gap:32px;min-width:0">{main}</div>
{side}
</div>
</main>
</div>
'''
    return HEAD.format(title=title)+body+TAIL.format(w=w,h=h)
def hoje(title,blob,w=1440,h=900):
    body=f'''<div style="width:{w}px;height:{h}px;background:#FFFFFF"><img src="{blob}" alt="Captura da tela {title} em produção" style="width:{w}px;height:{h}px;display:block"></div>
'''
    return HEAD.format(title='Hoje — '+title)+body+TAIL.format(w=w,h=h)
def kicker(t): return f'<span style="font-size:12px;font-weight:600;letter-spacing:0.08em;color:{G}">{t}</span>'
def h1(html,sub):
    return f'''<header style="display:flex;flex-direction:column;gap:10px"><h1 style="margin:0;font-size:44px;line-height:1.02;font-weight:800;font-stretch:76%;letter-spacing:-0.01em">{html}</h1><p style="margin:0;font-size:16px;line-height:1.5;color:#2C3036;max-width:760px">{sub}</p></header>'''
def ledger(cells):
    out=''
    for i,(num,lab,jz,cor) in enumerate(cells):
        br='' if i==len(cells)-1 else f'border-right:1px solid {RU};'
        pl='0' if i==0 else '20px'
        out+=f'<div style="flex:1;padding:16px 20px 16px {pl};{br}display:flex;flex-direction:column;gap:4px;min-width:0"><span style="font-size:40px;line-height:1;font-weight:800;font-stretch:76%;color:{cor}">{num}</span><span style="font-size:15px">{lab}</span><span style="font-size:13px;color:{AL if cor==AL else G};{"font-weight:600;" if cor==AL else ""}">{jz}</span></div>'
    return f'<div style="display:flex;border-top:2px solid {INK};border-bottom:1px solid {RU}">{out}</div>'
def h2(t,extra=''):
    return f'<div style="display:flex;justify-content:space-between;align-items:baseline"><h2 style="margin:0;font-size:22px;font-weight:700;font-stretch:80%">{t}</h2>{extra}</div>'
def insight(t):
    return f'<p style="margin:0;border-top:2px solid {INK};padding-top:14px;font-size:17px;line-height:1.45;max-width:820px"><b>Comece por aqui.</b> {t}</p>'
