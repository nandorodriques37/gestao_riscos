# Revisão ponta a ponta — Lote 1: avaliação funcional

Data: 12/12/2026 · Base: produção (gestao-riscos-gamma.vercel.app) + leitura do código.
Classificação: **BUG** (conferido no código), **ATRITO** (uso), **LACUNA** (falta), **EXCESSO** (não se paga).

## 1. Diagnóstico em uma frase

O app tem uma boa cadeia de dados (objetivo → iniciativa → risco → tarefa), mas
**pede mais do que o time preenche** e **responde a mesma pergunta em várias telas**.
O resultado: a tela mais vista é feita de estados vazios e de números que não batem entre si.

## 2. O que os dados de produção mostram

| Fato | Número | Leitura |
|---|---|---|
| Riscos com descrição | 46 de 61 linhas | 15 linhas em branco: lixo do "Adicionar" cancelado |
| Riscos com P × I | 26 de 46 | criticidade não existe para 43% |
| Iniciativas com valor declarado | 0 de 24 | 2 KPIs do Painel e 2 de Objetivos vazios |
| Objetivos com medição | 0 de 6 | "0 de 6 melhorando" é falta de dado, não de avanço |
| Pessoas com capacidade | 0 de 12 | "Ninguém acima da capacidade" sem régua |
| Tarefas abertas sem GUT | 44 de 58 | GUT é dada depois de concluir |
| Tarefas abertas sem prazo | 55 de 58 | — |
| Tarefas abertas sem dono | 35 de 58 | — |
| Nota GUT mais frequente | 125 (máxima) | não discrimina |

## 3. Arquitetura de informação

Quatro perguntas, várias telas:

| Pergunta | Onde aparece hoje |
|---|---|
| O que está quebrado? | Lista de lacunas, Sankey, Rastro, títulos de Riscos e Tarefas |
| O que fazer primeiro? | Priorização **e** Iniciativas (mesma fórmula) |
| Quanto valor? | Painel **e** Objetivos |
| Onde está a exposição? | Riscos › Análise (lê o texto legado, não as mitigações) |

**Proposta: 6 destinos.** Painel (absorve Análise) · Objetivos · Iniciativas (Matriz vira vista) ·
Riscos (Registro + Rastro) · Tarefas · Pessoas. Anotações vai para utilitário (paleta/header) e
Triagem vira banner temporário em Riscos.

## 4. Achados por destino

### Painel
- **BUG · Média** — "Tratamento dos riscos" usa `records` sem `riscosMapeados` (`PainelTab.tsx:159`): conta linha em branco e risco já fechado; diverge da lacuna da mesma tela.
- **BUG · Média** — "Abrir o rastro" abre o modo gravado (em geral a Tabela); `irPara` não aceita modo.
- **ATRITO · Média** — 2 dos 5 KPIs são estados vazios ("Declarar valor", "Declarar exposição"). O primeiro cartão útil está à direita.
- **EXCESSO · Baixa** — ~12 blocos abaixo do Sankey diluem a tese "atenção antes de contador".

### Objetivos
- **ATRITO · Média** — 3 dos 4 KPIs e o bloco "De onde vem o impacto" estão vazios. A tela ensina a preencher antes de informar.
- **ATRITO · Baixa** — "Declarar valor" leva a Iniciativas sem filtro do objetivo.
- **LACUNA · Baixa** — medição não se edita, só se apaga e recria.

### Iniciativas
- **BUG · Média** — desvincular ação (`IniciativaDetalhe.tsx:122`) zera `iniciativa_id` mas mantém `triagem='iniciativa'`: a Triagem reaparece com "Aguardando promoção".
- **BUG · Baixa** — visão "Minhas" vira "sem dono" quando o autor perde a ficha.
- **ATRITO · Média** — marco: status "entregue" e data real são independentes; dá para entregar e continuar atrasado.
- **ATRITO · Baixa** — tile "24 No portfólio" aparece selecionado sem motivo aparente.

### Priorização
- **BUG · Média** — filtro padrão "Todos" ranqueia concluídas; hoje o **nº 1 do ranking é uma iniciativa concluída**.
- **ATRITO · Média** — toda bolha cai na metade superior: metade do gráfico é vazio permanente.
- **EXCESSO · Média** — modo "Riscos" mantém viva a priorização legada (2º campo "Impacto").
- **EXCESSO · Média** — repete a ordenação de Iniciativas.

### Riscos — Registro
- **BUG · Média** — "Adicionar registro" grava linha vazia antes de abrir o modal (`App.tsx:337`). Cancelar deixa lixo (são as 15 linhas em branco).
- **BUG · Média** — KPI "Criticidade crítica" conta sobre todas as linhas (`RegistroTab.tsx:100`), não só as mapeadas: mostra 20, o certo é 19.
- **BUG · Média** — "Desfazer" exclusão recria com outro id; mitigações desvinculadas não voltam.
- **BUG · Média** — completude trata "Não iniciado" (`''`) como vazio e cobra campos legados: "51% preenchido" é pior do que a realidade.
- **ATRITO · Alta** — três estados concorrentes no risco: `status`, `situacao` e tratamento derivado. Ninguém sabe qual diz "resolvido".
- **LACUNA · Média** — responsável do risco é texto, não `dono_id`. Única camada sem dono real.

### Riscos — Rastro e Análise
- **BUG · Média** — recorte do Painel não chega ao Rastro/Análise; banner mente.
- **BUG · Média** — Análise mede "% ações concluídas" pelo status do risco, não das mitigações.
- **ATRITO · Média** — "Riscos críticos" inclui mitigados e descartados.

### Tarefas (decisão tomada: GUT sai)
- **BUG · Média-Alta** — "+ Adicionar tarefa" grava tarefa vazia antes de abrir; cancelar cria elo solto "trabalho sem dono".
- **ATRITO · Alta** — lista abre em "Todos" ordenado por GUT: o topo são concluídas com nota 125.
- **ATRITO · Média** — GUT pede 3 notas; prazo e dono, que importam mais, ficam vazios.
- **ATRITO · Média** — nome digitado errado no responsável cria pessoa nova sem perguntar.
- **Decisão (12/12)** — GUT sai **inclusive o histórico**: colunas `g`, `u`, `t` e a faixa herdada são removidas na implementação, depois de backup.
- **Proposta aprovada** — prioridade em fila **Agora / Próximo / Depois**, com limite de **3 em Agora por pessoa**; sinais automáticos (atrasada, vence em 7 dias, mitiga risco crítico); faixa = seção da lista, raia no quadro; dono e prazo pedidos na criação.

### Pessoas
- **LACUNA · Média** — carga mede só iniciativas; tarefas e mitigações (a maior parte do trabalho) não entram.
- **ATRITO · Baixa** — coluna Área vazia para todos e sublinha "—" sob cada nome.

### Anotações
- **EXCESSO / LACUNA · Média** — ~6,8 mil linhas de editor sem nenhum vínculo com objetivo, iniciativa ou risco. Ou liga (ata → decisão → risco), ou sai do trilho principal.

### Triagem
- **ATRITO · Baixa** — fila vazia, mas a aba continua no trilho. Vira banner.

### Transversal
- **Mobile · Média** — 3 botões de exportação antes do primeiro KPI; Iniciativas escondida em "Mais"; tema ocupa o header.
- **Paleta · Baixa** — objetivo e pessoa só levam à aba, não ao item.
- Salvamento transacional, guards e sincronização: sólidos. Nada a corrigir.

## 5. As 10 mudanças de maior impacto

| # | Achado | Proposta | Sev. |
|---|---|---|---|
| 1 | Três estados no risco | Um estado só: situação (decisão); andamento derivado do tratamento | Alta |
| 2 | Tarefas sem prioridade útil (GUT) | Fila Agora/Próximo/Depois com limite + dono e prazo na criação | Alta |
| 3 | "Adicionar" grava linha vazia | Rascunho local; cria no primeiro Salvar | Média-Alta |
| 4 | Telas cheias de vazio | Estado vazio vira uma linha "falta preencher", não um cartão | Média |
| 5 | Desvínculo reabre a Triagem | Zerar `triagem` junto com `iniciativa_id`, no servidor | Média |
| 6 | Priorização recomenda concluída | Padrão "Ativas"; Matriz vira vista de Iniciativas | Média |
| 7 | Números que não batem (KPI crítico, tratamento, completude) | Uma régua: `riscosMapeados` em todo lugar | Média |
| 8 | Undo de risco perde vínculos | Exclusão lógica | Média |
| 9 | Carga ignora tarefas | Somar trabalho aberto por `dono_id` | Média |
| 10 | Nove destinos sobrepostos | Seis destinos | Média |
