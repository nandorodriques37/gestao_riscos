# Plano de implantação — direção Atlas

Origem: canvas "Gestão de Riscos — hoje × proposta" e `docs/revisao/`.
Regra: um lote por vez, com testes verdes (`npm test`, `npm run typecheck`, `npx oxlint`) e validação antes do próximo.

| Lote | Entrega | Risco | Estado |
|---|---|---|---|
| **A** | Fila Agora/Próximo/Depois no servidor: coluna `fila`, limite de 3 por pessoa (422), lib pura, testes. GUT ainda lida, não removida | baixo (coluna nova, aditiva) | **feito** |
| **B** | Tela de Tarefas na fila: seções por faixa, "Declarar dono", agrupar por Fila/Pessoa, sinais, atalhos 1·2·3. GUT some da tela, do CSV e do modal. Dono e prazo obrigatórios na criação | médio | **feito** |
| **C** | Remover o código da GUT (`computeGUT`, `gutTier`, `GutGuide`, faixa herdada) e os testes dela | médio | **feito** |
| **D** | Tokens Atlas: paleta, Bricolage + Hanken, faixas de grupo, barras de criticidade, tema escuro (`tokens.css`, `base.css`) | médio (toca todo o CSS) | **feito** |
| **E** | Shell e Direção: rail petróleo, Painel, Objetivos, Iniciativas lista e matriz | médio | parcial: Iniciativas (marcos) e matriz de dispersão pendentes |
| **F** | Riscos em fila de decisão; Pessoas (concentração, capacidade) | médio | **feito** |
| **G** | Anotações: item vira tarefa; Triagem sai do trilho e vira faixa | médio | **feito** |
| **H** | Celular (cartões, barra inferior) e tema escuro revisados | baixo | parcial: revisão a 390px pendente |
| **I** | Apagar `tasks.g/u/t` do banco, depois de novo backup e de 1 semana sem leitura | **irreversível** | script pronto (`scripts/apagar-gut.ts`), **não executado**; só com ordem sua |

## Backup (antes do lote I)
Cópia de `tasks` com G, U e T tirada em 12/12/2026 (181 tarefas, 120 com nota) e guardada na pasta do Drive do projeto.
Antes do lote I, tirar outra cópia e conferir que nenhuma tela lê as colunas.

## Lote A — o que mudou
- `tasks.fila` (`agora` | `proximo` | `depois`, padrão `depois`, com `check`), criada por `ensureColunasDeVinculo`. Aditiva: nada existente muda de comportamento.
- `api/_tasksDb.ts`: `checarAgora` recusa o Agora sem dono e a 4ª tarefa aberta da mesma pessoa. A regra mora no servidor para duas abas abertas não passarem do limite. Concluída e cancelada liberam a vaga.
- Rotas: `POST /api/tasks` e `PATCH /api/tasks/:id` devolvem **422** com `{ error, code }` (`limite_agora`, `sem_dono`, `fila_invalida`). 409 continua sendo só conflito de versão.
- Editar o título de quem já está no Agora com o Agora cheio continua permitido: a regra só barra o que muda a fila ou o dono.
- `src/lib/filaTarefas.ts`: sinais (atrasada, vence em 7 dias, mitiga risco crítico), vagas, agrupamento. Funções puras.
- Testes: +21 (874 → 895).

## Decisões que o plano assume
- Todas as tarefas existentes ficam em `depois`. O sistema só **sugere** Próximo quando há sinal. Quem escolhe o Agora é o dono, por causa do limite.
- Sem migração automática de G × U × T para a fila: a nota 125 era a mais comum e não separa nada.
