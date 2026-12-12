import sys;sys.path.insert(0,'.')
from atlas import *
from lote4 import tbl,grp,link,pill,filtro,OUT
def faixa(k):
    col={'Agora':c['al'],'Próximo':c['ini'],'Depois':c['tx3']}[k]
    return f'<span style="display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:{c["tx"]}"><span style="width:8px;height:8px;border-radius:2px;background:{col}"></span>{k}</span>'
def slots(n):
    return '<span style="display:inline-flex;gap:4px;vertical-align:middle">'+''.join(f'<span style="width:12px;height:12px;border-radius:3px;background:{c["al"] if n==3 else c["ini"]}"></span>' if k<n else f'<span style="width:12px;height:12px;border-radius:3px;border:1.5px dashed {c["tx3"]};box-sizing:border-box"></span>' for k in range(3))+'</span>'
def pg(nome,n,ag,extra=''):
    right=f'<span style="display:flex;gap:10px;align-items:center;font-size:13px;color:{c["tx3"]}">Agora {slots(ag)} <span style="color:{c["alTx"] if ag==3 else c["tx3"]};font-weight:{700 if ag==3 else 400}">{"cheio" if ag==3 else f"{ag} de 3"}</span>{extra}<span aria-hidden="true">▾</span></span>'
    return f'<tr><th scope="rowgroup" colspan="5" style="padding-top:18px;border-bottom:1px solid {c["bd"]};font-weight:400"><span style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-family:Bricolage Grotesque;font-size:17px">{nome} <span class="num" style="color:{c["tx3"]};font-weight:600">· {n} tarefas</span></b>{right}</span></th></tr>'
def r(t,orig,fx,est):
    return f'<tr><td style="font-weight:600">{t}</td><td>{orig}</td><td>{faixa(fx)}</td><td>{est}</td></tr>'
livre=f'<span style="color:{c["tx3"]};font-size:13px">livre</span>'
rows=pg('João Fernando',6,3)
rows+=r('Escopo de previsão de demanda de médio e longo prazo',livre,'Agora',state('atr','Atrasada 103 d'))
rows+=r('Fluxo no Databricks para análise de transferências',livre,'Agora',state('atr','Atrasada 92 d'))
rows+=r('Curva ABC no app de gestão de abastecimento',livre,'Agora',state('atr','Atrasada 1 d'))
rows+=r('Política de alçada de aprovação de compras',pill(f'{bars(3)} risco alto','risco'),'Próximo',state('afazer','sem prazo'))
rows+=r('Rotina de análise de tendência de vendas',pill('risco'),'Depois',state('afazer','sem prazo'))
rows+=r('Alinhar processo de emissão de pedido Drylock',livre,'Depois',state('afazer','sem prazo'))
rows+=pg('Hugo Braga',7,0)
rows+=r('Enviar pedido de fechamento Mounjaro',livre,'Próximo',state('afazer','sem prazo'))
rows+=r('Controle de entregas de fim de ano',livre,'Depois',state('afazer','sem prazo'))
rows+=r('Ajustar projeção de estoque em 31/12',livre,'Depois',state('afazer','sem prazo'))
rows+=f'<tr><td colspan="4" style="color:{c["tx3"]};font-size:13px">e mais 4 · {link("ver todas")}</td></tr>'
rows+=pg('Hugo Diógenes',4,0)
rows+=r('Organizar fechamento de Hypera',livre,'Próximo',state('afazer','sem prazo'))
rows+=f'<tr><td colspan="4" style="color:{c["tx3"]};font-size:13px">e mais 3 · {link("ver todas")}</td></tr>'
for nome,n in [('Anyelly Batista',3),('Gabriel De Oliveira',3)]:
    rows+=pg(nome,n,0).replace('▾','▸')
rows+=f'<tr><th scope="rowgroup" colspan="5" style="padding-top:18px;border-bottom:1px solid {c["bd"]};font-weight:400"><span style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-family:Bricolage Grotesque;font-size:17px;color:{c["alTx"]}">Sem dono <span class="num" style="color:{c["tx3"]};font-weight:600">· 35 tarefas</span></b><span style="display:flex;gap:12px;align-items:center;font-size:13px"><span style="color:{c["alTx"]};font-weight:600">10 de risco crítico</span>{link("Distribuir →")}<span style="color:{c["tx3"]}">▸</span></span></span></th></tr>'
tab=tbl([('TAREFA',360),('ORIGEM',150),('FILA',110),('ESTADO',170)],rows)
nota=card(f'<b style="font-family:Bricolage Grotesque;font-size:17px">Como o agrupamento funciona</b><ul style="margin:8px 0 0;padding-left:18px;font-size:14px;line-height:1.5;color:{c["tx2"]}"><li>Um grupo por pessoa com tarefa na tela; recolhe pelo ▾.</li><li>Ordem: quem tem atrasada primeiro, depois quem tem risco crítico, depois o nome.</li><li><b style="color:{c["tx"]}">Sem dono</b> fica sempre no fim, com o mesmo número do título.</li><li>No Quadro, vira uma coluna por pessoa; arrastar troca o dono, com confirmação.</li></ul>','18px 20px')
main=f'''<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:24px"><div style="display:flex;flex-direction:column;gap:10px">{kicker("EXECUÇÃO · TAREFAS")}{h1(al("10 mitigações")+" de risco crítico não têm dono")}{lead("A mesma lista, agrupada por pessoa: cada grupo mostra quantas vagas do Agora ela ainda tem. A fila continua visível na coluna Fila.")}</div><div style="display:flex;gap:10px">{seg(["Lista","Quadro"],"Lista")}{btn("+ Tarefa",True)}</div></div>
<div style="display:grid;grid-template-columns:1fr 300px;gap:20px;align-items:start">
<div style="display:flex;flex-direction:column;gap:20px">
{stats([("58","abertas","28 de risco · 30 livres","ABERTAS"),("3","atrasadas","todas de João Fernando","PRAZO",True),("35","sem dono","10 de risco crítico","DONO",True),("55","sem prazo","só 3 têm data","PRAZO")])}
{card(filtro("Pessoa")+tab)}
</div>
<div style="display:flex;flex-direction:column;gap:16px">{comece("João Fernando está com o Agora cheio e 3 atrasadas. Passe uma para Hugo Diógenes, que tem as 3 vagas livres.")}{nota}</div>
</div>'''
open(OUT+'Proposta-Tarefas-Pessoa.dc.html','w').write(page('Proposta — Tarefas por pessoa','Tarefas','Sexta, 12 de dezembro',main,1440))
print('ok')
