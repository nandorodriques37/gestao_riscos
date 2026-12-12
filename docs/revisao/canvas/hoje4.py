import sys;sys.path.insert(0,'.')
from atlas import hoje
import json
OUT='../cv/project/'
B={'registro':'/_blob/e72695be911de2eda61a1aa10b16707d','tarefas':'/_blob/54af3c81f0c58a0ab044b36e291488cc','pessoas':'/_blob/707f90832d09e68ef5b447d8a348cac9','anotacoes':'/_blob/c9ea99db4a6f27e25692f14833c760c3','triagem':'/_blob/d69351e6425b460baa24273ebb503b6b','m-painel':'/_blob/9d025a54dff1dd697b5c3ed3fc379f95','m-tarefas':'/_blob/22257042c9df2fa988ce74769280212d','m-registro':'/_blob/b776703b3c8d664268d9e4a33587a30e'}
for k,t in [('registro','Riscos'),('tarefas','Tarefas'),('pessoas','Pessoas'),('anotacoes','Anotações'),('triagem','Triagem')]:
    open(OUT+f'Hoje-{t.replace("ç","c").replace("õ","o")}.dc.html','w').write(hoje(t,B[k]))
for k,t in [('m-painel','Painel no celular'),('m-tarefas','Tarefas no celular'),('m-registro','Riscos no celular')]:
    open(OUT+f'Hoje-M-{k[2:]}.dc.html','w').write(hoje(t,B[k],w=390,h=664))
p=OUT+'canvas.json';d=json.load(open(p));b=d['boards'];n=d['notes']
rows=[('Riscos','Hoje-Riscos','Proposta-Riscos',1440,'Riscos · fila de decisão'),('Tarefas','Hoje-Tarefas','Proposta-Tarefas',1440,'Tarefas · fila Agora / Próximo / Depois, sem GUT'),('Pessoas','Hoje-Pessoas','Proposta-Pessoas',1080,'Pessoas · concentração e capacidade'),('Anotacoes','Hoje-Anotacoes','Proposta-Anotacoes',1240,'Anotações · pendência vira tarefa'),('Triagem','Hoje-Triagem','Proposta-Triagem',660,'Triagem · sai do menu, vira faixa')]
y=5960
for i,(k,h,pr,ph,tit) in enumerate(rows):
    b[h+'.dc.html']={'x':0,'y':y,'w':1440,'h':900,'title':'Hoje — '+tit.split(' · ')[0],'page':'telas'}
    b[pr+'.dc.html']={'x':1520,'y':y,'w':1440,'h':ph,'title':'Proposta — '+tit,'page':'telas'}
    n[f'r{4+i}']={'x':0,'y':y-260,'text':tit,'kind':'title1','maxW':2960,'page':'telas'}
    d['order']+= [h+'.dc.html',pr+'.dc.html']
    y+=max(900,ph)+300
d['pages'].insert(2,{'id':'celular','name':'Celular: hoje × proposta'})
for i,(h,pr,t) in enumerate([('Hoje-M-painel','Mobile-Painel','Painel'),('Hoje-M-tarefas','Mobile-Tarefas','Tarefas'),('Hoje-M-registro','Mobile-Riscos','Riscos')]):
    x=i*900
    b[h+'.dc.html']={'x':x,'y':0,'w':390,'h':664,'title':'Hoje — '+t,'page':'celular'}
    b[pr+'.dc.html']={'x':x+450,'y':0,'w':390,'h':844,'title':'Proposta — '+t,'page':'celular'}
    d['order']+=[h+'.dc.html',pr+'.dc.html']
b['Mobile-Tarefas-Escuro.dc.html']={'x':2700,'y':0,'w':390,'h':844,'title':'Proposta — Tarefas, tema escuro','page':'celular'}
d['order'].append('Mobile-Tarefas-Escuro.dc.html')
n['c1']={'x':0,'y':-260,'text':'Celular — hoje à esquerda, proposta à direita','kind':'title1','maxW':3100,'page':'celular'}
json.dump(d,open(p,'w'),ensure_ascii=False)
print(len(b))
