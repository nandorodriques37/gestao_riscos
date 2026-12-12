import sys;sys.path.insert(0,'.')
from atlas import *
from v2 import L
def lum(h):
    h=h.lstrip('#');r=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    r=[x/12.92 if x<=0.03928 else ((x+0.055)/1.055)**2.4 for x in r];return 0.2126*r[0]+0.7152*r[1]+0.0722*r[2]
def cr(a,b):
    A,B=sorted([lum(a),lum(b)],reverse=True);return f'{(A+0.05)/(B+0.05):.1f}'.replace('.',',')
E=L['escuro']
def sw(nome,papel,cl,ce,fundo_c='#FFFFFF',fundo_e=None):
    fundo_e=fundo_e or E['surf']
    return f'''<tr><td style="width:250px"><span style="display:flex;gap:12px;align-items:center"><span style="display:flex"><span style="width:28px;height:28px;border-radius:7px 0 0 7px;background:{cl};border:1px solid {c["bd"]}"></span><span style="width:28px;height:28px;border-radius:0 7px 7px 0;background:{ce};border:1px solid {c["bd"]}"></span></span><b>{nome}</b></span></td><td style="width:460px">{papel}</td><td class="num" style="width:220px;color:{c["tx2"]}">{cl} · {ce}</td><td class="num" style="width:150px">{cr(cl,fundo_c)}:1 · {cr(ce,fundo_e)+':1' if nome!='Petróleo' else 'superfície'}</td></tr>'''
cores=''.join([
 sw('Tinta','Texto principal, número de KPI',c['tx'],E['tx']),
 sw('Tinta 2','Texto de apoio, lead',c['tx2'],E['tx2']),
 sw('Tinta 3','Rótulo em caixa alta, legenda (piso para ≤13px)',c['tx3'],E['tx3']),
 sw('Petróleo','Trilho lateral e botão primário. Estrutura, nunca dado',c['side'],E['side'],fundo_c='#FFFFFF',fundo_e=E['bg']),
 sw('Alerta','Só atraso, perda e elo partido. Se nada está em alerta, a tela não tem laranja',c['alTx'],E['alTx']),
 sw('Objetivo','Camada da cadeia e conclusão',c['obj'],E['obj']),
 sw('Iniciativa','Camada da cadeia, link, estado "em andamento"',c['ini'],E['ini']),
 sw('Risco','Camada da cadeia e barras de criticidade',c['ris'],E['ris']),
 sw('Trabalho','Camada da cadeia. Só marca gráfica: no claro não passa AA como texto',c['trab'],E['trab']),
])
tab=f'<table class="lr"><thead><tr><th style="width:250px">TOKEN · CLARO | ESCURO</th><th style="width:460px">PAPEL</th><th style="width:220px">HEX</th><th style="width:150px">CONTRASTE</th></tr></thead><tbody>{cores}</tbody></table>'
tipo=f'''<div style="display:flex;flex-direction:column;gap:14px">
<div style="display:flex;gap:24px;align-items:baseline"><span style="width:190px;flex:none">{muted("Título · Bricolage 700 · 40")}</span>{h1("21 elos soltos travam a cadeia")}</div>
<div style="display:flex;gap:24px;align-items:baseline"><span style="width:190px;flex:none">{muted("Seção · Bricolage 700 · 21")}</span><b style="font-family:Bricolage Grotesque;font-size:21px">Onde a cadeia quebra</b></div>
<div style="display:flex;gap:24px;align-items:baseline"><span style="width:190px;flex:none">{muted("Cifra · Bricolage 700 · 34")}</span><span class="num" style="font-family:Bricolage Grotesque;font-size:34px;font-weight:700">R$ 1.240.000 · 83 dias</span></div>
<div style="display:flex;gap:24px;align-items:baseline"><span style="width:190px;flex:none">{muted("Texto · Hanken 400 · 16 / 14")}</span><span style="font-size:16px;line-height:1.5;max-width:620px">Nenhum marco delas se move há mais de 80 dias. Tabela usa 14px; apoio, 13px.</span></div>
<div style="display:flex;gap:24px;align-items:baseline"><span style="width:190px;flex:none">{muted("Rótulo · Hanken 700 · 12")}</span>{kicker("DIREÇÃO · OBJETIVOS")}</div></div>'''
estados=' '.join(f'<span style="margin-right:22px">{state(k,t)}</span>' for k,t in [('afazer','A fazer'),('and','Em andamento'),('ok','Concluída'),('atr','Atrasada 12 dias')])
crit=''.join(f'<span style="display:inline-flex;gap:8px;align-items:center;margin-right:22px;font-size:14px">{bars(n)}{t}</span>' for n,t in [(1,'Baixo · ≤4'),(2,'Médio · 5–9'),(3,'Alto · 10–14'),(4,'Crítico · >14')])
camadas=' '.join(f'<span style="margin-right:20px">{layerchip(k)}</span>' for k in LAYER)
comp=f'''<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px">
{card(h2("Estado da tarefa")+f'<div style="font-size:14px">{estados}</div>'+f'<p style="margin:12px 0 0;font-size:13px;color:{c["tx3"]}">Forma + palavra. A cor nunca carrega o estado sozinha.</p>')}
{card(h2("Criticidade do risco")+f'<div>{crit}</div>'+f'<p style="margin:12px 0 0;font-size:13px;color:{c["tx3"]}">Uma cor só, quatro alturas. As faixas do score não mudam.</p>')}
{card(h2("Camadas da cadeia")+f'<div>{camadas}</div>'+f'<p style="margin:12px 0 0;font-size:13px;color:{c["tx3"]}">Cada camada tem a sua cor, usada só no mapa e no chip.</p>')}
{card(h2("Controles")+f'<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">{btn("+ Nova iniciativa",True)}{btn("Exportar CSV")}{seg(["Lista","Matriz"],"Lista")}</div>')}
<div>{stats([("0 de 6","indicadores com leitura","nenhuma medição","MEDIÇÃO",True),("2","com baseline e meta","Ruptura e PME − PMP","PRONTOS")])}</div>
<div style="display:flex;flex-direction:column;gap:14px">{comece("dê data ao próximo marco das 9 em execução.")}<div style="display:grid">{faltam([("Marco com data","3/90"),("Valor de impacto","0/24")])}</div></div>
</div>'''
regras=''.join(f'<li style="margin-bottom:8px">{t}</li>' for t in [
 'Título afirma o achado com número calculado dos dados. Texto fixo só no estado vazio.',
 'Laranja é alarme. Verde só para concluído. Azul de iniciativa também é link.',
 'Cartão branco com borda de 1px e raio 14. Sem sombra, sem degradê, sem vidro.',
 'Dado faltante não vira zero: trilha tracejada, travessão ou o painel "Faltam dados".',
 'Uma chamada "Comece por aqui" por tela, no máximo.',
 'Escuro é tema alternativo com os mesmos papéis; degraus próprios para passar AA.'])
main=f'''<div style="width:1440px;box-sizing:border-box;background:{c["bg"]};color:{c["tx"]};font-family:'Hanken Grotesk',sans-serif;padding:48px 64px;display:flex;flex-direction:column;gap:28px">
<div style="display:flex;flex-direction:column;gap:10px">{kicker("DIREÇÃO VISUAL · ATLAS (ESCOLHIDA)")}{h1("A estrutura fica quieta, o laranja avisa",44)}{lead("Registro de governança, não jornal: superfícies claras, tipografia geométrica com personalidade, cor só onde há decisão. Substitui a direção Livro-razão, que foi para a página Arquivo.")}</div>
{card(h2("Cor e papel")+tab)}
<div style="display:grid;grid-template-columns:1.4fr 1fr;gap:20px">{card(h2("Tipo")+tipo)}{card(h2("Regras")+f'<ul style="margin:0;padding-left:18px;font-size:15px;line-height:1.45">{regras}</ul>')}</div>
{comp}
</div>'''
H=1800
open('../cv/project/Atlas-Direcao.dc.html','w').write(HEAD.format(title='Direção Atlas')+main.replace('display:flex;flex-direction:column;align-self:start"','display:flex;flex-direction:column;align-self:start;box-sizing:border-box;width:100%"')+TAIL.format(w=1440,h=H))
print('ok')
