import sys;sys.path.insert(0,'.')
from atlas import *
OUT='../cv/project/'
def tbl(cols,rows):
    th=''.join(f'<th style="width:{w}px">{t}</th>' for t,w in cols)
    return f'<table class="lr"><thead><tr>{th}</tr></thead><tbody>{rows}</tbody></table>'
def grp(t,n,extra='',col=None,icon='',accent=None,alert=False,unid=''):
    return band_row(6,t,f'{n}{unid}',extra,accent,icon,alert)
def link(t,col=None): return f'<a href="#" style="color:{col or c["ini"]};font-weight:600;font-size:13px;white-space:nowrap">{t}</a>'
def crit(s):
    if s is None: return f'<span style="font-size:13px;color:{c["tx3"]}"><a href="#" style="color:{c["ini"]}">dar nota P × I</a></span>'
    n=1 if s<=4 else 2 if s<=9 else 3 if s<=14 else 4
    lab=['Baixo','Médio','Alto','Crítico'][n-1]
    return f'<span style="display:inline-flex;gap:8px;align-items:center;white-space:nowrap">{bars(n)}<span>{lab} <span class="num" style="color:{c["tx3"]}">{s:g}</span></span></span>'
def pill(t,kind='neutro'):
    st={'neutro':f'background:{c["chip"]};color:{c["tx2"]};border:1px solid {c["bd"]}','risco':f'background:#F3ECF7;color:{c["ris"]};border:1px solid #E2D3EC','al':f'background:{c["alBg"]};color:{c["alTx"]};border:1px solid #F3CDBD'}[kind]
    return f'<span style="display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap;{st}">{t}</span>'

# ================= RISCOS
rows=grp('Pronto para fechar',13,link('Fechar os 6 críticos →'),icon=ico(st('ok')),accent=c['obj'],unid=' riscos')
for s,a,t,dono in [(25,'S&OP','Visão de rupturas só de curto prazo, pouca visão de impactos crônicos','Derylson'),(25,'Abastecimento CD','Compras usam o passado para analisar compras novas','Joel'),(25,'S&OP','Ausência de previsão de vendas para desdobramento estratégico','João F.'),(20,'Abastecimento CD','Agendas de pedidos recusadas pelos CDs',None),(16,'Abastecimento CD','Desabastecimento nas viradas do BID',"João F.")]:
    rows+=f'<tr><td><b>{t}</b><br><span style="font-size:13px;color:{c["tx3"]}">{a}</span></td><td>{crit(s)}</td><td>{state("ok","ação concluída")}</td><td>{dono or link("definir")}</td><td style="text-align:right">{btn("Declarar mitigado")}</td></tr>'
rows+=f'<tr><td colspan="5" style="color:{c["tx3"]};font-size:13px">e mais 8 · {link("ver todos")}</td></tr>'
rows+=grp('Sem tratamento',12,link('Criar plano de ação →'),icon=ico(st('atr')),accent=c['al'],alert=True,unid=' riscos')
for s,a,t in [(8,'Abastecimento CD','Erros na criação de pedidos: prazo e garantia de venda'),(None,'Central de Pedidos','Falta clareza de papéis e responsabilidades'),(None,'Central de Pedidos','Atraso na migração para o CPED')]:
    rows+=f'<tr><td><b>{t}</b><br><span style="font-size:13px;color:{c["tx3"]}">{a}</span></td><td>{crit(s)}</td><td>{state("atr","nenhuma ação")}</td><td>{link("definir")}</td><td style="text-align:right">{btn("+ Ação")}</td></tr>'
rows+=f'<tr><td colspan="5" style="color:{c["tx3"]};font-size:13px">e mais 9, todos sem nota P × I · {link("ver todos")}</td></tr>'
rows+=grp('Em tratamento',20,link('Expandir ▸'),icon=ico(st('and')),accent=c['ini'],unid=' riscos')
rows+=grp('Mitigado',1,link('Expandir ▸'),icon=ico(st('ok')),accent=c['obj'],unid=' risco')
tab=tbl([('RISCO · ÁREA',300),('CRITICIDADE',120),('TRATAMENTO',150),('DONO',80),('',150)],rows)
main=f'''<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:24px"><div style="display:flex;flex-direction:column;gap:10px">{kicker("RISCO · REGISTRO")}{h1(al("13 riscos")+" já foram tratados e ninguém os fechou")}{lead("O plano de ação deles terminou, mas o risco continua aberto. Seis são críticos. Fechar é uma decisão de quem acompanha: a ameaça caiu de fato?")}</div><div style="display:flex;gap:10px">{seg(["Fila","Registro","Análise"],"Fila")}{btn("+ Novo risco",True)}</div></div>
<div style="display:grid;grid-template-columns:1fr 300px;gap:20px;align-items:start">
<div style="display:flex;flex-direction:column;gap:20px">
{stats([("46","riscos mapeados","com descrição","REGISTRO"),("13","prontos para fechar","6 críticos esperam decisão","DECISÃO",True),("12","sem tratamento","11 deles ainda sem nota","COBERTURA"),("1","mitigado confirmado","conta para o comitê","RESULTADO")])}
{card(tab)}
</div>
<div style="display:flex;flex-direction:column;gap:16px">{comece("feche os 3 riscos críticos de S&amp;OP com ação concluída. Cada um leva menos de um minuto.")}{faltam([("Nota P × I","26/46"),("Resposta escolhida","25/46"),("Dono do risco","10/46"),("Exposição em R$","0/46")])}</div>
</div>'''
open(OUT+'Proposta-Riscos.dc.html','w').write(page('Proposta — Riscos','Riscos','Sexta, 12 de dezembro',main,1500))

# ================= TAREFAS
def filtro(g):
    return f'<div style="display:flex;flex-direction:column;gap:10px;margin-bottom:8px"><div style="display:flex;gap:12px;align-items:center"><div style="flex:1;height:38px;border:1px solid {c["bd"]};border-radius:8px;display:flex;align-items:center;padding:0 12px;color:{c["tx3"]};font-size:14px">Buscar tarefa</div>{seg(["Todas","De risco","Livres"],"Todas")}</div><div style="display:flex;gap:12px;align-items:center"><span style="font-size:13px;font-weight:700;color:{c["tx3"]};letter-spacing:0.06em">AGRUPAR POR</span>{seg(["Fila","Pessoa"],g)}<span style="flex:1"></span>{btn("Pessoas: todas")}{btn("Só as minhas")}</div></div>'
def origem(k,t=''):
    if k=='risco': return pill(f'{bars(4)} risco crítico','risco')
    if k=='ini': return pill('iniciativa')
    return f'<span style="color:{c["tx3"]};font-size:13px">livre</span>'
rows=grp('Sem dono',35,link('Distribuir →'),icon=ico('?',dashed=True,col=c['al']),accent=c['al'],alert=True,unid=' tarefas')
for t,o in [('Reestruturação do algoritmo do Estoque Objetivo (Pysha)','risco'),('Reestruturação do motor de pedidos automáticos','risco'),('Revisão do processo de compra via distribuição de zerados','risco'),('Backup do especialista, assistente e estagiário','risco')]:
    rows+=f'<tr><td style="font-weight:600">{t}</td><td>{origem(o)}</td><td>{link("definir")}</td><td>{state("afazer","A fazer")}</td><td style="text-align:right">{btn("Declarar dono")}</td></tr>'
rows+=f'<tr><td colspan="5" style="color:{c["tx3"]};font-size:13px">e mais 31, 6 delas de risco crítico · {link("ver todas")}</td></tr>'
rows+=grp('Agora',3,muted('no máximo 3 por pessoa'),icon=ico('1',bg=c['side']),unid=' tarefas')
for t,d,o in [('Escopo de previsão de demanda de médio e longo prazo','103','livre'),('Fluxo no Databricks para análise de transferências','92','livre'),('Curva ABC no app de gestão de abastecimento','1','livre')]:
    rows+=f'<tr><td style="font-weight:600">{t}</td><td>{origem(o)}</td><td class="num">João F.</td><td>{state("atr",f"Atrasada {d} d")}</td><td style="text-align:right">{btn("Concluir")}</td></tr>'
rows+=grp('Próximo',6,muted('arraste ou tecle 1 · 2 · 3'),icon=ico('2',bg=c['ini']),accent=c['ini'],unid=' tarefas')
for t,dono,o in [('Enviar pedido de fechamento Mounjaro','Hugo B.','livre'),('Organizar fechamento de Hypera','Hugo D.','livre'),('Política de alçada de aprovação de compras','João F.','risco2'),('Report semanal de abastecimento de fralda FP','Anyelly','livre')]:
    oo=pill(f'{bars(3)} risco alto','risco') if o=='risco2' else origem(o)
    rows+=f'<tr><td style="font-weight:600">{t}</td><td>{oo}</td><td>{dono}</td><td>{state("afazer","sem prazo")} {link("definir")}</td><td></td></tr>'
rows+=grp('Depois',14,link('Expandir ▸'),icon=ico('3',bg=c['tx3']),accent=c['tx3'],unid=' tarefas')
tab=tbl([('TAREFA',380),('ORIGEM',150),('DONO',90),('ESTADO',170),('',130)],rows)
slots=''
for nome,n in [('João Fernando',3),('Hugo Braga',0),('Hugo Diógenes',0),('Gabriel',0),('Anyelly',0)]:
    sq=''.join(f'<span style="width:14px;height:14px;border-radius:4px;background:{c["al"] if n==3 else c["ini"]};"></span>' if k<n else f'<span style="width:14px;height:14px;border-radius:4px;border:1.5px dashed {c["tx3"]};box-sizing:border-box"></span>' for k in range(3))
    rows2=f'<span class="num" style="font-size:13px;color:{c["alTx"] if n==3 else c["tx3"]};font-weight:{700 if n==3 else 400}">{"cheio" if n==3 else f"{n} de 3"}</span>'
    slots+=f'<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-top:1px solid {c["bd"]};font-size:14px"><span>{nome}</span><span style="display:flex;gap:10px;align-items:center"><span style="display:flex;gap:4px">{sq}</span>{rows2}</span></div>'
agora=card(h2("Agora, por pessoa")+slots,'18px 20px')
gut=card(f'<b style="font-family:Bricolage Grotesque;font-size:17px">Por que a nota GUT saiu</b><p style="margin:8px 0 0;font-size:14px;line-height:1.5;color:{c["tx2"]}">A nota máxima, 125, era a mais comum: ela parou de separar. A fila usa três sinais que o sistema já sabe: <b style="color:{c["tx"]}">atraso</b>, <b style="color:{c["tx"]}">vence em 7 dias</b> e <b style="color:{c["tx"]}">mitiga risco crítico</b>. O resto é a escolha de quem é dono.</p>','18px 20px')
main=f'''<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:24px"><div style="display:flex;flex-direction:column;gap:10px">{kicker("EXECUÇÃO · TAREFAS")}{h1(al("10 mitigações")+" de risco crítico não têm dono")}{lead("Sem dono, a tarefa não entra na fila de ninguém. As três atrasadas são todas de João Fernando, que já está com o Agora cheio.")}</div><div style="display:flex;gap:10px">{seg(["Lista","Quadro"],"Lista")}{btn("+ Tarefa",True)}</div></div>
<div style="display:grid;grid-template-columns:1fr 300px;gap:20px;align-items:start">
<div style="display:flex;flex-direction:column;gap:20px">
{stats([("58","abertas","28 de risco · 30 livres","ABERTAS"),("3","atrasadas","todas de João Fernando","PRAZO",True),("35","sem dono","10 de risco crítico","DONO",True),("55","sem prazo","só 3 têm data","PRAZO")])}
{card(filtro("Fila")+tab)}
</div>
<div style="display:flex;flex-direction:column;gap:16px">{comece("dê dono às 10 mitigações de risco crítico. Cada uma entra direto no Agora de quem assumir.")}{agora}{gut}{faltam([("Dono","23/58"),("Prazo","3/58")])}</div>
</div>'''
open(OUT+'Proposta-Tarefas.dc.html','w').write(page('Proposta — Tarefas','Tarefas','Sexta, 12 de dezembro',main,1560))

# ================= PESSOAS
MAXD=70
def carga(d):
    if d is None: return f'<span style="font-size:13px;color:{c["tx3"]}">—</span>'
    w=d/MAXD*220
    return f'<span style="display:inline-flex;align-items:center;gap:10px"><span style="position:relative;width:220px;height:10px;border-radius:5px;background:{c["track"]}"><span style="position:absolute;left:0;top:0;bottom:0;width:{w:.0f}px;border-radius:5px;background:{c["ini"]}"></span></span><span class="num" style="font-size:14px;font-weight:600">{str(d).replace(".",",")} d</span></span>'
def agoraq(n):
    return '<span style="display:inline-flex;gap:4px">'+''.join(f'<span style="width:12px;height:12px;border-radius:3px;background:{c["al"] if n==3 else c["ini"]}"></span>' if k<n else f'<span style="width:12px;height:12px;border-radius:3px;border:1.5px dashed {c["tx3"]};box-sizing:border-box"></span>' for k in range(3))+'</span>'
rows=''
for nome,ini,tar,ag,d in [('João Fernando',12,6,3,60.4),('Hugo Diógenes',3,4,0,25.0),('Kauan',4,0,0,21.1),('Hugo Braga',1,7,0,None),('Gabriel De Oliveira',0,3,0,None),('Anyelly Batista',0,3,0,None)]:
    rows+=f'<tr><td style="font-weight:600">{nome}</td><td class="num">{ini}</td><td class="num">{tar}</td><td>{agoraq(ag)}</td><td>{carga(d)}</td><td>{link("declarar")}</td></tr>'
rows+=f'<tr><td colspan="6" style="color:{c["tx3"]};font-size:13px">6 pessoas sem iniciativa nem tarefa aberta: Derylson, Joel, Lis, Louise, Michele, Priscila · {link("ver")}</td></tr>'
tab=tbl([('PESSOA',190),('INICIATIVAS',100),('TAREFAS',90),('AGORA',90),('CARGA DO MÊS · DIAS DE PROJETO',320),('CAPACIDADE',100)],rows)
segs=''.join(f'<span style="flex:{n};background:{col};color:#FFFFFF;font-size:13px;font-weight:700;display:flex;align-items:center;padding-left:10px;white-space:nowrap;overflow:hidden">{lab}</span>' for n,col,lab in [(12,c['ini'],'João Fernando · 12'),(4,'#5B88B8','Kauan · 4'),(3,'#8DAAC8','Hugo D. · 3'),(1,'#B9CBDD','1')])
conc=card(h2("Quem é dono das 20 iniciativas ativas",muted("aprovadas e em execução"))+f'<div style="display:flex;gap:2px;height:32px;border-radius:8px;overflow:hidden">{segs}</div><p style="margin:12px 0 0;font-size:14px;color:{c["tx2"]}">Se João Fernando sair de férias, 60% do portfólio para junto. Kauan e Hugo Diógenes são os próximos naturais.</p>')
main=f'''<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:24px"><div style="display:flex;flex-direction:column;gap:10px">{kicker("EXECUÇÃO · PESSOAS")}{h1("João Fernando é dono de "+al("12 das 20")+" iniciativas ativas")}{lead("A carga dele soma 60 dias de projeto neste mês, mas ninguém declarou capacidade: o sistema não sabe dizer se é demais.")}</div>{btn("+ Pessoa",True)}</div>
<div style="display:grid;grid-template-columns:1fr 300px;gap:20px;align-items:start">
<div style="display:flex;flex-direction:column;gap:20px">{conc}{card(tab)}</div>
<div style="display:flex;flex-direction:column;gap:16px">{comece("declare a capacidade de João Fernando, Hugo Diógenes e Kauan. São os três com carga medida.")}{faltam([("Capacidade mensal","0/12"),("Área","2/12")])}</div>
</div>'''
open(OUT+'Proposta-Pessoas.dc.html','w').write(page('Proposta — Pessoas','Pessoas','Sexta, 12 de dezembro',main,1080))
print('ok')
