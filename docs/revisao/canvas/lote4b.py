import sys;sys.path.insert(0,'.')
import atlas
from atlas import *
from lote4 import tbl,grp,link,crit,pill
OUT='../cv/project/'
# ================= ANOTAÇÕES
def item(t,sel=False,meta='',chip=''):
    bg=f'background:{c["chip"]};box-shadow:inset 3px 0 0 {c["side"]}' if sel else ''
    return f'<a href="#" style="display:flex;flex-direction:column;gap:4px;padding:12px 16px;border-top:1px solid {c["bd"]};text-decoration:none;color:{c["tx"]};{bg}"><b style="font-size:14px">{t}</b>{chip}<span style="font-size:12px;color:{c["tx3"]}">{meta}</span></a>'
lst=f'<div style="padding:14px 16px 10px;display:flex;flex-direction:column;gap:10px"><div style="height:36px;border:1px solid {c["bd"]};border-radius:8px;display:flex;align-items:center;padding:0 12px;color:{c["tx3"]};font-size:14px">Buscar nas páginas</div>{kicker("FIXADA")}</div>'
lst+=item('Triagem',True,'Fernando R. · ontem',pill('21 pendências fora de Tarefas','al'))
lst+=f'<div style="padding:14px 16px 6px">{kicker("RECENTES")}</div>'
lst+=item('Regras de Uso Claude por nível','','João Fernando · 05/12')
lst+=item('Regras de PME − PMP 2027','','João Fernando · 22/11',pill('objetivo · Meta de Ciclo de Estoque'))
lst+=item('1:1 João &amp; Grazi','','Fernando R. · 27/10')
lst+=item('Projeto − Pysha','','João Fernando · 23/10',f'<span style="font-size:12px;color:{c["alTx"]};font-weight:600">parece repetir "Projeto Pysha" · <span style="color:{c["ini"]};text-decoration:underline">juntar</span></span>')
lst+=item('Reforma Tributária','','João Fernando · 15/10')
lst+=item('Projeto Pysha','','João Fernando · 14/10',pill('iniciativa · Algoritmo de Estoque Objetivo'))
lista=f'<div style="{CARD};overflow:hidden;align-self:start">{lst}</div>'
def bl(t,tag='',hl=False,strike=False):
    tt=f'<span style="background:#FFF1B8;padding:1px 3px;border-radius:3px">{t}</span>' if hl else (f'<s style="color:{c["tx3"]}">{t}</s>' if strike else t)
    return f'<li style="padding:5px 0;list-style:none;display:flex;gap:10px;align-items:baseline"><span style="color:{c["tx3"]}">•</span><span>{tt}</span>{tag}</li>'
def tchip(dono,stt,k='afazer'): return f'<span style="display:inline-flex;gap:6px;align-items:center;flex:none;font-size:12px;font-weight:600;color:{c["tx2"]};border:1px solid {c["bd"]};border-radius:999px;padding:2px 9px;background:{c["chip"]}">{st(k)}tarefa · {dono}</span>'
pop=f'''<div style="position:absolute;left:58px;top:640px;width:340px;background:#FFFFFF;border:1px solid {c["bd"]};border-radius:14px;box-shadow:0 12px 32px rgba(15,42,48,0.16);padding:16px 18px;display:flex;flex-direction:column;gap:12px;font-size:14px">
<b style="font-family:Bricolage Grotesque;font-size:16px">Virar tarefa</b>
<span style="color:{c["tx2"]};font-size:13px;line-height:1.4">Subir metas corrigidas no portal</span>
<label style="display:flex;justify-content:space-between;align-items:center"><span style="color:{c["tx2"]}">Dono</span><span style="border:1px solid {c["bd"]};border-radius:8px;padding:6px 10px;width:150px">Kauan</span></label>
<label style="display:flex;justify-content:space-between;align-items:center"><span style="color:{c["tx2"]}">Prazo</span><span class="num" style="border:1px solid {c["bd"]};border-radius:8px;padding:6px 10px;width:150px">19/12</span></label>
<span style="display:flex;justify-content:space-between;align-items:center"><span style="color:{c["tx2"]}">Fila</span>{seg(["Agora","Próximo","Depois"],"Próximo")}</span>
<span style="display:flex;justify-content:flex-end;gap:8px;padding-top:4px">{btn("Cancelar")}{btn("Criar tarefa",True)}</span></div>'''
pg=f'''<div style="{CARD};padding:28px 40px;position:relative;min-height:980px;box-sizing:border-box">
<div style="display:flex;justify-content:space-between;align-items:center;gap:16px">{h1("Triagem",34)}<span style="display:flex;gap:8px">{btn("A− 100% A+")}{btn("Fixada")}</span></div>
<div style="display:flex;gap:10px;align-items:center;margin:10px 0 18px;font-size:13px;color:{c["tx3"]}"><span>Fernando R. · editada ontem · <span style="color:{c["obj"]};font-weight:600">salvo</span></span><span>·</span><a href="#" style="color:{c["ini"]};font-weight:600">+ ligar a objetivo, iniciativa ou risco</a></div>
<h2 style="margin:0 0 6px;font-family:Bricolage Grotesque;font-size:22px">Meus</h2>
<ul style="margin:0;padding-left:0;font-size:16px;line-height:1.45;max-width:620px">
{bl("Escala de plantões aos sábados")}
{bl("Escala sexta-feira para cobrir de 08h às 18h")}
{bl("Processo de entrada de notas (V360 e backup) — alçada e caminho das anomalias")}
{bl("Material JBP (SP)")}
{bl("Ações de ruptura pós Black")}
{bl("Pedido de fechamento Hypera — aguardando Wallace",tchip("Hugo D.","A fazer"))}
{bl("Pedido de fechamento Procter — enviar a 1ª parte")}
{bl("Reavaliação de Mounjaro — pedido enviado 10/12",tchip("Hugo B. · ainda aberta","","afazer"),strike=True)}
{bl("Projeto Simulador de Compras (plano B) — reuniões semanais",pill("iniciativa"))}
{bl("Orçamento PME − PMP 2027 — aguardando o comercial")}
{bl("Piloto EO")}
{bl("Apresentação S&amp;OP Jonas")}
{bl("Jobs Databricks rodarem nas férias")}
{bl("Subir metas corrigidas no portal (Kauan)",f'<a href="#" style="flex:none;font-size:12px;font-weight:700;color:#FFFFFF;background:{c["side"]};border-radius:6px;padding:2px 8px;text-decoration:none">→ tarefa</a>',hl=True)}
</ul>
{pop}
</div>'''
main=f'''<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:24px"><div style="display:flex;flex-direction:column;gap:10px">{kicker("EXECUÇÃO · ANOTAÇÕES")}{h1(al("21 pendências")+" vivem só na página Triagem")}{lead("Não aparecem em Tarefas, não têm dono nem prazo. Cada linha vira tarefa sem sair do texto, e a nota guarda o vínculo: o chip mostra quem pegou e se já terminou.")}</div>{btn("+ Página",True)}</div>
<div style="display:grid;grid-template-columns:300px 1fr;gap:20px;align-items:start">{lista}{pg}</div>'''
open(OUT+'Proposta-Anotacoes.dc.html','w').write(page('Proposta — Anotações','Anotações','Sexta, 12 de dezembro',main,1240))

# ================= TRIAGEM
banner=f'<div style="display:flex;justify-content:space-between;align-items:center;gap:16px;background:{c["warnBg"]};border:1px solid {c["warnBd"]};border-radius:10px;padding:12px 16px;font-size:15px"><span><b>5 itens do plano antigo</b> esperam destino: ação, iniciativa ou rotina.</span>{btn("Classificar")}</div>'
hist=f'<table class="lr"><tbody><tr><td style="width:340px;font-weight:600">Revisão do processo de compra via distribuição de zerados</td><td style="width:260px;color:{c["tx2"]}">veio do plano antigo · virou <b style="color:{c["tx"]}">ação</b> em 14/10</td><td style="width:120px;text-align:right">{link("desfazer")}</td></tr><tr><td style="font-weight:600">Reestruturação do motor de pedidos automáticos</td><td style="color:{c["tx2"]}">veio do plano antigo · virou <b style="color:{c["tx"]}">iniciativa</b> em 14/10</td><td style="text-align:right">{link("desfazer")}</td></tr></tbody></table>'
main=f'''<div style="display:flex;flex-direction:column;gap:10px">{kicker("MIGRAÇÃO · TRIAGEM")}{h1("A triagem terminou: "+"49 itens classificados, fila zerada")}{lead("A aba era temporária e hoje mostra uma tela vazia no menu. Ela sai do trilho; a migração vira uma faixa que só aparece quando há item novo, e a decisão fica no histórico de cada tarefa.")}</div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:start">
{card(h2("1 · Fila com itens","no topo de Tarefas")+banner+f'<p style="margin:12px 0 0;font-size:14px;color:{c["tx2"]}">Aparece só quando um plano antigo chega sem destino. Some sozinha quando a fila zera.</p>')}
{card(h2("2 · Fila vazia","hoje")+f'<div style="height:52px;border:1.5px dashed {c["bd"]};border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:14px;color:{c["tx3"]}">nada no topo, nada no menu</div><p style="margin:12px 0 0;font-size:14px;color:{c["tx2"]}">O trilho volta a ter oito destinos. Os KPIs da Triagem (29 ações, 18 iniciativas, 2 rotinas) vão para o histórico.</p>')}
</div>
{card(h2("3 · Onde a decisão fica","na aba Histórico da tarefa")+hist)}'''
open(OUT+'Proposta-Triagem.dc.html','w').write(page('Proposta — Triagem','Tarefas','Sexta, 12 de dezembro',main,660))

# ================= MOBILE
def mobile(title,body,active,h=844):
    tabs=''.join(f'<span style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11px;font-weight:{700 if t==active else 500};color:{c["tx"] if t==active else c["tx3"]}"><span style="width:22px;height:4px;border-radius:2px;background:{col if t==active else "transparent"}"></span>{t}</span>' for t,col in [('Painel',c['side']),('Iniciativas',c['ini']),('Riscos',c['ris']),('Tarefas',c['trab']),('Mais',c['side'])])
    gl=atlas.glyph()
    b=f'''<div style="width:390px;height:{h}px;box-sizing:border-box;background:{c["bg"]};color:{c["tx"]};font-family:'Hanken Grotesk',sans-serif;display:flex;flex-direction:column;overflow:hidden">
<div style="height:56px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 16px;background:{c["side"]};color:#FFFFFF">{gl}<b style="font-family:Bricolage Grotesque;font-size:16px">{title}</b><span style="font-size:12px;color:{c["sideMut"]}">● ok</span></div>
<div style="flex:1;overflow:hidden;padding:18px 16px;display:flex;flex-direction:column;gap:14px">{body}</div>
<div style="height:64px;flex:none;display:flex;align-items:flex-start;padding-top:6px;background:{c["surf"]};border-top:1px solid {c["bd"]}">{tabs}</div></div>'''
    return HEAD.format(title=title)+b+TAIL.format(w=390,h=h)
def mh1(html): return f'<h1 style="margin:0;font-family:Bricolage Grotesque;font-size:28px;line-height:1.1;font-weight:700">{html}</h1>'
def mstats(items):
    out=''
    for n,lab,ale in items:
        out+=f'<div style="background:{c["surf"]};border:1px solid {c["bd"]};border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:2px"><span class="num" style="font-family:Bricolage Grotesque;font-size:24px;font-weight:700;color:{c["al"] if ale else c["tx"]}">{n}</span><span style="font-size:13px;color:{c["tx2"]}">{lab}</span></div>'
    return f'<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">{out}</div>'
def mcard(t,sub,right=''):
    return f'<div style="background:{c["surf"]};border:1px solid {c["bd"]};border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:8px"><b style="font-size:15px;line-height:1.3">{t}</b><span style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px">{sub}{right}</span></div>'
def msec(t,n,col=None,icon='',accent=None):
    alert=col==c['alTx']
    return band_div(t,str(n),'',accent or (c['al'] if alert else c['side']),icon,alert)
def mbtn(t): return f'<a href="#" style="display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border-radius:8px;border:1px solid {c["bd"]};background:{c["chip"]};color:{c["tx"]};text-decoration:none;font-weight:600;font-size:14px;white-space:nowrap">{t}</a>'
def mlink(t): return f'<a href="#" style="color:{c["ini"]};font-weight:600">{t}</a>'
def tarefas_m():
    return (kicker("TAREFAS")+mh1(al("10 mitigações")+" de risco crítico sem dono")+mstats([("58","abertas",False),("3","atrasadas",True),("35","sem dono",True),("55","sem prazo",False)])
      +msec("Sem dono",35,c["alTx"],ico("?",dashed=True,col=c["al"]))
      +mcard("Reestruturação do algoritmo do Estoque Objetivo",pill(f'{bars(4)} risco crítico','risco'),mbtn("Declarar dono"))
      +mcard("Reestruturação do motor de pedidos automáticos",pill(f'{bars(4)} risco crítico','risco'),mbtn("Declarar dono"))
      +msec("Agora",3,None,ico("1",bg=c["side"]))
      +mcard("Escopo de previsão de demanda de médio e longo prazo",state("atr","Atrasada 103 d"),f'<span style="color:{c["tx2"]}">João F.</span>')
      +mcard("Fluxo no Databricks para transferências",state("atr","Atrasada 92 d"),f'<span style="color:{c["tx2"]}">João F.</span>'))
open(OUT+'Mobile-Tarefas.dc.html','w').write(mobile('Tarefas',tarefas_m(),'Tarefas'))
body=(kicker("RISCOS")+mh1(al("13 riscos")+" tratados esperam quem os feche")+mstats([("46","mapeados",False),("13","prontos para fechar",True),("12","sem tratamento",False),("1","mitigado",False)])
  +msec("Pronto para fechar",13,None,ico(st("ok")),c["obj"])
  +mcard("Visão de rupturas só de curto prazo",crit(25),mbtn("Declarar mitigado"))
  +mcard("Compras usam o passado para analisar compras novas",crit(25),mbtn("Declarar mitigado"))
  +msec("Sem tratamento",12,c["alTx"],ico(st("atr")))
  +mcard("Erros na criação de pedidos: prazo e garantia",crit(8),mbtn("+ Ação")))
open(OUT+'Mobile-Riscos.dc.html','w').write(mobile('Riscos',body,'Riscos'))
def lac(cam,n,t,acao):
    return f'<a href="#" style="display:flex;gap:12px;align-items:center;background:{c["surf"]};border:1px solid {c["bd"]};border-radius:12px;padding:10px 14px;text-decoration:none;color:{c["tx"]}"><span class="num" style="font-family:Bricolage Grotesque;font-size:26px;font-weight:700;color:{c["al"]};width:40px">{n}</span><span style="flex:1;display:flex;flex-direction:column;gap:3px">{layerchip(cam)}<span style="font-size:14px">{t}</span></span><span style="color:{c["tx3"]}">›</span></a>'
body=(kicker("PAINEL")+mh1(al("94 elos soltos")+" travam a cadeia")+comece("35 tarefas não têm dono. Atribuir fecha 37% dos elos.")
  +msec("Onde a cadeia quebra",94,None,ico(st("atr")),c["al"])
  +lac('TRABALHO',38,'tarefas sem dono ou atrasadas','')+lac('RISCO',33,'riscos que não sustentam objetivo','')+lac('RISCO',12,'riscos sem tratamento','')+lac('INICIATIVA',9,'iniciativas paradas','')+lac('OBJETIVO',2,'objetivos sem iniciativa ativa',''))
open(OUT+'Mobile-Painel.dc.html','w').write(mobile('Painel',body,'Painel'))
# ---- escuro
from v2 import L
E=L['escuro'];backup=dict(atlas.C)
atlas.C.update(E);atlas.CARD=f'background:{E["surf"]};border:1px solid {E["bd"]};border-radius:14px'
html=mobile('Tarefas',tarefas_m(),'Tarefas').replace('a{color:#2D639A}a:hover{color:#C8401A}',f'a{{color:{E["ini"]}}}a:hover{{color:{E["al"]}}}')
html=html.replace('background:#F3ECF7;color:'+E['ris']+';border:1px solid #E2D3EC',f'background:#241A2E;color:{E["ris"]};border:1px solid #3A2A48')
open(OUT+'Mobile-Tarefas-Escuro.dc.html','w').write(html)
atlas.C.update(backup)
print('ok')
