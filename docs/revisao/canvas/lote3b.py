import json,collections
from atlas import *
OUT='/tmp/claude-0/s/808978565505/scratchpad/cv/project/'
# Painel = variante A
s=open(OUT+'Variante-A-Painel.dc.html').read().replace('<title>Variante A — Painel, claro</title>','<title>Proposta — Painel</title>')
open(OUT+'Proposta-Painel.dc.html','w').write(s)

# ---------- OBJETIVOS
def track(base,meta,un):
    if base is None: return f'<a href="#" style="font-weight:600;font-size:13px">Definir baseline e meta →</a>'
    return f'''<span style="display:flex;flex-direction:column;gap:4px;min-width:0"><svg width="170" height="16" viewBox="0 0 170 16" aria-hidden="true"><line x1="6" y1="8" x2="164" y2="8" stroke="{c["track"]}" stroke-width="6" stroke-linecap="round"/><line x1="6" y1="8" x2="164" y2="8" stroke="{c["tx3"]}" stroke-width="1.5" stroke-dasharray="3 4"/><circle cx="6" cy="8" r="5" fill="#FFFFFF" stroke="{c["tx2"]}" stroke-width="2"/><circle cx="164" cy="8" r="5" fill="{c["obj"]}"/></svg><span class="num" style="display:flex;justify-content:space-between;width:170px;font-size:12px;color:{c["tx3"]}"><span>{base}{un}</span><span style="color:{c["obj"]};font-weight:700">meta {meta}{un}</span></span></span>'''
objs=[('Evolução na Maturidade Ferramental','João Fernando','—',None,None,'',13,(1,10),'—',None),
      ('Evolução na Maturidade Processual','João Fernando','—',None,None,'',3,None,'—',None),
      ('Evolução na Maturidade Pessoas','João Fernando','Performance Equipe',None,None,'',0,None,'31/03/27','Sem iniciativa ativa'),
      ('Redução de Ruptura 2026','João Fernando','Ruptura','6,2','5,89','%',1,(0,1),'31/12/26 · 19 dias',None),
      ('Meta de Ciclo de Estoque 2026','sem dono','PME − PMP','44','41',' d',0,None,'31/12/26 · 19 dias','Sem iniciativa ativa'),
      ('Implantação de metodologia S&amp;OP','João Fernando','Ruptura loja e estoque CD',None,None,'',3,(0,2),'—',None)]
rows=''
for i,(nome,dono,ind,b,m,un,at,neu,prazo,lac) in enumerate(objs,1):
    nm=f'<span style="display:flex;flex-direction:column;gap:3px"><span style="font-weight:700;font-size:15px">{nome}</span><span style="font-size:13px;color:{c["alTx"] if dono=="sem dono" else c["tx3"]};{"font-weight:600" if dono=="sem dono" else ""}">{dono}</span>'+(f'<span style="margin-top:2px">{state("atr",lac)}</span>' if lac else '')+'</span>'
    indc=f'<span style="display:flex;flex-direction:column;gap:6px"><span style="font-size:13px;font-weight:600">{ind if ind!="—" else "Sem indicador"}</span>{track(b,m,un) if ind!="—" else "<a href=\"#\" style=\"font-weight:600;font-size:13px\">Definir indicador →</a>"}</span>'
    leit=f'<a href="#" style="display:inline-flex;align-items:center;height:32px;padding:0 12px;border-radius:8px;border:1px dashed {c["tx3"]};color:{c["tx"]};text-decoration:none;font-size:13px;font-weight:600;white-space:nowrap">+ 1ª leitura</a>' if ind!='—' else muted('—')
    nz=f'<span class="num" style="display:flex;flex-direction:column;gap:4px;font-size:13px"><span><b>{neu[0]}</b> de {neu[1]}</span><span style="width:70px;height:6px;border-radius:3px;background:{c["track"]}"><span style="display:block;height:6px;border-radius:3px;width:{round(neu[0]/neu[1]*100)}%;background:{c["ris"]}"></span></span></span>' if neu else muted('—')
    pz=f'<span class="num" style="font-size:13px;{"color:"+c["alTx"]+";font-weight:600" if "19" in prazo else ""}">{prazo}</span>'
    rows+=f'<tr><td class="num" style="color:{c["tx3"]};font-weight:700">{i}</td><td>{nm}</td><td>{indc}</td><td>{leit}</td><td class="num" style="font-weight:700">{at}</td><td>{nz}</td><td>{pz}</td></tr>'
tab=f'<table class="lr"><thead><tr><th scope="col" style="width:4%">Nº</th><th scope="col" style="width:25%">OBJETIVO</th><th scope="col" style="width:24%">INDICADOR · BASELINE → META</th><th scope="col" style="width:13%">LEITURA</th><th scope="col" style="width:8%">ATIVAS</th><th scope="col" style="width:12%">RISCOS NEUTR.</th><th scope="col" style="width:14%">PRAZO</th></tr></thead><tbody>{rows}</tbody></table>'
main=f'''<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:24px"><div style="display:flex;flex-direction:column;gap:10px">{kicker("DIREÇÃO · OBJETIVOS")}{h1("Nenhum dos "+al("6 indicadores")+" tem leitura")}{lead('Sem medição não há tendência: "0 de 6 melhorando" hoje é falta de dado, não de avanço. Dois objetivos já têm baseline, meta e prazo, e só esperam o primeiro número.')}</div>{btn("+ Novo objetivo",True)}</div>
<div style="display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:20px;align-items:start">
<div style="display:flex;flex-direction:column;gap:20px;min-width:0">
{stats([("0 de 6","indicadores com leitura","nenhuma medição registrada","MEDIÇÃO",True),("2","com baseline, meta e prazo","Ruptura e PME − PMP","PRONTOS",False),("1 de 13","riscos neutralizados","só mitigado confirmado conta","PROTEÇÃO",False)])}
{card(h2("Os seis objetivos",seg(["Manual","Progresso","Prazo"],"Manual"))+tab)}
</div>
<div style="display:flex;flex-direction:column;gap:20px">
{comece("registre a primeira leitura de Ruptura (6,2%) e de PME − PMP (44 dias). Os dois vencem em 19 dias.")}
{faltam([("Leitura do indicador","0/6"),("Indicador definido","4/6"),("Meta numérica","3/6"),("Dono do objetivo","5/6"),("Valor das iniciativas","0/24")])}
</div>
</div>'''
open(OUT+'Proposta-Objetivos.dc.html','w').write(page('Proposta — Objetivos','Objetivos','Sexta, 12 de dezembro',main,1080))

# ---------- INICIATIVAS
def steps(f,t,venc=False):
    s=''
    for k in range(t):
        if k<f: s+=f'<span style="width:10px;height:10px;border-radius:3px;background:{c["ini"]}"></span>'
        elif k==f and venc: s+=f'<span style="width:10px;height:10px;border-radius:3px;background:{c["al"]}"></span>'
        else: s+=f'<span style="width:10px;height:10px;border-radius:3px;box-sizing:border-box;border:1.5px solid {c["bd"]};background:#FFFFFF"></span>'
    return f'<span style="display:flex;flex-direction:column;gap:4px"><span style="display:inline-flex;gap:3px" aria-hidden="true">{s}</span><span class="num" style="font-size:12px;color:{c["tx3"]}">{f} de {t}</span></span>'
ini=[('Algoritmo de Estoque Objetivo por SKU e CD','João F.','atr','Marco vencido','Curva de criticidade por categoria','31/08',True,2,5,'6,00'),
     ('Automação da Geração de Pedidos de Compra','João F.','atr','Parada há 83 dias','Mapeamento das regras de disparo',None,False,0,5,'6,00'),
     ('Sistema de Simulação de Compras e Projeção','João F.','atr','Parada há 83 dias','Motor de projeção por SKU e CD',None,False,0,5,'6,00'),
     ('Torre de Controle de Abastecimento e S&amp;OP','João F.','atr','Parada há 83 dias','Bloco Estoque e Compras',None,False,2,6,'5,67'),
     ('Criar POWER BI de Ciclo de Estoque (PME − PMP)','Kauan','afazer','Aprovada','Dicionário de PME e PMP',None,False,0,3,'5,50'),
     ('Criar sistema de transferências entre CDs','João F.','afazer','Aprovada','Regra de desbalanceamento',None,False,0,4,'5,33'),
     ('Desenvolvimento de BI de Ruptura Projetada','Kauan','afazer','Aprovada','Regra de cálculo da ruptura',None,False,0,4,'4,80')]
rows=''
for nome,dono,s_,sit,marco,data,venc,f,t,pr in ini:
    dt=f'<span class="num" style="font-size:12px;color:{c["alTx"]};font-weight:700">venceu {data}</span>' if data else f'<a href="#" style="font-size:12px;font-weight:600">definir data →</a>'
    rows+=f'<tr><td><span style="display:flex;flex-direction:column;gap:2px"><span style="font-weight:700">{nome}</span></span></td><td>{dono}</td><td>{state(s_,sit)}</td><td><span style="display:flex;flex-direction:column;gap:3px"><span>{marco}</span>{dt}</span></td><td>{steps(f,t,venc)}</td><td class="num" style="text-align:right;font-weight:700;font-size:15px">{pr}</td></tr>'
tab=f'<table class="lr"><thead><tr><th scope="col" style="width:28%">INICIATIVA</th><th scope="col" style="width:9%">DONO</th><th scope="col" style="width:18%">SITUAÇÃO</th><th scope="col" style="width:25%">PRÓXIMO MARCO</th><th scope="col" style="width:12%">MARCOS</th><th scope="col" style="width:8%;text-align:right">PRIOR.</th></tr></thead><tbody>{rows}</tbody></table>'
grp=f'<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><span style="width:10px;height:10px;border-radius:3px;background:{c["obj"]}"></span><b style="font-size:15px">Evolução na Maturidade Ferramental</b>{muted("13 ativas · 7 nesta visão")}</div>'
bar=f'<div style="display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:16px">{seg(["Em risco 19","Minhas","Este trimestre 18","Todas ativas 20"],"Em risco 19")}<span style="display:flex;align-items:center;gap:8px;height:38px;padding:0 12px;border-radius:8px;border:1px solid {c["bd"]};background:#FFFFFF;min-width:260px;color:{c["tx3"]};font-size:14px">Buscar iniciativa <span style="margin-left:auto;font-size:12px;border:1px solid {c["bd"]};border-radius:4px;padding:0 5px">/</span></span></div>'
main=f'''<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:24px"><div style="display:flex;flex-direction:column;gap:10px">{kicker("DIREÇÃO · INICIATIVAS")}{h1(al("Todas as 9")+" iniciativas em execução estão paradas")}{lead("Nenhum marco delas se move há mais de 80 dias. E só 3 dos 90 marcos têm data: sem data, nada atrasa, só para. As 3 concluídas saem da lista por padrão.")}</div><div style="display:flex;gap:10px">{seg(["Lista","Matriz"],"Lista")}{btn("+ Nova iniciativa",True)}</div></div>
<div style="display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:20px;align-items:start">
{card(bar+grp+tab)}
<div style="display:flex;flex-direction:column;gap:20px">
{comece("dê data ao próximo marco das 9 em execução. Sem data, o painel não consegue dizer o que atrasou.")}
{faltam([("Marco com data","3/90"),("Valor de impacto","0/24"),("Dias de esforço","0/24"),("Objetivo vinculado","24/24")])}
</div>
</div>'''
open(OUT+'Proposta-Iniciativas.dc.html','w').write(page('Proposta — Iniciativas','Iniciativas','Sexta, 12 de dezembro',main,1080))

# ---------- MATRIZ (scatter real)
d=json.load(open('/tmp/claude-0/s/808978565505/scratchpad/pf.json'))
pts=[(i['esforco'],i['impacto2']) for i in d['iniciativas'] if i['status'] not in ('concluida','cancelada') and i['esforco'] and i['impacto2'] and i['gravidade']]
cnt=collections.Counter(pts)
W,H=560,420;L0,T0,R0,B0=48,20,20,44
def X(e): return L0+(e-0.6)/4.8*(W-L0-R0)
def Y(v): return T0+(5.4-v)/4.8*(H-T0-B0)
mx=X(2.5);my=Y(2.5)
svg=f'<rect x="{L0}" y="{T0}" width="{mx-L0}" height="{my-T0}" fill="#E6EFF7"/>'
svg+=f'<rect x="{L0}" y="{my}" width="{W-R0-L0}" height="{H-B0-my}" fill="{c["chip"]}"/>'
svg+=f'<line x1="{mx}" y1="{T0}" x2="{mx}" y2="{H-B0}" stroke="{c["bd"]}" stroke-width="1.5"/><line x1="{L0}" y1="{my}" x2="{W-R0}" y2="{my}" stroke="{c["bd"]}" stroke-width="1.5"/>'
svg+=f'<rect x="{L0}" y="{T0}" width="{W-R0-L0}" height="{H-B0-T0}" fill="none" stroke="{c["bd"]}"/>'
for v in [1,2,3,4,5]:
    svg+=f'<text x="{X(v)}" y="{H-B0+18}" font-size="12" text-anchor="middle" fill="{c["tx3"]}">{v}</text><text x="{L0-10}" y="{Y(v)+4}" font-size="12" text-anchor="end" fill="{c["tx3"]}">{v}</text>'
svg+=f'<text x="{(L0+W-R0)/2}" y="{H-6}" font-size="12" font-weight="700" text-anchor="middle" fill="{c["tx2"]}" letter-spacing="0.06em">ESFORÇO →</text>'
svg+=f'<text x="14" y="{(T0+H-B0)/2}" font-size="12" font-weight="700" text-anchor="middle" fill="{c["tx2"]}" letter-spacing="0.06em" transform="rotate(-90 14 {(T0+H-B0)/2})">IMPACTO →</text>'
svg+=f'<text x="{L0+10}" y="{T0+20}" font-size="13" font-weight="700" fill="{c["ini"]}">GANHO RÁPIDO · 7</text><text x="{W-R0-10}" y="{my-12}" font-size="13" font-weight="700" text-anchor="end" fill="{c["tx2"]}">GRANDES APOSTAS · 14</text>'
svg+=f'<text x="{(L0+W-R0)/2}" y="{(my+H-B0)/2}" font-size="14" text-anchor="middle" fill="{c["tx2"]}">Vazio: nenhuma iniciativa avaliada</text><text x="{(L0+W-R0)/2}" y="{(my+H-B0)/2+20}" font-size="14" text-anchor="middle" fill="{c["tx2"]}">com impacto ≤ 2,5</text>'
for (e,v),n in sorted(cnt.items()):
    r=9+5*(n-1)**0.8
    fill=c['ini']
    svg+=f'<circle cx="{X(e)}" cy="{Y(v)}" r="{r:.1f}" fill="{fill}" fill-opacity="0.85" stroke="#FFFFFF" stroke-width="2"/>'
    if n>1: svg+=f'<text x="{X(e)}" y="{Y(v)+4}" font-size="12" font-weight="700" text-anchor="middle" fill="#FFFFFF">{n}</text>'
chart=f'<svg viewBox="0 0 {W} {H}" width="100%" role="img" aria-label="Matriz esforço por impacto das 21 iniciativas em aberto; o número no círculo é quantas caem no mesmo ponto">{svg}</svg>'
rk=[('Projeção de Ocupação dos CDs','Kauan','2','6,25',True),('Migrar tratativas de NF via Fluig','Hugo B.','4','6,25',False),('Algoritmo de Estoque Objetivo','João F.','5','6,00',False),('Motor de Previsão de Vendas','João F.','5','6,00',False),('Torre de Controle de Abastecimento','João F.','3','5,67',False),('POWER BI de Ciclo de Estoque','Kauan','1','5,50',True),('BI de abastecimento e estoque','João F.','1,5','5,33',True)]
lst=''
for i,(n,dn,e,p,gr) in enumerate(rk,1):
    tag=f'<span style="font-size:11px;font-weight:700;letter-spacing:0.04em;color:{c["ini"]};background:#E6EFF7;border-radius:4px;padding:1px 6px;white-space:nowrap">GANHO RÁPIDO</span>' if gr else ''
    lst+=f'<div style="display:grid;grid-template-columns:24px 1fr auto;gap:10px;align-items:center;padding:10px 0;border-top:1px solid {c["bd"]}"><span class="num" style="font-weight:700;color:{c["tx3"]}">{i}</span><span style="display:flex;flex-direction:column;gap:3px;min-width:0"><span style="font-weight:700;font-size:14px">{n}</span><span style="display:flex;gap:8px;align-items:center;font-size:12px;color:{c["tx3"]}">{dn} · esforço {e} {tag}</span></span><span class="num" style="font-family:Bricolage Grotesque;font-size:18px;font-weight:700">{p}</span></div>'
main=f'''<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:24px"><div style="display:flex;flex-direction:column;gap:10px">{kicker("DIREÇÃO · INICIATIVAS")}{h1("7 ganhos rápidos, e "+al("nenhuma")+" iniciativa de baixo impacto")}{lead("Prioridade = impacto dividido pelo esforço, mais a gravidade, sobre as 21 em aberto. Todas foram avaliadas com impacto acima de 2,5, então a matriz hoje só separa por esforço.")}</div><div style="display:flex;gap:10px">{seg(["Lista","Matriz"],"Matriz")}</div></div>
<div style="display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,0.85fr);gap:20px;align-items:start">
{card(h2("Esforço × impacto",muted("tamanho = iniciativas no mesmo ponto"))+chart)}
<div style="display:flex;flex-direction:column;gap:20px">
{comece("Projeção de Ocupação dos CDs: prioridade 6,25 com esforço 2, já em execução com Kauan. A outra 6,25, Fluig, custa o dobro.")}
{card(h2("Fila de prioridade",muted("7 de 21 · ver todas →"))+lst)}
</div>
</div>
{faltam([("Impacto com critério escrito","0/21"),("Esforço em dias","0/21"),("Valor de impacto","0/21")],"Para a matriz separar melhor","Impacto dado de cabeça cai sempre entre 3 e 5. Com critério escrito e valor em R$, a nota se espalha.")}'''
open(OUT+'Proposta-Matriz.dc.html','w').write(page('Proposta — Iniciativas, Matriz','Iniciativas','Sexta, 12 de dezembro',main,1240))
print('ok')
