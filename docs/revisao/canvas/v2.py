import math
L={'claro':dict(bg='#EEF1F4',side='#0F2A30',sideTx='#C9DADB',sideMut='#8FAAAC',sideAct='#1D434B',surf='#FFFFFF',bd='#DDE2E8',tx='#141A1F',tx2='#47525C',tx3='#5E6973',
   obj='#2F7A55',ini='#2D639A',ris='#7B4A9C',trab='#A8701A',al='#C8401A',alBg='#FCEDE6',alTx='#A8361A',warnBg='#FFF6E5',warnBd='#F1D9A8',track='#E7EBEF',hero='linear-gradient(0deg,#FFFFFF,#FFFFFF)',chip='#F2F5F7'),
   'escuro':dict(bg='#0D1014',side='#0A0C0F',sideTx='#C7CDD4',sideMut='#7F8994',sideAct='#1A2028',surf='#151A21',bd='#252D37',tx='#ECEFF2',tx2='#AEB7C1',tx3='#8E99A5',
   obj='#5CC08C',ini='#6AA8E8',ris='#B98AE0',trab='#E3A94A',al='#FF7A4D',alBg='#2A1712',alTx='#FF9A75',warnBg='#211B10',warnBd='#4A3A1A',track='#222A33',hero='linear-gradient(0deg,#151A21,#151A21)',chip='#1C222B')}
def painel(tema,title):
    c=L[tema]
    def layer(k): return {'OBJETIVO':c['obj'],'INICIATIVA':c['ini'],'RISCO':c['ris'],'TRABALHO':c['trab']}[k]
    # chain map
    cols=[('Objetivos',6,2,'sem iniciativa',c['obj']),('Iniciativas ativas',20,9,'paradas',c['ini']),('Riscos mapeados',46,45,'sem elo com objetivo ou tratamento',c['ris']),('Tarefas abertas',58,38,'sem dono ou atrasadas',c['trab'])]
    W,H=700,300;top=56;xs=[0,180,360,540];cw=22
    svg=''
    geo=[]
    for i,(lab,n,s,d,col) in enumerate(cols):
        h=round(28*math.sqrt(n));x=xs[i];y=top+(230-h)/2
        hs=round(h*s/n); hok=h-hs
        geo.append((x,y,h,hok))
        svg+=f'<rect x="{x}" y="{y}" width="{cw}" height="{hok}" rx="3" fill="{col}"/>'
        svg+=f'<rect x="{x}" y="{y+hok+2}" width="{cw}" height="{max(hs-2,2)}" rx="3" fill="{c["al"]}"/>'
        svg+=f'<text x="{x}" y="22" font-size="13" fill="{c["tx2"]}" font-family="Hanken Grotesk">{lab}</text><text x="{x}" y="44" font-size="20" font-weight="700" fill="{c["tx"]}" font-family="Bricolage Grotesque">{n}</text>'
        svg+=f'<text x="{x+cw+8}" y="{y+hok+hs/2+5}" font-size="13" font-weight="700" fill="{c["alTx"]}" font-family="Hanken Grotesk">{s} soltos</text>'
    for i in range(3):
        x0,y0,h0,ok0=geo[i];x1,y1,h1,ok1=geo[i+1]
        a=x0+cw;b=x1;m=(a+b)/2
        # ribbon from healthy part of i to healthy part of i+1
        t0=ok0*0.95;t1=min(ok1,ok1)
        svg+=f'<path d="M{a},{y0} C{m},{y0} {m},{y1} {b},{y1} L{b},{y1+t1} C{m},{y1+t1} {m},{y0+t0} {a},{y0+t0} Z" fill="{cols[i][4]}" opacity="0.16"/>'
    chain=f'<svg viewBox="0 0 {W} {H}" width="100%" role="img" aria-label="Cadeia de ponta a ponta: em cada camada, a parte íntegra e a parte solta">{svg}</svg>'
    lac=[('TRABALHO','Tarefa aberta sem dono',35,'Atribuir donos'),('RISCO','Risco que não sustenta objetivo',33,'Ligar a iniciativa'),('RISCO','Risco aberto sem tratamento',12,'Abrir os 12'),('INICIATIVA','Iniciativa parada há 30+ dias',9,'Abrir as 9'),('TRABALHO','Tarefa atrasada',3,'Abrir as 3'),('OBJETIVO','Objetivo sem iniciativa ativa',2,'Abrir os 2')]
    rows=''
    for cam,lab,n,ac in lac:
        lc=layer(cam)
        rows+=f'''<tr><td><span style="display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:700;letter-spacing:0.06em;color:{c["tx2"]}"><span style="width:10px;height:10px;border-radius:3px;background:{lc}"></span>{cam}</span></td><td style="font-weight:600;color:{c["tx"]}">{lab}</td><td><span style="display:flex;align-items:center;gap:12px"><span style="width:28px;text-align:right;font-weight:700;font-size:16px;color:{c["tx"]};font-variant-numeric:tabular-nums">{n}</span><span style="flex:1;height:8px;border-radius:4px;background:{c["track"]}"><span style="display:block;height:8px;border-radius:4px;width:{round(n/35*100)}%;background:{lc}"></span></span></span></td><td style="text-align:right"><a href="#" style="display:inline-flex;align-items:center;height:36px;padding:0 14px;border-radius:8px;border:1px solid {c["bd"]};background:{c["chip"]};color:{c["tx"]};text-decoration:none;font-weight:600;font-size:14px;white-space:nowrap">{ac} →</a></td></tr>'''
    nav=''
    for t,p,a in [('Painel','94',True),('Objetivos','6',False),('Iniciativas','9',False),('Riscos','12',False),('Tarefas','3',False),('Pessoas','',False)]:
        bg=c['sideAct'] if a else 'transparent'
        badge=f'<span style="min-width:22px;text-align:center;padding:1px 7px;border-radius:999px;font-size:12px;font-weight:700;background:{"#3A1E16" if tema=="escuro" else "#4A2A22"};color:#FFB59A">{p}</span>' if p and t!='Objetivos' else (f'<span style="font-size:12px;color:{c["sideMut"]}">{p}</span>' if p else '')
        nav+=f'<a href="#" style="display:flex;justify-content:space-between;align-items:center;height:40px;padding:0 12px;border-radius:8px;background:{bg};color:{"#FFFFFF" if a else c["sideTx"]};text-decoration:none;font-size:15px;font-weight:{600 if a else 500}"><span>{t}</span>{badge}</a>'
    glyph=f'<svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M5 15 H25" stroke="{c["sideMut"]}" stroke-width="1.5"/><circle cx="5" cy="15" r="3.5" fill="{c["obj"]}"/><circle cx="11.7" cy="15" r="3.5" fill="{c["ini"]}"/><circle cx="18.3" cy="15" r="3.5" fill="{c["al"]}"/><circle cx="25" cy="15" r="3.5" fill="{c["trab"]}"/></svg>'
    def stat(num,lab,sub,col,cap):
        return f'<div style="flex:1;padding:20px 22px;display:flex;flex-direction:column;gap:6px;min-width:0"><span style="font-size:12px;font-weight:700;letter-spacing:0.06em;color:{c["tx3"]}">{cap}</span><span style="font-family:Bricolage Grotesque;font-size:36px;line-height:1;font-weight:700;color:{col}">{num}</span><span style="font-size:14px;color:{c["tx"]}">{lab}</span><span style="font-size:13px;color:{c["alTx"] if col==c["al"] else c["tx3"]};font-weight:{600 if col==c["al"] else 400}">{sub}</span></div>'
    sep=f'<span style="width:1px;background:{c["bd"]};margin:18px 0"></span>'
    pend=''.join(f'<a href="#" style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-top:1px solid {c["warnBd"]};color:{c["tx"]};text-decoration:none;font-size:14px"><span>{a}</span><span style="font-weight:700;font-variant-numeric:tabular-nums">{b} <span style="color:{c["tx3"]}">→</span></span></a>' for a,b in [('Data nos marcos','3/90'),('Valor de impacto','0/24'),('Exposição em R$','0/60'),('Medição de indicador','0/6'),('Capacidade das pessoas','0/12')])
    card=f'background:{c["surf"]};border:1px solid {c["bd"]};border-radius:14px'
    html=f'''<!doctype html>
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
a{{color:{c["ini"]}}}a:hover{{color:{c["al"]}}}
.lr{{border-collapse:separate;border-spacing:0;overflow:clip;width:100%}}
.lr th,.lr td{{border-bottom:1px solid {c["bd"]};padding:10px 12px 10px 0;text-align:left;vertical-align:middle;font-size:14px}}
.lr thead th{{font-size:12px;letter-spacing:0.06em;font-weight:700;color:{c["tx3"]};padding-top:0}}
.lr tbody tr:last-child td{{border-bottom:0}}
</style>
</helmet>
<div style="width:1440px;height:1080px;box-sizing:border-box;background:{c["bg"]};color:{c["tx"]};font-family:'Hanken Grotesk',sans-serif;display:flex;overflow:hidden">
<nav style="width:236px;flex:none;box-sizing:border-box;background:{c["side"]};padding:24px 16px;display:flex;flex-direction:column;gap:28px">
<div style="display:flex;gap:10px;align-items:center;padding:0 6px">{glyph}<span style="display:flex;flex-direction:column"><b style="font-family:Bricolage Grotesque;font-size:17px;color:#FFFFFF">Gestão de Riscos</b><span style="font-size:12px;color:{c["sideMut"]}">objetivo → tarefa</span></span></div>
<div style="display:flex;flex-direction:column;gap:2px">{nav}</div>
<div style="margin-top:auto;display:flex;flex-direction:column;gap:2px;font-size:14px"><a href="#" style="padding:8px 12px;color:{c["sideTx"]};text-decoration:none">Anotações</a><a href="#" style="padding:8px 12px;color:{c["sideTx"]};text-decoration:none;display:flex;justify-content:space-between">Buscar <span style="color:{c["sideMut"]}">Ctrl K</span></a></div>
</nav>
<main style="flex:1;min-width:0;padding:24px 36px;display:flex;flex-direction:column;gap:20px">
<div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;color:{c["tx3"]}"><span>Sexta, 12 de dezembro · <span style="color:{c["obj"]};font-weight:600">● sincronizado</span></span><span style="display:flex;align-items:center;gap:10px;color:{c["tx"]};font-weight:600"><span style="width:28px;height:28px;border-radius:50%;background:{c["chip"]};border:1px solid {c["bd"]};display:inline-flex;align-items:center;justify-content:center;font-size:12px">FR</span>Fernando R.</span></div>
<section style="{card};padding:28px 28px 20px;display:grid;grid-template-columns:minmax(0,0.9fr) minmax(0,1.1fr);gap:32px;align-items:center">
<div style="display:flex;flex-direction:column;gap:14px">
<span style="font-size:12px;font-weight:700;letter-spacing:0.08em;color:{c["tx3"]}">PAINEL DA CADEIA</span>
<h1 style="margin:0;font-family:Bricolage Grotesque;font-size:42px;line-height:1.05;font-weight:700;letter-spacing:-0.01em"><span style="color:{c["al"]}">94 elos soltos</span> travam a cadeia</h1>
<p style="margin:0;font-size:16px;line-height:1.5;color:{c["tx2"]}">6 objetivos, 24 iniciativas, 46 riscos e 58 tarefas abertas. Em cada camada, a barra mostra o que está ligado e, em laranja, o que ficou solto.</p>
<div style="display:flex;gap:12px;align-items:flex-start;background:{c["alBg"]};border-radius:10px;padding:14px 16px"><span style="font-size:18px;line-height:1.2;color:{c["al"]}" aria-hidden="true">→</span><span style="font-size:15px;line-height:1.45;color:{c["tx"]}"><b>Comece por aqui:</b> 35 tarefas não têm dono. Atribuir donos fecha 37% dos elos de uma vez.</span></div>
</div>
{chain}
</section>
<div style="display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:20px;align-items:start">
<div style="display:flex;flex-direction:column;gap:20px;min-width:0">
<div style="{card};display:flex">{stat("21%","dos marcos no prazo","14 de 67 medidos",c["al"],"PRAZO")}{sep}{stat("9 de 9","iniciativas em execução paradas","nenhum marco movido há 80 dias",c["al"],"RITMO")}{sep}{stat("7","iniciativas com João Fernando","a maior carga do time",c["tx"],"CARGA")}</div>
<div style="{card};padding:20px 24px">
<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:12px"><h2 style="margin:0;font-family:Bricolage Grotesque;font-size:22px;font-weight:700">Onde a cadeia quebra</h2><span style="font-size:13px;color:{c["tx3"]}">6 tipos · soma 94</span></div>
<table class="lr"><thead><tr><th scope="col" style="width:16%">CAMADA</th><th scope="col" style="width:34%">ELO SOLTO</th><th scope="col" style="width:30%">QUANTOS</th><th scope="col" style="width:20%;text-align:right">AÇÃO</th></tr></thead><tbody>{rows}</tbody></table>
</div>
</div>
<aside style="background:{c["warnBg"]};border:1px solid {c["warnBd"]};border-radius:14px;padding:18px 20px;display:flex;flex-direction:column">
<b style="font-family:Bricolage Grotesque;font-size:17px">Faltam dados</b>
<span style="font-size:13px;line-height:1.45;color:{c["tx2"]};padding:4px 0 12px">Sem estes campos, parte do painel não consegue medir. Cada linha leva a quem preenche.</span>
{pend}
</aside>
</div>
</main>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":1440,"height":1080}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
    return html
OUT='/tmp/claude-0/s/808978565505/scratchpad/cv/project/'
open(OUT+'Variante-A-Painel.dc.html','w').write(painel('claro','Variante A — Painel, claro'))
open(OUT+'Variante-B-Painel.dc.html','w').write(painel('escuro','Variante B — Painel, escuro'))
print('ok')
