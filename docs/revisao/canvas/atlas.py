C=dict(bg='#EEF1F4',side='#0F2A30',sideTx='#C9DADB',sideMut='#8FAAAC',sideAct='#1D434B',surf='#FFFFFF',bd='#DDE2E8',tx='#141A1F',tx2='#47525C',tx3='#5E6973',
   obj='#2F7A55',ini='#2D639A',ris='#7B4A9C',trab='#A8701A',al='#C8401A',alBg='#FCEDE6',alTx='#A8361A',warnBg='#FFF6E5',warnBd='#F1D9A8',track='#E7EBEF',chip='#F2F5F7')
c=C
CARD=f'background:{c["surf"]};border:1px solid {c["bd"]};border-radius:14px'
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
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Hanken+Grotesk:wght@400..800&display=swap" rel="stylesheet">
<style>
body{{margin:0}}
a{{color:#2D639A}}a:hover{{color:#C8401A}}
.lr{{border-collapse:separate;border-spacing:0;overflow:clip;width:100%}}
.lr th,.lr td{{border-bottom:1px solid #DDE2E8;padding:11px 12px 11px 0;text-align:left;vertical-align:middle;font-size:14px;line-height:1.35}}
.lr thead th{{font-size:12px;letter-spacing:0.06em;font-weight:700;color:#5E6973;padding-top:0}}
.lr tbody tr:last-child td{{border-bottom:0}}
.num{{font-variant-numeric:tabular-nums}}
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
LAYER={'OBJETIVO':c['obj'],'INICIATIVA':c['ini'],'RISCO':c['ris'],'TRABALHO':c['trab']}
def glyph():
    return f'<svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M5 15 H25" stroke="{c["sideMut"]}" stroke-width="1.5"/><circle cx="5" cy="15" r="3.5" fill="{c["obj"]}"/><circle cx="11.7" cy="15" r="3.5" fill="{c["ini"]}"/><circle cx="18.3" cy="15" r="3.5" fill="{c["al"]}"/><circle cx="25" cy="15" r="3.5" fill="{c["trab"]}"/></svg>'
NAV=[('Painel','94',True),('Objetivos','6',False),('Iniciativas','9',True),('Riscos','12',True),('Tarefas','3',True),('Pessoas','12',False)]
def nav(active):
    out=''
    for t,p,al in NAV:
        a=t==active
        badge=f'<span class="num" style="min-width:22px;text-align:center;padding:1px 7px;border-radius:999px;font-size:12px;font-weight:700;background:#4A2A22;color:#FFB59A">{p}</span>' if al else f'<span class="num" style="font-size:12px;color:{c["sideMut"]}">{p}</span>'
        out+=f'<a href="#" style="display:flex;justify-content:space-between;align-items:center;height:40px;padding:0 12px;border-radius:8px;background:{c["sideAct"] if a else "transparent"};color:{"#FFFFFF" if a else c["sideTx"]};text-decoration:none;font-size:15px;font-weight:{600 if a else 500}"><span>{t}</span>{badge}</a>'
    return f'''<nav style="width:236px;flex:none;box-sizing:border-box;background:{c["side"]};padding:24px 16px;display:flex;flex-direction:column;gap:28px">
<div style="display:flex;gap:10px;align-items:center;padding:0 6px">{glyph()}<span style="display:flex;flex-direction:column"><b style="font-family:Bricolage Grotesque;font-size:17px;color:#FFFFFF">Gestão de Riscos</b><span style="font-size:12px;color:{c["sideMut"]}">objetivo → tarefa</span></span></div>
<div style="display:flex;flex-direction:column;gap:2px">{out}</div>
<div style="margin-top:auto;display:flex;flex-direction:column;gap:2px;font-size:14px"><a href="#" style="padding:8px 12px;color:{c["sideTx"]};text-decoration:none">Anotações</a><a href="#" style="padding:8px 12px;color:{c["sideTx"]};text-decoration:none;display:flex;justify-content:space-between">Buscar <span style="color:{c["sideMut"]}">Ctrl K</span></a></div>
</nav>'''
def top(ctx):
    return f'<div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;color:{c["tx3"]}"><span>{ctx} · <span style="color:{c["obj"]};font-weight:600">● sincronizado</span></span><span style="display:flex;align-items:center;gap:10px;color:{c["tx"]};font-weight:600"><span style="width:28px;height:28px;border-radius:50%;background:{c["chip"]};border:1px solid {c["bd"]};display:inline-flex;align-items:center;justify-content:center;font-size:12px">FR</span>Fernando R.</span></div>'
def page(title,active,ctx,main,h,w=1440):
    body=f'''<div style="width:{w}px;height:{h}px;box-sizing:border-box;background:{c["bg"]};color:{c["tx"]};font-family:'Hanken Grotesk',sans-serif;display:flex;overflow:hidden">
{nav(active)}
<main style="flex:1;min-width:0;padding:24px 36px;display:flex;flex-direction:column;gap:20px">
{top(ctx)}
{main}
</main>
</div>
'''
    return HEAD.format(title=title)+body+TAIL.format(w=w,h=h)
def hoje(title,blob,w=1440,h=900):
    return HEAD.format(title='Hoje — '+title)+f'<div style="width:{w}px;height:{h}px;background:#FFFFFF"><img src="{blob}" alt="Captura da tela {title} em produção" style="width:{w}px;height:{h}px;display:block"></div>\n'+TAIL.format(w=w,h=h)
def kicker(t): return f'<span style="font-size:12px;font-weight:700;letter-spacing:0.08em;color:{c["tx3"]}">{t}</span>'
def h1(html,size=40): return f'<h1 style="margin:0;font-family:Bricolage Grotesque;font-size:{size}px;line-height:1.06;font-weight:700;letter-spacing:-0.01em">{html}</h1>'
def lead(t): return f'<p style="margin:0;font-size:16px;line-height:1.5;color:{c["tx2"]};max-width:780px">{t}</p>'
def al(t): return f'<span style="color:{c["al"]}">{t}</span>'
def comece(t): return f'<div style="display:flex;gap:12px;align-items:flex-start;background:{c["alBg"]};border-radius:10px;padding:14px 16px"><span style="font-size:18px;line-height:1.2;color:{c["al"]}" aria-hidden="true">→</span><span style="font-size:15px;line-height:1.45;color:{c["tx"]}"><b>Comece por aqui:</b> {t}</span></div>'
def stat(num,lab,sub,cap,alerta=False):
    col=c['al'] if alerta else c['tx']
    return f'<div style="flex:1;padding:18px 22px;display:flex;flex-direction:column;gap:6px;min-width:0"><span style="font-size:12px;font-weight:700;letter-spacing:0.06em;color:{c["tx3"]}">{cap}</span><span class="num" style="font-family:Bricolage Grotesque;font-size:34px;line-height:1;font-weight:700;color:{col}">{num}</span><span style="font-size:14px;color:{c["tx"]}">{lab}</span><span style="font-size:13px;color:{c["alTx"] if alerta else c["tx3"]};font-weight:{600 if alerta else 400}">{sub}</span></div>'
def stats(items):
    sep=f'<span style="width:1px;background:{c["bd"]};margin:16px 0"></span>'
    return f'<div style="{CARD};display:flex">'+sep.join(stat(*i) for i in items)+'</div>'
def faltam(items,title='Faltam dados',sub='Sem estes campos, parte da tela não consegue medir. Cada linha leva a quem preenche.'):
    rows=''.join(f'<a href="#" style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-top:1px solid {c["warnBd"]};color:{c["tx"]};text-decoration:none;font-size:14px"><span>{a}</span><span class="num" style="font-weight:700">{b} <span style="color:{c["tx3"]}">→</span></span></a>' for a,b in items)
    return f'<aside style="background:{c["warnBg"]};border:1px solid {c["warnBd"]};border-radius:14px;padding:18px 20px;display:flex;flex-direction:column;align-self:start"><b style="font-family:Bricolage Grotesque;font-size:17px">{title}</b><span style="font-size:13px;line-height:1.45;color:{c["tx2"]};padding:4px 0 12px">{sub}</span>{rows}</aside>'
def card(inner,pad='20px 24px'): return f'<div style="{CARD};padding:{pad}">{inner}</div>'
def h2(t,extra=''): return f'<div style="display:flex;justify-content:space-between;align-items:baseline;gap:16px;margin-bottom:12px"><h2 style="margin:0;font-family:Bricolage Grotesque;font-size:21px;font-weight:700">{t}</h2>{extra}</div>'
def muted(t): return f'<span style="font-size:13px;color:{c["tx3"]}">{t}</span>'
def layerchip(k): return f'<span style="display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:700;letter-spacing:0.06em;color:{c["tx2"]}"><span style="width:10px;height:10px;border-radius:3px;background:{LAYER[k]}"></span>{k}</span>'
def btn(t,primary=False):
    if primary: return f'<a href="#" style="display:inline-flex;align-items:center;height:40px;padding:0 16px;border-radius:8px;background:{c["side"]};color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;white-space:nowrap">{t}</a>'
    return f'<a href="#" style="display:inline-flex;align-items:center;height:36px;padding:0 14px;border-radius:8px;border:1px solid {c["bd"]};background:{c["chip"]};color:{c["tx"]};text-decoration:none;font-weight:600;font-size:14px;white-space:nowrap">{t}</a>'
def st(k,col=None):
    INK=c['tx'];AL=c['al'];IN=c['ini']
    s={'afazer':f'<circle cx="8" cy="8" r="6" fill="none" stroke="{c["tx3"]}" stroke-width="1.6"/>',
       'and':f'<circle cx="8" cy="8" r="6" fill="none" stroke="{IN}" stroke-width="1.6"/><path d="M8 2 A6 6 0 0 0 8 14 Z" fill="{IN}"/>',
       'ok':f'<circle cx="8" cy="8" r="6.8" fill="{c["obj"]}"/><path d="M5 8.2 L7.2 10.4 L11.2 6" fill="none" stroke="#FFFFFF" stroke-width="1.6"/>',
       'atr':f'<path d="M8 1.5 L15 14.5 L1 14.5 Z" fill="{AL}"/>'}[k]
    return f'<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" style="flex:none">{s}</svg>'
def state(k,t):
    col={'atr':c['alTx'],'and':c['tx'],'afazer':c['tx2'],'ok':c['tx']}[k]
    return f'<span style="display:inline-flex;gap:8px;align-items:center;white-space:nowrap;color:{col};font-weight:{600 if k=="atr" else 500}">{st(k)}{t}</span>'
def bars(n):
    col=c['ris']
    r=''.join(f'<rect x="{k*7}" y="{14-4-k*3}" width="5" height="{4+k*3}" rx="1" fill="{col if k<n else c["track"]}"/>' for k in range(4))
    return f'<svg width="28" height="14" viewBox="0 0 28 14" aria-hidden="true" style="flex:none">{r}</svg>'
def seg(opts,active):
    out=''.join(f'<a href="#" style="padding:6px 14px;border-radius:7px;text-decoration:none;font-size:14px;font-weight:600;{"background:#FFFFFF;color:"+c["tx"]+";box-shadow:0 0 0 1px "+c["bd"] if o==active else "color:"+c["tx2"]}">{o}</a>' for o in opts)
    return f'<div style="display:inline-flex;gap:2px;padding:3px;border-radius:10px;background:{c["track"]}">{out}</div>'
def band_inner(title,count,right='',accent=None,icon='',alert=False):
    accent=accent or c['side']
    return f'<span style="display:flex;justify-content:space-between;align-items:center;gap:12px"><span style="display:flex;align-items:center;gap:12px">{icon}<b style="font-family:Bricolage Grotesque;font-size:18px;color:{c["alTx"] if alert else c["tx"]}">{title}</b><span class="num" style="font-size:13px;font-weight:700;color:{c["tx2"]};background:{c["surf"]};border:1px solid {c["bd"]};border-radius:999px;padding:2px 10px;white-space:nowrap">{count}</span></span>{right}</span>'
def band_style(accent=None):
    return f'padding:10px 14px;background:{c["chip"]};border:1px solid {c["bd"]};border-left:4px solid {accent or c["side"]};border-radius:10px;font-weight:400'
def band_row(cols,title,count,right='',accent=None,icon='',alert=False):
    return f'<tr><td colspan="{cols}" style="padding:16px 0 6px;border-bottom:0"></td></tr><tr><th scope="rowgroup" colspan="{cols}" style="{band_style(accent)}">{band_inner(title,count,right,accent,icon,alert)}</th></tr>'
def band_div(title,count,right='',accent=None,icon='',alert=False):
    return f'<div style="{band_style(accent)};margin-bottom:6px">{band_inner(title,count,right,accent,icon,alert)}</div>'
def ico(inner,bg=None,dashed=False,col=None):
    if dashed: return f'<span style="width:30px;height:30px;border-radius:50%;border:1.5px dashed {col};color:{col};display:inline-flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;flex:none;box-sizing:border-box">{inner}</span>'
    return f'<span style="width:30px;height:30px;border-radius:50%;background:{bg or "#FFFFFF"};border:1px solid {c["bd"]};display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:#FFFFFF;flex:none;box-sizing:border-box">{inner}</span>'
