from base import *
OUT='/tmp/claude-0/s/808978565505/scratchpad/cv/project/'
B={'painel':'/_blob/6b3e08b6d775d18bfe6bf9d3e8493138','objetivos':'/_blob/99e892ad31e890bfdb86bf0388ec3b0b','iniciativas':'/_blob/ad40582711f8338a64f21a1dfb021f77','priorizacao':'/_blob/dba5274739572a5dbf163546071967ae'}
for k,t in [('painel','Painel'),('objetivos','Objetivos'),('iniciativas','Iniciativas'),('priorizacao','Priorização')]:
    open(OUT+f'Hoje-{t.replace("ç","c").replace("ã","a")}.dc.html','w').write(hoje(t,B[k]))

# ---------- PAINEL
lac=[('TRABALHO','Tarefa aberta sem dono',35,'Tarefas','Atribuir donos'),
     ('RISCO','Risco que não sustenta objetivo',33,'Riscos','Ligar a uma iniciativa'),
     ('RISCO','Risco aberto sem tratamento',12,'Riscos','Abrir os 12'),
     ('INICIATIVA','Iniciativa parada há 30 dias',9,'Iniciativas','Abrir as 9'),
     ('TRABALHO','Tarefa atrasada',3,'Tarefas','Abrir as 3'),
     ('OBJETIVO','Objetivo sem iniciativa ativa',2,'Objetivos','Abrir os 2')]
rows=''
for cam,lab,n,dest,acao in lac:
    w=round(n/35*100)
    rows+=f'''<tr><td style="font-size:12px;letter-spacing:0.08em;font-weight:600;color:{G}">{cam}</td><td style="font-weight:600">{lab}</td><td><span style="display:flex;align-items:center;gap:10px"><span class="n" style="width:26px;text-align:right;font-size:15px;font-weight:600">{n}</span><span style="flex:1;height:8px;background:#E4E5E1"><span style="display:block;height:8px;width:{w}%;background:{INK}"></span></span></span></td><td><a href="#" style="font-weight:600;white-space:nowrap">{acao} ›</a></td></tr>'''
tab=f'''<table class="lr"><thead><tr><th scope="col" style="width:14%">CAMADA</th><th scope="col" style="width:36%">ELO SOLTO</th><th scope="col" style="width:32%">QUANTOS</th><th scope="col" style="width:18%">QUEM RESOLVE</th></tr></thead><tbody>{rows}</tbody></table>'''
def elo(n,lab,solto):
    return f'<div style="flex:1;display:flex;flex-direction:column;gap:4px;border-top:2px solid {INK};padding-top:10px"><span style="font-size:32px;line-height:1;font-weight:800;font-stretch:76%">{n}</span><span style="font-size:14px">{lab}</span><span style="font-size:13px;color:{AL};font-weight:600">{solto}</span></div>'
arrow=f'<span aria-hidden="true" style="align-self:center;font-size:20px;color:{G};padding:0 10px">→</span>'
cadeia=f'<div style="display:flex;align-items:stretch">{elo(6,"objetivos","2 sem iniciativa")}{arrow}{elo(20,"iniciativas ativas","9 paradas")}{arrow}{elo(46,"riscos mapeados","45 soltos")}{arrow}{elo(58,"tarefas abertas","35 sem dono · 3 atrasadas")}</div>'
main=kicker('DIREÇÃO · 12 DE DEZEMBRO DE 2026')+h1(f'<span style="color:{AL}">94 elos soltos</span> travam a cadeia','6 objetivos, 24 iniciativas, 46 riscos e 58 tarefas abertas. Seis tipos de falha, ordenados pelo tamanho.')+ \
 ledger([('21%','dos marcos no prazo','14 de 67 medidos · 2 replanejados',AL),('9 de 9','iniciativas em execução paradas','nenhum marco movido há 80 dias',AL),('7','iniciativas com João Fernando','em execução, acima de todos',INK)])+ \
 h2('Onde a cadeia quebra',f'<span style="font-size:13px;color:{G}">soma 94</span>')+tab+insight('35 tarefas abertas não têm dono. Atribuir dono a elas fecha 37% dos elos soltos de uma vez, e nenhuma depende de outra decisão.')+ \
 h2('A cadeia, de ponta a ponta')+cadeia
side=pend([('Data nos marcos','3/90'),('Valor de impacto','0/24'),('Exposição em R$','0/60'),('Medição de indicador','0/6'),('Capacidade das pessoas','0/12'),('P × I dos riscos','26/46')])
open(OUT+'Proposta-Painel.dc.html','w').write(page('Proposta — Painel','Painel','Direção · Painel',main,side,h=1060))

# ---------- OBJETIVOS
objs=[('Evolução na Maturidade Ferramental','sem indicador','',13,'1 de 10','—',None),
      ('Evolução na Maturidade Processual','sem indicador','',3,'—','—',None),
      ('Evolução na Maturidade Pessoas','Performance Equipe','sem meta',0,'—','31/03/27','sem iniciativa ativa'),
      ('Redução de Ruptura 2026','Ruptura','6,2% → 5,89%',1,'0 de 1','31/12/26',None),
      ('Meta de Ciclo de Estoque 2026','PME − PMP','44 → 41 dias',0,'—','31/12/26','sem iniciativa ativa e sem dono'),
      ('Implantação de metodologia S&amp;OP','Ruptura loja e estoque CD','meta R$ 15 mi',3,'0 de 2','—',None)]
rows=''
for i,(nome,ind,faixa,ativ,neut,prazo,al) in enumerate(objs,1):
    indc=f'<a href="#" style="font-weight:600">Definir indicador ›</a>' if ind=='sem indicador' else f'<span style="display:flex;flex-direction:column;gap:2px"><span>{ind} <span class="n" style="font-size:13px">{faixa}</span></span><a href="#" style="font-size:13px;font-weight:600">sem leitura · registrar ›</a></span>'
    nm=f'<span style="display:flex;flex-direction:column;gap:2px"><span style="font-weight:600">{nome}</span>'+(f'<span style="font-size:13px;color:{AL};font-weight:600;display:flex;gap:6px;align-items:center">{st("atr").replace("16","12",2)}{al}</span>' if al else '')+'</span>'
    rows+=f'<tr><td class="n" style="color:{G}">{i}</td><td>{nm}</td><td>{indc}</td><td class="n">{ativ}</td><td class="n">{neut}</td><td class="n">{prazo}</td></tr>'
tab=f'<table class="lr"><thead><tr><th scope="col" style="width:4%">Nº</th><th scope="col" style="width:32%">OBJETIVO</th><th scope="col" style="width:30%">INDICADOR · HOJE → META</th><th scope="col" style="width:11%">ATIVAS</th><th scope="col" style="width:13%">RISCOS NEUTR.</th><th scope="col" style="width:10%">PRAZO</th></tr></thead><tbody>{rows}</tbody></table>'
ordem=f'<span style="font-size:14px;color:{G};display:flex;gap:16px"><span>Ordenar:</span><a href="#" style="font-weight:700;color:{INK}">Manual</a><a href="#" style="color:{G};text-decoration:none">Progresso</a><a href="#" style="color:{G};text-decoration:none">Prazo</a></span>'
main=kicker('DIREÇÃO · OBJETIVOS')+h1('Nenhum dos 6 indicadores tem leitura','Sem medição não há tendência: "0 de 6 melhorando" hoje é falta de dado, não de avanço. Dois objetivos já têm baseline, meta e prazo, e só esperam o primeiro número.')+ \
 ledger([('0 de 6','indicadores medidos','nenhuma leitura registrada',AL),('2','com baseline, meta e prazo','prontos para medir',INK),('1 de 13','riscos neutralizados','só mitigado confirmado conta',INK)])+ \
 h2('Os seis objetivos',ordem)+tab+insight('Registre a primeira leitura de Ruptura (baseline 6,2%) e de PME − PMP (baseline 44 dias). São os dois objetivos completos, e os dois vencem em 19 dias.')
side=pend([('Leitura do indicador','0/6'),('Indicador definido','4/6'),('Meta numérica','3/6'),('Valor das iniciativas','0/24'),('Dono do objetivo','5/6')])
open(OUT+'Proposta-Objetivos.dc.html','w').write(page('Proposta — Objetivos','Objetivos','Direção · Objetivos',main,side,h=1100))

# ---------- INICIATIVAS
def steps(feitos,total,venc=False):
    s=''
    for k in range(total):
        if k<feitos: s+=f'<span style="width:9px;height:9px;background:{INK}"></span>'
        elif k==feitos and venc: s+=f'<span style="width:9px;height:9px;background:{AL}"></span>'
        else: s+=f'<span style="width:9px;height:9px;box-sizing:border-box;border:1px solid {INK}"></span>'
    return f'<span style="display:inline-flex;gap:3px" aria-label="{feitos} de {total} marcos">{s}</span>'
ini=[('Algoritmo de Estoque Objetivo por SKU e CD','João Fernando','atr','Marco vencido','Curva de criticidade por categoria','31/08',True,2,5,'6,00'),
     ('Automação da Geração de Pedidos de Compra','João Fernando','atr','Parada há 83 dias','Mapeamento das regras de disparo','—',False,0,5,'6,00'),
     ('Sistema de Simulação de Compras e Projeção','João Fernando','atr','Parada há 83 dias','Motor de projeção por SKU e CD','—',False,0,5,'6,00'),
     ('Torre de Controle de Abastecimento e S&amp;OP','João Fernando','atr','Parada há 83 dias','Bloco Estoque e Compras','—',False,2,6,'5,67'),
     ('Criar POWER BI de Ciclo de Estoque (PME − PMP)','Kauan','afazer','Aprovada','Dicionário de PME e PMP','—',False,0,3,'5,50'),
     ('Criar sistema de transferências entre CDs','João Fernando','afazer','Aprovada','Regra de desbalanceamento','—',False,0,4,'5,33'),
     ('Desenvolvimento de BI de Ruptura Projetada','Kauan','afazer','Aprovada','Regra de cálculo da ruptura','—',False,0,4,'4,80'),
]
rows=''
for nome,dono,s,sit,marco,data,venc,f,t,pr in ini:
    cs=AL if s=='atr' else INK
    rows+=f'<tr><td style="font-weight:600">{nome}</td><td>{dono.replace("João Fernando","João F.")}</td><td><span style="display:flex;gap:8px;align-items:center;white-space:nowrap;color:{cs};{"font-weight:600;" if s=="atr" else ""}">{st(s)}{sit}</span></td><td><span style="display:flex;flex-direction:column;gap:2px"><span>{marco}</span><span class="n" style="font-size:13px;color:{AL if venc else G}">{data if data!="—" else "sem data"}</span></span></td><td>{steps(f,t,venc)}</td><td class="n" style="text-align:right">{pr}</td></tr>'
tab=f'<table class="lr"><thead><tr><th scope="col" style="width:29%">INICIATIVA</th><th scope="col" style="width:10%">DONO</th><th scope="col" style="width:21%">SITUAÇÃO</th><th scope="col" style="width:20%">PRÓXIMO MARCO</th><th scope="col" style="width:12%">MARCOS</th><th scope="col" style="width:8%;text-align:right">PRIOR.</th></tr></thead><tbody>{rows}</tbody></table>'
def tabs(active):
    out=''
    for t in ['Lista','Matriz']:
        a=t==active
        out+=f'<a href="#" style="font-size:15px;padding:8px 0;text-decoration:none;{"font-weight:700;box-shadow:inset 0 -2px 0 #14161A;" if a else "color:#5F646C;"}">{t}</a>'
    return f'<div style="display:flex;gap:24px;border-bottom:1px solid {RU}">{out}</div>'
visoes=f'''<div style="display:flex;flex-wrap:wrap;gap:20px;align-items:center;font-size:14px"><span style="color:{G}">Visões:</span><a href="#" style="font-weight:700;color:{INK}">Em risco <span class="n">19</span></a><a href="#" style="color:{G};text-decoration:none">Minhas</a><a href="#" style="color:{G};text-decoration:none">Este trimestre <span class="n">18</span></a><a href="#" style="color:{G};text-decoration:none">Todas ativas <span class="n">20</span></a><span style="flex:1"></span><span style="border-bottom:1px solid {INK};min-width:220px;padding:6px 0;color:{G}">Buscar iniciativa ( / )</span></div>'''
main=kicker('DIREÇÃO · INICIATIVAS')+h1(f'<span style="color:{AL}">Todas as 9</span> iniciativas em execução estão paradas','Nenhum marco delas se move há mais de 80 dias. E só 3 dos 90 marcos têm data: sem data, nada atrasa, só para. As 3 concluídas saem da lista por padrão.')+ \
 tabs('Lista')+visoes+h2('Evolução na Maturidade Ferramental',f'<span style="font-size:13px;color:{G}">13 ativas · 7 na visão</span>')+tab
side=pend([('Valor de impacto','0/24'),('Marco com data','3/90'),('Dias de esforço','0/24'),('Objetivo vinculado','24/24')])
open(OUT+'Proposta-Iniciativas.dc.html','w').write(page('Proposta — Iniciativas','Iniciativas','Direção · Iniciativas · Lista',main,side,h=1120))

# ---------- MATRIZ
quad=[('Ganho rápido','alto impacto · baixo esforço',7,True),('Grandes apostas','alto impacto · alto esforço',14,False),('Baixa prioridade','baixo impacto · baixo esforço',0,False),('Não compensa','baixo impacto · alto esforço',0,False)]
qh=''
for t,d,n,hl in quad:
    qh+=f'<a href="#" style="text-decoration:none;display:flex;flex-direction:column;gap:4px;padding:16px;border:1px solid {INK if hl else RU};background:{"#FFFFFF" if hl else "transparent"};box-shadow:{"inset 0 3px 0 #14161A" if hl else "none"}"><span style="font-size:36px;line-height:1;font-weight:800;font-stretch:76%;color:{INK if n else "#8E9189"}">{n}</span><b style="font-size:15px">{t}</b><span style="font-size:13px;color:{G}">{d}</span></a>'
grid=f'<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;max-width:560px">{qh}</div>'
rk=[('Projeção de Ocupação dos Centros de Distribuição','Kauan',2,3.5,4.5,'6,25',True),('Migrar tratativas de entrada de NF via Fluig','Hugo Braga',4,5,5,'6,25',False),
    ('Algoritmo de Estoque Objetivo por SKU e CD','João Fernando',5,5,5,'6,00',False),('Motor de Previsão de Vendas em Python','João Fernando',5,5,5,'6,00',False),
    ('Torre de Controle de Abastecimento e S&amp;OP','João Fernando',3,5,4,'5,67',False),('Criar POWER BI de Ciclo de Estoque','Kauan',1,3,2.5,'5,50',True),
    ('BI de abastecimento e gestão de estoque','João Fernando',1.5,3.5,3,'5,33',True)]
rows=''
for i,(n,d,e,im,g,p,gr) in enumerate(rk,1):
    tag=f'<span style="font-size:12px;font-weight:600;letter-spacing:0.06em;border:1px solid {INK};padding:1px 6px">GANHO RÁPIDO</span>' if gr else ''
    rows+=f'<tr><td class="n" style="color:{G}">{i}</td><td><span style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span style="font-weight:600">{n}</span>{tag}</span></td><td>{d}</td><td class="n">{str(e).replace(".",",")}</td><td class="n">{str(im).replace(".",",")}</td><td class="n">{str(g).replace(".",",")}</td><td class="n" style="text-align:right;font-weight:600">{p}</td></tr>'
tab=f'<table class="lr"><thead><tr><th scope="col" style="width:5%">#</th><th scope="col" style="width:43%">INICIATIVA ATIVA</th><th scope="col" style="width:16%">DONO</th><th scope="col" style="width:9%">ESF.</th><th scope="col" style="width:9%">IMP.</th><th scope="col" style="width:9%">GRAV.</th><th scope="col" style="width:9%;text-align:right">PRIOR.</th></tr></thead><tbody>{rows}</tbody></table>'
main=kicker('DIREÇÃO · INICIATIVAS')+h1('7 ganhos rápidos, e nenhuma iniciativa de baixo impacto','Prioridade = impacto ÷ esforço + gravidade, só sobre as 21 em aberto. Todas foram avaliadas com impacto acima de 2,5: a matriz hoje só separa por esforço.')+ \
 tabs('Matriz')+grid+insight('Projeção de Ocupação dos CDs: prioridade 6,25 com esforço 2, já em execução com Kauan. A outra 6,25, Fluig, custa o dobro.')+h2('Fila de prioridade',f'<span style="font-size:13px;color:{G}">7 de 21 · ver todas ›</span>')+tab
side=pend([('Impacto com critério escrito','0/21'),('Esforço em dias','0/21'),('Valor de impacto','0/21')],'FALTA PARA A MATRIZ SEPARAR MELHOR')
open(OUT+'Proposta-Matriz.dc.html','w').write(page('Proposta — Iniciativas, Matriz','Iniciativas','Direção · Iniciativas · Matriz',main,side,h=1240))
print('ok')
