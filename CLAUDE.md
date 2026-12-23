# CLAUDE.md — Gestão da Matriz de Risco

Instruções persistentes para implementar e evoluir este projeto.

## O que é
App web de página única para **direção e execução**, organizado pela cadeia
**objetivo → iniciativa → risco → tarefa**. Sete destinos no trilho, em três
grupos — Direção (Painel, Plano, Iniciativas), Risco (Riscos) e Execução
(Tarefas, Pessoas, Anotações) — mais a Triagem temporária da migração,
que só entra no menu enquanto a fila tem item, há promoção pendente, a migração
não começou ou `#tab=triagem` está aberto (`triagemNoMenu`, `lib/triagem.ts`).
Com a fila zerada ela vira a faixa `FaixaTriagem` no topo de Tarefas. Riscos
abre na **Fila de decisão** (`RegistroTab/FilaRiscos.tsx`: pronto para fechar,
sem tratamento, em tratamento, mitigado, aceito).

O **Painel** abre com a faixa "Comece por aqui" e uma linha de números, só os
que têm dado; depois mostra **onde a cadeia quebra** — todo elo solto (objetivo
sem iniciativa, iniciativa sem marco, risco sem tratamento, risco que não
sustenta objetivo, trabalho sem dono ou atrasado) numa lista só, em que a linha
leva a quem resolve —, com "Faltam dados" ao lado, e só então **a cadeia, de
ponta a ponta**, como um fluxo (`SankeyCadeia`): quatro colunas, faixas entre
vizinhas e, em coral, o toco de cada ponta solta, com o mesmo número da lista de
atenção. "Origem e vetor" e "Atividade recente" nascem recolhidas, no fim. A
atenção vem antes dos contadores de propósito: contador é contexto, elo partido
é decisão.

## Fonte da verdade do design
- `design_handoff_matriz_risco/README.md` — especificação completa (modelo de dados, fórmulas, telas, tokens, interações, estado). **Leia antes de implementar qualquer coisa.**
- `design_handoff_matriz_risco/Matriz de Risco.dc.html` — protótipo hifi de referência (UI + lógica).
- `design_handoff_matriz_risco/RiskData.js` — dados iniciais e listas.
- `design_handoff_matriz_risco/screenshots/` — capturas das três abas.

Os `.dc.html` são **referência de design, não código de produção**. Recrie no framework do codebase.

## Stack
- **React + TypeScript** (a lógica do protótipo mapeia quase 1:1). Componentes: `TopBar`, `PainelTab`, `ObjetivosTab` (Plano), `IniciativasTab`, `RegistroTab`, `GraficosTab`, `TarefasTab`, `EditModal`.
- **Backend:** dados centralizados em Postgres (Neon), com executor `Sql` injetável em `api/_db.ts`. A entrada serverless única é `api/index.ts`; `vercel.json` encaminha `/api/:path*` a ela e `api/_router.ts` despacha pelos caminhos públicos. O servidor local usa o mesmo roteador. Os módulos auxiliares começam com `_` para não gerar funções avulsas. Consultas simples usam HTTP; operações compostas usam `Sql.transaction` com `Pool` e WebSocket, com commit ou rollback na mesma conexão.
- **Salvamento e sincronização:** os formulários usam rascunho e confirmação explícita, preservam a versão da abertura e mantêm o texto em caso de erro. `useStoredCollection` concentra cache, leituras protegidas contra respostas antigas e a fila de debounce por registro das edições rápidas. `usePortfolio` confirma cada alteração antes de atualizar a coleção. `dataSync` invalida riscos, tarefas e portfólio entre si. Cache local nunca equivale a confirmação do servidor.
- **Operações compostas:** `api/_operacoes.ts` salva risco + plano e cria iniciativa + vínculo em transações idempotentes, com chave e assinatura em `operacoes_app`. A mesma chave só pode repetir o mesmo pedido; a resposta confirmada é reutilizada. A validação das versões e a auditoria fazem parte da transação. Uma falha não pode confirmar só metade do formulário.
- **Anexos de imagem (tarefas):** tabela própria `task_attachments` (`api/_attachmentsDb.ts`), nunca coluna em `tasks` — a aba faz polling e os bytes não podem viajar no `GET /api/tasks`, que carrega só o metadado (`anexos`). Os bytes saem por `GET /api/tasks/:id/anexos/:anexoId`, com cache imutável, e vão direto no `src` de um `<img>`. O cliente reduz a imagem antes de subir (`src/lib/imageAttachments.ts`: teto de 1600px e 3 MB, re-encode em WebP); o servidor revalida formato e tamanho. Anexo **não** é campo de `Task`: entra e sai por endpoint próprio, fora do PATCH com debounce.
- **Anotações (páginas em blocos):** `notas` é entidade da fábrica, servida por
  `/api/portfolio/notas` com versão e 409, mas fica **fora** do
  `PortfolioBundle` — texto longo não vai no polling de 15s. Mora em
  `api/_notasDb.ts`; a regra entra em `validarNota`, chamada por
  `validarEntidade`. `conteudo` é o JSON do editor serializado; busca e trecho
  derivam dele, sem coluna paralela. Imagem colada é nó do documento com `src`
  **relativo à própria página** (`/api/notas/:id/imagens/:imagemId`, regra pura
  em `src/lib/notaImagens.ts`): nunca `data:`, `blob:`, URL de fora ou de outra
  página — o servidor recusa. Os bytes ficam em `nota_imagens` (cascade com a
  página), entram por `POST` e saem por `GET` com cache imutável e `nosniff`
  (`api/_notaImagensRoute.ts`), como os anexos. Não há DELETE: remover o bloco é
  edição desfazível, então a imagem só sai pela varredura (`varrerImagensOrfas`,
  a cada gravação com `conteudo`) depois de **24 h fora do documento** —
  contadas de quando saiu (`orfa_desde`), nunca do upload, senão a imagem
  colada anteontem morre na mesma gravação que a removeu e o Ctrl+Z volta vazio. Documento
  vazio ou ilegível nunca varre. A validação de formato e teto é uma só
  (`validarImagem`), com a lista de cada lado: notas sem AVIF. O cliente reduz
  com o mesmo `prepareAttachment` dos anexos, mas a 2400px e WebP 0,9 (letra
  miúda de print).
- **Aba Anotações:** `useNotas` mora no `App`, como `useTasks` (gravação
  pendente não morre quando a aba desmonta), e fica **fora** do relógio de
  15s: relê ao entrar na aba e quando a janela volta ao foco. O editor é
  documento, não formulário — **salvamento automático**: `onChange` no máximo a
  cada 300 ms, gravação ~600 ms depois, em série por página. O editor
  (`key={nota.id}`) lê `nota.conteudo` só ao montar e no "Carregar a dela";
  **nunca se recarrega sozinho** com a versão do servidor, senão um 409 apagaria
  o texto de quem digita. O 409 vira a faixa "Outra pessoa editou esta página"
  (Manter a minha / Carregar a dela). Texto recusado (409, 404, 400) sai da fila
  mas fica em `naoSalvas`, no `App` — inclusive o de página já fechada —, e o
  guard de saída e o `beforeunload` perguntam antes de perdê-lo. 4xx definitivo
  (fora 408/409/429) não é reenviado: a tela mostra a mensagem do servidor, e o
  404 oferece "Recriar com o meu texto". O cache das notas guarda **só o que o
  servidor confirmou** (`confirmedCache`). Link direto para página que a tela
  ainda não leu relê a lista uma vez antes de dizer "Esta página não existe
  mais". Lista e página lado a lado só a partir de 961px (`DUAS_COLUNAS`, o
  mesmo corte de `notas.css`): abaixo disso a coluna de texto ficava com ~33
  caracteres por linha, e vale lista → página com "‹ Páginas". O título é um
  `<textarea>` que cresce e nunca corta.
- **Página aberta é `PaginaNota`, e pode haver duas.** A aba decide QUAL
  página abre (URL, conferência do link, escolha automática); `PaginaNota`
  cuida do resto — texto local, conflito, texto retido, guards de saída,
  Fixar/Excluir/Recriar. Com as duas colunas (`DUAS_COLUNAS`), "Abrir abaixo"
  na lista divide a tela: `notaAbaixo` na URL, cada metade com meia altura e
  corpo que rola sozinho, o de baixo com o × de fechar. **Uma página nunca
  troca de metade nem aparece nas duas** — o texto local mora na instância, e
  dois editores na mesma página disputariam o texto; a escolha automática e a
  vizinha de quem foi excluída pulam a de baixo. Guards recebem o **destino**
  (`canNavigate(destino)`): a página que a navegação deixa na mesma metade
  não pergunta (`ficaNaTela`), inclusive o envio de imagem do editor; sem
  destino, todo guard pergunta como antes. Abaixo de 961px a tela mostra uma
  página só, mas a de baixo continua **montada e escondida pelo CSS**:
  estreitar a janela não passa pelos guards, e desmontar levaria junto um
  texto retido.
- **Zoom de leitura** (`lib/zoomNota.ts`): A− · 100% · A+ no cabeçalho, cinco
  degraus, preferência do navegador de quem lê (nunca da página). Só o texto
  do documento escala (`--nota-zoom` por `data-zoom`); margens, alça e barras
  ficam no tamanho da interface.
- **Editor das Anotações:** TipTap **3.31.4 exato em todo `@tiptap/*`** — um
  só `@tiptap/core` no `npm ls`; versão solta duplica o núcleo. A alça "+ ⋮⋮"
  é própria (`AlcaBloco`, `moverBloco.ts`) porque o drag-handle oficial puxa
  `yjs`. Os blocos do menu "/" são uma lista só, `src/lib/blocosNota.ts`, que a
  barra de formato do toque também lê. Quem formata é a bolha sobre a seleção
  (`BolhaFormato`) ou, na faixa de toque (`FAIXA_TOQUE`, a mesma do bloco de
  `tokens.css`), a barra acima do teclado (`BarraFormatoMovel`) — nunca as
  duas. A barra segue o `visualViewport` e, enquanto aparece, tira a
  `.nav-bottom` por `:has()`, empurra o snackbar para cima dela
  (`--nota-formato-topo`) e limita o menu "/" (`janelaVisivel`); é o único
  lugar que muda as margens de rolagem do ProseMirror. Sub-item de lista é o
  Tab/Shift+Tab do próprio TipTap; o teclado do celular não tem Tab, então a
  barra mostra "Transformar em sub-item" e "Voltar um nível" só com o cursor
  numa lista. O nível se lê pelo marcador (1 → a → i; • → ◦ → ▪), em
  `notas-editor.css`. O que vira `<a href>` é
  `src/lib/links.ts` (só http(s) e mailto), lido pelo editor e pela bolha.
  Imagens: o item acima. Remover o bloco de imagem **não** pede confirmação — é
  a exceção a `useConfirmacao`, porque o Ctrl+Z o traz de volta (é para isso
  que a varredura espera 24 h).
- **Portfólio (objetivo → iniciativa → marco):** seis entidades (`pessoas`, `objetivos`, `medicoes`, `iniciativas`, `marcos`, `acoes_risco`) sobre a fábrica genérica `api/_table.ts`, atendidas por `api/_portfolioRoute.ts` através do roteador único. Não recriar uma entrada de função por profundidade: os antigos PATCH/DELETE que falhavam na borda agora mantêm a URL pública via rewrite, sem catch-all de arquivos. O front lê o pacote por `GET /api/portfolio` e `usePortfolio`; as métricas são funções puras em `src/lib/portfolioMetrics.ts`. Regra de integridade nova entra em **`validarEntidade`** (`api/_portfolioDb.ts`), compartilhada pelos dois ambientes.
- **Marco tem três campos de texto, e eles não se substituem:**
  `criterio_aceite` (como se verifica a entrega), `motivo_replanejamento` (por
  que a data mudou — o servidor **exige** ao mover `data_plano_atual` de uma
  data já gravada) e `obs`, nota livre para o contexto que não cabe nos dois.
  `obs` fica fora de `CAMPOS_AUDITADOS` de propósito: a trilha guarda o que
  alguém pode ser cobrado depois, não observação que só um humano lê.
- **Medição de objetivo:** `medicoes` é uma linha por leitura do indicador, nunca um campo `valor_atual` — sobrescrever o valor apaga a tendência, que é o que interessa. `progressoObjetivo` deriva atual, % do caminho e tendência; a direção da melhora sai dos próprios números (meta menor que baseline = descer é melhorar), sem campo de "quanto menor melhor".
- **Resultado-chave (KR), Lote 2 do Plano:** `krs` é entidade da fábrica
  (`/api/portfolio/krs`, no `PortfolioBundle`), de 1 a `LIMITE_KRS` (3) por
  objetivo — o servidor recusa o quarto. O indicador único do objetivo virou
  o KR 1 pela migração `krsDoIndicador` (`api/_migracaoKrs.ts`, marca
  `krs_do_indicador_v1`): copia indicador, partida, meta e prazo, a partida
  da trilha é a primeira leitura, e liga as leituras ao KR. As colunas do
  objetivo **não foram apagadas**. Leitura (`medicoes.kr_id`, cascade) sem
  `kr_id` conta para o PRIMEIRO KR do objetivo (`leiturasPorKr`) — é o que
  mantém certa a tela que ainda grava só `objetivo_id`. O KR não muda de
  objetivo. `iniciativas.kr_id` (`set null`) é sempre um KR do próprio
  objetivo: o servidor recusa o de outro, então "ao vincular, a iniciativa
  passa para o objetivo do KR" é a tela mandando os dois campos juntos.
  Vincular é declaração do gestor: a migração **não** liga iniciativa a KR.
  Regras puras em `src/lib/planoKr.ts`, sobre `fracaoDoCaminho`
  (`portfolioMetrics.ts`, a mesma régua de `progressoObjetivo`):
  - **Confiança é calculada, nunca declarada** (`ritmoDoKr`): trilha reta da
    partida à meta no prazo; "esperado" é quanto dela o tempo cobriu HOJE.
    No ritmo (andou o esperado ou mais, ou bateu a meta), Atenção (até
    `PONTOS_ATENCAO` = 15 pontos atrás), Em risco, Sem leitura, Meta vaga
    (falta título, partida, meta ou prazo, ou partida = meta). Leitura
    vencida passa de `DIAS_LEITURA_VENCIDA` (45).
  - **Pinos de revisão** (`revisaoDoPlano`), regra fixa, ordem da pauta:
    meta vaga, lacuna (só iniciativa ABERTA do PRÓPRIO objetivo move o KR),
    vínculo fraco, leitura (não para KR com meta vaga), datas (fim vencido,
    fim antes do início, aprovada com início passado), dono. Escopo:
    objetivos ativos e seus KRs; iniciativas abertas (backlog conta) de
    qualquer objetivo. Devolve chave e id; o texto é da tela (Lote 3).
- **Aba Plano (Lote 3, 12/2026) — é a antiga Objetivos:** o id da aba
  continua `objetivos`; o rótulo no trilho é "Plano". Título por
  `tituloDoPlano` e faixa "Confiança dos N KRs" (`Composicao`, séries
  `conf_*` — `risco` já era a série da camada) contam pela MESMA
  `contarConfianca(ritmosDoPlano(...))`. Duas vistas (`plano.vista`), trocadas
  no cabeçalho ("Revisão · N"); a faixa do plano (`ResumoPlano`) e "Faltam
  dados" são só da Árvore, e a Revisão tem título próprio (`tituloDaRevisao`):
  **Árvore** — uma linha por objetivo, com o KR 1 em três células (o que é, onde
  está, confiança); o que falta nele é o próprio link ("Definir KR →", "Falta
  ponto de partida →", "Registrar 1ª leitura →"). O detalhe abre com
  `KrsDoObjetivo` (régua, ritmo, o que move, leitura, vínculo) acima de
  Impacto e Riscos — e **Revisão** (`RevisaoPlano`), os pinos de
  `revisaoDoPlano` por tipo, com o texto e o verbo de `planoUi.ts`
  (`acaoDoPino`). O objetivo **não edita mais o indicador**: indicador,
  unidade, baseline e meta saíram do `ObjetivoModal` e as colunas ficam
  congeladas. Progresso e tendência da linha são do KR 1
  (`progressoPeloKr`); **pronto para atingir = todo KR com 100%**; "sem
  número" = sem KR (`semIndicador`) ou com KR e sem leitura. Leitura é
  sempre de um KR (`MedicaoModal` grava `kr_id`). Vincular manda `kr_id` e
  `objetivo_id` juntos; excluir KR confirma com as leituras que vão junto
  e relê o pacote (cascade no servidor).
- **Aba Iniciativas (Lote 4 do Plano, 12/2026):** visões Todas · Minhas ·
  Fim vencido · Paradas · Sem KR · Este trimestre (`naVisao`, a mesma regra
  conta e filtra; Paradas = `zumbis`; visão gravada que não existe mais volta
  a Todas). A linha diz **que KR move** ("Move KR n · título") ou, quando o
  objetivo tem KR para escolher, oferece "Não move KR · escolher →", que abre o
  `VinculoKrModal` do Plano. O fim planejado tem coluna própria e, vencido, diz
  "venceu há N dias". O modal ganhou "KR que move" (só KRs do objetivo; trocar de objetivo solta o KR).
  **Iniciativa também tem `motivo_replanejamento`** (auditado): mover
  `fim_plano_atual` de uma data já gravada exige motivo, como no marco (regra 3
  de `validarIniciativa`); a primeira data e regravar a mesma não pedem. A
  regra 2 (aprovada ou além exige marco) só vale na criação e quando o status
  MUDA — senão travava o replanejamento de iniciativa antiga sem marco.
  **Replanejar em lote** (`ReplanejarModal`, aberto pela faixa "Comece por
  aqui" com todas as de fim vencido; a barra só repete o botão quando um filtro
  ou recorte muda o lote): um motivo para o lote, novo fim por iniciativa (ou
  "Mesmo fim para as marcadas"), nova data por marco pendente; campo em branco
  não muda. O modal **congela lista e versões ao abrir** (as props vêm do
  polling: lidas no envio, a edição de outra pessoa passaria sem 409); depois
  de um 409, fechar e reabrir relê. O modal da iniciativa faz o mesmo que o
  lote com o original (vazio recebe o fim que vigorava) e só cobra marco de
  quem cria ou muda o status, como a regra 2. Vai inteiro por `POST /api/portfolio/replanejar`
  (`api/_replanejar.ts`): uma transação idempotente (`executarUmaVez`), `for
  update`, versão vencida desfaz tudo (409), marco entregue ou cancelado é
  recusado, e o original (`fim_plano_original`, `data_plano_original`) é
  preenchido com a data vigente quando estava vazio — nunca sobrescrito. Cada
  linha passa por `validarEntidade` e `registrarAlteracao`.
- **Aba Objetivos (reformulada 09/2026):** a lista É o gráfico — uma linha por
  objetivo com o KR 1, os riscos neutralizados e, só quando existe o dado, o
  impacto (entregue + em jogo, numa escala COMPARTILHADA entre as linhas) e a
  tendência; abre recolhida e o detalhe (`ObjetivoDetalhe`) responde três perguntas: o
  número andou, quanto as entregas renderam, o que ainda ameaça. Linhas e
  totais saem de `objetivosUi.ts` sobre `impactoDoObjetivo`,
  `ameacasDoObjetivo` e `ameacasSomadas` (`portfolioMetrics.ts`) — o
  componente não recalcula régua. **Neutralizado = só mitigado confirmado**
  (`situacao = 'mitigado'`); tratamento concluído e não fechado ainda conta
  como em tratamento. "Sem tratamento" fica em zero por construção: o risco só
  chega ao objetivo por uma ação viva, que já é tratamento.
  **Ordem manual** é a coluna `position` que `objetivos` já tinha
  (`ordenavel`), gravada inteira por `POST /api/portfolio/reordenar-objetivos`
  (`api/_ordem.ts`): exige o conjunto completo (senão 409), roda numa transação
  e NÃO mexe em `version` nem `updated_at` — reordenar não é editar e não pode
  derrubar quem está com o modal aberto. Impacto, Progresso e Prazo só mudam a
  vista (`ordemObjetivos.ts`); reordenar só em Manual, pela alça (arraste com
  `@dnd-kit/core` ou setas) ou, no celular, onde ela some, pelo modo Reordenar
  com ↑ ↓. A tela manda uma gravação por vez e só a última ordem pendente.
  Balde da migração sempre por último e fora da ordem. Abertos e critério
  moram em `useSessionState`.
- **Pessoas:** tem tela própria (`PessoasTab`), com capacidade (`dias_projeto_mes`, a régua da carga, que só mora ali), ativo/inativo e mesclagem de fichas duplicadas. **Dono é `dono_id` em toda linha** — objetivo, iniciativa e tarefa (livre ou mitigação). `tasks.responsavel` está **congelado** com o texto de antes da conversão; quem lê prefere a pessoa. A mesclagem vive no servidor (`POST /api/portfolio/mesclar-pessoas`, `api/_donos.ts`), porque quem sabe quais tabelas apontam para `pessoas` é o esquema: a versão anterior morava no componente, repontava três listas do pacote e não enxergava as tarefas livres. FK esquecida não falha — é `set null`, e o dono some calado. Repor as FKs vem **antes** de excluir a ficha, nunca depois. A duplicata nascia da semeadura comparando grafia crua (`DERYLSON` e `Derylson` passavam juntas na mesma rodada); agora tudo casa por `chaveDoNome` (`src/lib/nomes.ts`, sem acento e sem caixa), inclusive o campo de responsável do quadro.
- **Plano de ação:** uma linha por mitigação, editável pelo `AcoesEditor` dentro do `EditModal`. `risk_records.acoes` continua sendo gravado, mas como **resumo derivado**: quem o lê é o CSV e, só enquanto a migração não rodou, o aviso "extraia os planos" da Fila. As telas leem as ações. Quem regrava é o SERVIDOR, em `sincronizarResumoDoPlano` (`api/_trabalhoDb.ts`), chamado de dentro de toda escrita de mitigação — pelo plano de ação e pelo quadro, que editam a mesma linha. A regra de montar o texto é única (`src/lib/resumoAcoes.ts`) e roda sempre sobre o que persistiu, nunca sobre o que a tela pretendia salvar. Derivar só na tela funcionou enquanto havia uma tela: quando o quadro passou a renomear e excluir mitigação, o registro do risco começou a anunciar ação que não existia mais. `acoes_itens` está **congelado**: ninguém escreve mais nele, e `src/lib/acoes.ts` só o lê para converter o legado. Não apagar a coluna.
- **Tarefa e mitigação são a mesma tabela:** `tasks`, distinguidas por `risco_id` — preenchido = mitigação de risco, nulo = tarefa livre. Eram duas tabelas e a mesma entrega era cadastrada nas duas. `tasks` é a sobrevivente porque os anexos referenciam `tasks(id)`; `acoes_risco` está **congelada** como `acoes_itens`, e a cópia (`unificarTrabalho`, marcada em `migracoes`) preservou o `id` de cada linha — é o que mantém a trilha de auditoria válida. Quem serve a entidade é `acoesRiscoSobreTasks` (`api/_trabalhoDb.ts`), que implementa a **mesma** interface `Tabela<AcaoRisco>`: a rota, a auditoria, o backup e as telas que leem ação não sabem da mudança. A coluna `status` guarda o vocabulário do quadro ('A fazer'…) e a projeção traduz para o da ação ('aberta'…) nos dois sentidos — as 68 tarefas existentes não foram reescritas. `tasks.risco_id` é `set null`, não `cascade`: apagar um risco desvincula a mitigação em vez de apagá-la (com anexos junto). A aba Tarefas mostra as duas coisas numa lista só, com recorte por origem (Todas / De risco / Livres) e o chip do risco em cada linha vinculada. Vínculo é **só leitura** no quadro (fica fora de `TASK_FIELDS`) — quem cria e desfaz é o plano de ação dentro do risco. Mitigação sem nota GUT **herda a faixa da criticidade do risco**, senão as 50 caem em "Sem nota" e o Kanban por prioridade fica inútil para metade das linhas; a faixa herdada é marcada com `*`. Rotina não tem prazo e nunca atrasa. "Risco excluído" só aparece quando a lista de riscos já carregou — sem essa distinção toda linha vinculada mente durante o carregamento.
- **Risco ↔ objetivo é DERIVADO, nunca declarado:** o caminho é
  `objetivo ← iniciativa ← ação ← risco`, e é o que `riscosPorObjetivo` percorre.
  Não existe `risk_records.objetivo_id` — um segundo caminho para o mesmo fato
  discordaria do primeiro e ninguém saberia qual vale. O buraco que a derivação
  deixa (mitigação autônoma não sustenta objetivo nenhum) é mostrado como
  lacuna, em `riscosSemObjetivo`, e não tapado com um campo.
- **Saúde da cadeia:** `saudeObjetivos`, `saudeIniciativas`, `saudeRiscos`,
  `saudeTrabalho`, `cadeiaQuebrada` e `fluxoDaCadeia` (`src/lib/portfolioMetrics.ts`),
  funções puras como o resto do arquivo. Elas NÃO conhecem rótulo, cor nem aba:
  `cadeiaQuebrada` devolve `{ chave, n, ids }` e quem traduz para texto e
  destino é `LACUNAS` (`src/lib/portfolioUi.ts`). `fluxoDaCadeia` é o que o
  Sankey desenha e **reusa** `cadeiaQuebrada` para as pontas soltas — um elo
  partido no desenho é a mesma lacuna da lista, com o mesmo número; o
  componente `SankeyCadeia` não calcula nada. **As lacunas não se sobrepõem:**
  risco sem tratamento não entra também em `risco_sem_objetivo` — o mesmo risco
  virava dois elos no total do Painel (64 onde havia 52). Régua de status e de
  faixa vem de `normTaskStatus`/`scoreTier` — nunca reimplementada.
- **Uma régua por pergunta:** "quantos riscos eu mapeei" conta linhas COM
  descrição, no Painel, nos três modos de Riscos e nas lacunas de risco de
  `cadeiaQuebrada` (uma tela listava as 62 linhas e dizia "38 sem tratamento"
  onde as outras diziam 20). "Criticidade crítica" é o score (P × I) acima de 14,
  na Tabela e na Análise — a priorização é outra pergunta. Linha em branco é como se adiciona uma, não é risco — e
  a lista de atenção não cobra tratamento dela. Exposição (`exposicaoResidual`) e
  prontos para fechar (`prontosParaFechar`) seguem a mesma base, filtrada dentro
  da função. O nome das faixas sai de `ROTULO_TIER`
  (`calculations.ts`) — havia quatro cópias de "Crítico/Alto/Médio/Baixo".
- **`useTasks` mora no `App`**, como `usePortfolio`: o Painel precisa contar
  tarefa e a aba Tarefas não está montada quando ele está. O quadro recebe o
  hook por prop e continua dono do próprio polling; o `App` só sincroniza as
  tarefas quando está FORA da aba Tarefas, senão são dois relógios sobre a
  mesma lista.
- **Tarefas por responsável:** a regra é uma só, `src/lib/agrupamentoDono.ts`
  (`agruparPorDono`, `opcoesDeDono`, `filtrarPorDono`, `alternarDono`,
  `pessoaDoAutor`), lida pela Lista, pelo Quadro e pelo filtro. **Sem dono é
  `dono_id` nulo** — a régua de `saudeTrabalho`, para o grupo bater com o "N
  sem dono" do título; linha legada só com `responsavel` em texto cai ali, e
  não vira um segundo "Derylson". Ordem dos grupos: quem mais passou do
  limite do Agora, atrasadas, risco crítico (`sinais`), nome, a mesma na Lista,
  no Quadro e no seletor da Semana; "Sem dono" sempre no fim, em `--coral-texto`.
  - **Filtro de pessoas** (`FiltroPessoas`, no painel "Filtros"): lista vazia =
    todas; `alternarDono` faz "todas menos ela" e volta ao vazio quando todas
    ficam marcadas (por isso não há "Limpar"). A caixa SOMA e o NOME escolhe só
    aquela pessoa. Vive em `useSessionState`, não na URL. Ficha mesclada ou
    excluída sai do recorte. "Minhas" é pílula da barra: casa o autor com a
    ficha por `chaveDoNome` e some quando o autor não tem ficha.
  - **O time em uma tela** (`FaixaPessoa`): por responsável a Lista abre com
    todos recolhidos, e o que a sessão guarda é quem foi aberto
    (`tarefas.pessoasAbertas`, à parte dos grupos de fila). O cabeçalho é o das
    pessoas (Agora · Atrasadas · Sem prazo · Tarefas) e a faixa cumpre as mesmas
    colunas, com "Escolher 3", "Check-in" e "Ver semana →", que abre a Semana da
    pessoa sem trocar a vista gravada. Esse cabeçalho não ordena: dentro da pessoa
    vale a ordem de trabalho. Abaixo de 940px os números viram texto; no celular a
    faixa só leva "Semana →", de onde se escolhem as 3 e se faz o check-in.
  - **Lista agrupada** (`listGroupBy`): a faixa conta as linhas NA TELA, não as
    abertas. Sem "Carga %": `cargaPorPessoa` mede iniciativas, não tarefas.
    Agrupar é só apresentação: CSV, busca e filtros seguem `visibleRows`.
  - **Quadro por responsável** (`KanbanGroupBy = 'responsavel'`): coluna por
    pessoa que TEM tarefa na tela; quem não tem recebe pelo menu ⋯, que vira
    "Passar para" com todo o cadastro ativo e ganha "Mudar status" (o arraste
    passou a trocar o dono). Soltar em outra coluna passa por
    `useConfirmacao` com `perigo: false`, nomeando as duas pessoas, e grava
    `dono_id` pelo `updateTaskById` de sempre.
    A fila divide a coluna (`FaixaDaColuna`): o Agora aparece mesmo vazio, com as
    vagas; Depois e Encerradas nascem recolhidas, menos em "Sem dono". Com um
    recorte ligado nenhuma faixa recolhe. A faixa não é destino de arraste.
  - **Linha da tarefa** (`ListaTarefas`, a mesma na Lista e na Semana): glifo de
    concluir · nome · Fila · Prazo · Responsável · ⋯. O que a faixa do grupo já
    diz não se repete: por fila sai a Fila, por pessoa sai o Responsável, na
    Semana saem as duas. Sem coluna Status: o estado é o `GlifoEstadoTarefa` do
    botão de concluir (atrasada vence andamento; cancelada fica no círculo
    vazio, com a palavra no nome acessível). Sob o nome, UMA linha (`Apoio`):
    há quanto tempo parada, quem aguarda, a frente e o detalhe, que saem nas
    linhas compactas e no celular; na busca, o trecho que casou, que fica
    sempre. **Excluir só no modal.** A linha não é `role="button"` (tem controles dentro): o NOME é o
    botão "Editar tarefa: X", em que 1 · 2 · 3 movem a fila, e o clique na linha
    abre para o mouse.
    Aberta sem prazo (fora rotina) mostra **"definir prazo →"**
    (`DefinirPrazo`), que abre na própria célula, sem popover: data e atalhos
    Hoje · Sexta · +7 dias (`lib/prazoAtalhos.ts`; "Sexta" é a próxima a
    partir de hoje). Grava na hora por `gravarJa`, como fila e dono; digitando,
    só grava com ano ≥ 2000 (o Chrome entrega o ano aos pedaços). Fica quieto
    até o ponteiro chegar: com 41 das 50 abertas sem prazo, seria a cor mais
    forte da tela. A data que já existe também se clica e abre o mesmo campo, mas
    ali toda tecla já é uma data inteira: só grava por "Salvar", Enter ou atalho.
    Aberto, o campo toma a coluna vizinha. Encerrada e seleção múltipla só leem.
  - **Faixa do grupo** (`GrupoTarefas`, sobre `GrupoRecolhivel`): o botão do nome
    recolhe e se estica sobre a faixa; à direita vem só o que pede decisão e
    "+ Nova". Por fila, o Agora diz quem passou ("Hugo 9 de 3 · Escolher 3") e
    quantas estão sem prazo; Próximo, o que vence logo (`rotuloVencimentos`). As
    atrasadas saem da faixa quando o título da aba já deu o mesmo número. Cor: sem dono e atrasadas laranja, Agora petróleo,
    Encerradas verde, o resto trabalho.
  - **Modal da tarefa (Fase 2, Lote C):** `.modal-card--tarefa`, 720px (o
    `--editor` de 1040px fica só para o risco). Ordem: vínculo, título
    (`.modal-textarea--titulo`), faixa de estado `.modal-estado` (Status · Fila
    · Responsável · Prazo, avisos numa linha embaixo), Frente (o campo `tipo`),
    Detalhes, Observações, Imagens. Linha com `risco_id` chama-se **"Mitigação"** (título
    e nome do diálogo), exclui como "Excluir mitigação" e leva a "Abrir o risco
    →" (`onAbrirRisco`, pelo `navegarGuardado` do `App` — o rascunho pergunta
    antes). Criando, "Criar e adicionar outra" grava e recomeça com a mesma
    frente, fila, prazo, status e dono; a base do diff volta ao rascunho de
    partida, senão o que ficou igual à tarefa recém-criada não iria no envio.
  - **Cabeçalho e barra:** o subtítulo é `apoioDeTarefas` (a mais antiga em
    atraso e de quem é), nunca um número que a barra já mostra. A barra é
    `BarraTarefas`, sobre a `BarraDeLista`: pílulas, busca e "Filtros" (Pessoas,
    Frente, Origem e, na Lista, Linhas) em cima; a contagem ("50 de 233 ·
    Recolher todos") e Agrupar · Selecionar embaixo. A Planilha não tem a segunda
    fileira: a contagem mora no pé da grade. Vistas, CSV e "+ Nova tarefa" são do
    cabeçalho; o CSV sai com as linhas da vista.
  - **Busca:** `useDeferredValue`, texto de busca normalizado uma vez por linha
    (sem acento e sem caixa, `normalizarBusca`), linhas em `memo` com handlers
    estáveis (`hooks/useEstavel.ts`) e, quando o termo não está no nome, o trecho
    que casou no lugar do detalhe ("Observações: …ajustar **lead** time…",
    `lib/trechoBusca.ts`).
- **Recortes da aba Tarefas** (`src/lib/recorteTarefas.ts`): sete pílulas, uma
  pergunta cada — **Abertas** (o padrão) · Atrasadas · Sem dono · Sem prazo ·
  Minhas · Encerradas · Todas. `naPilula` conta e filtra pela MESMA regra, a de
  `saudeTrabalho`, sobre o que já passou pela busca e pelos filtros: o número
  nunca depende da própria pílula. A escolhida fica na sessão
  (`tarefas.pilula`); entre sessões só a situação
  (`riskMatrix.tasks.situacao.v1`), nunca uma falta. Frentes do filtro casam por
  `chaveDoNome` (`tiposDoRecorte`, só as que têm linha na situação).
- **Fase 3 de Tarefas, Lote A (12/2026):**
  - **Aviso ao concluir mitigação** (`lib/efeitoConclusao.ts`): o snackbar de
    "Concluída" diz o que muda no risco — "Era a última aberta: X fica pronto
    para fechar", "X ainda tem N mitigações abertas" ou "X só muda quando a
    iniciativa Y concluir" — simulando a conclusão sobre `estadoTratamento`, a
    MESMA régua da Fila de decisão. Risco aceito ou já fechado não avisa. Com
    aviso o snackbar dura 10 s.
  - **Agrupar por frente** (Lista e Quadro): frente é o `tipo`, casado por
    `chaveDoNome` (`lib/agrupamentoFrente.ts`), nome pela grafia da maioria,
    "Sem frente" no fim. Arrastar no Quadro grava `tipo`; "+ Nova" da
    coluna nasce com ele. Agrupada por frente, ela sai da linha.
  - **Escolher 3** (`EscolherAgoraModal`, aberto por `EscolherAgoraContext`): só
    para pessoa ACIMA do limite, pelo botão na faixa dela ou pelo nome dela na
    faixa do Agora (`ExcessoDoAgora`, Lista e Quadro por fila). Pré-marca as 3
    primeiras de `compararNaFaixa`, não deixa marcar uma quarta e move o resto
    para Próximo uma por uma por `gravarJa` (a recusa de uma não desfaz as
    outras). O excesso só entra por fora da API (semeadura, SQL direto); em
    12/2026 duas pessoas passavam do limite em produção. O botão fica acima do
    `::after` esticado do nome da faixa (`z-index`), senão o clique recolhia o
    grupo.
- **Fase 3 de Tarefas, Lote B (12/2026):**
  - **Semana de uma pessoa** (`lib/minhaSemana.ts`): a vista só é oferecida a
    quem tem ficha (`pessoaDoAutor`) e sempre abre em "Eu", mas mostra a semana
    de QUALQUER pessoa: `SeletorPessoa` (menu e setas ‹ ›, no `controle` do
    `CabecalhoAba`) serve ao 1:1 e à reunião. A escolha não é gravada e volta a
    "Eu" ao trocar de vista. Ordem de `pessoasDaSemana`: eu, acima do limite do
    Agora, atrasadas, nome; ela **congela** ao sair de "Eu", senão resolver o
    excesso de alguém faria "próxima" pular uma pessoa. Check-in, "+ Nova" e
    "Escolher 3" são da pessoa na tela, e a lista tem `key` por pessoa para um
    formulário aberto não criar para a seguinte. Seis seções: Agora (aparece
    mesmo vazia), Atrasadas, Vence em 7 dias, Aguardam de você ("de Bruno"), Sem
    prazo e Mais adiante — **toda aberta da pessoa mora numa, e numa só**, na
    primeira que servir, pelas réguas da Lista (`atrasada`, `sinais`). As duas
    últimas ficam fora da conta do título, são ditas no subtítulo
    (`apoioDaSemana`) e abrem sozinhas só até 5 linhas, contadas ao chegar em cada pessoa; sem elas a faixa do
    check-in cobrava 14 e a tela mostrava 6. Rotina cai em Mais adiante. Sem
    Triagem e sem filtros; título "N tarefas na sua semana, M delas atrasadas" ou
    "Bruno: N na semana, …" (a atrasada do Agora conta). É o PADRÃO de quem tem ficha e não
    escolheu vista: por isso a chave é `riskMatrix.tasks.view.v2`, gravada só
    no clique (a v1 era gravada a cada montagem e não distinguia escolha de
    padrão).
  - **Criação em linha** (`NovaTarefaEmLinha`, `CriarEmLinhaContext`): o
    "+ Nova" da faixa abre o formulário curto no topo do grupo. Título, prazo
    (Hoje · Sexta · +7 dias ou data) e Enter; fila, dono e frente vêm do grupo
    (`presetDoGrupo`). Grupo que não diz o dono (fila, frente) usa a ficha de
    quem usa o app ou pede o dono. Não aparece em Encerradas, Sem dono, no
    Agora cheio nem nas seções da Semana que não dizem o que a tarefa seria. O
    prazo continua obrigatório. Depois de criar, o título limpa e o prazo fica.
- **Fase 3 de Tarefas, Lote C (12/2026):**
  - **Tempo parado** (`lib/tempoParado.ts`): `tasks.fila_desde` (só leitura
    no cliente, fora de `TASK_FIELDS`) nasce `now()` e o PATCH o zera só
    quando a fila MUDA (`case when fila is distinct from …` — à direita do
    SET é o valor de antes). Linha de antes da coluna recebeu `updated_at`:
    a conta sai por baixo, nunca inventa tempo. A linha e o card do
    Quadro dizem há quanto tempo a partir de 7 dias no Agora e 14 no Próximo
    (`LIMITE_PARADO`); Depois, encerrada e rotina não contam. Não é
    sinal de `sinaisDaTarefa`: não mexe na ordem da faixa.
  - **Check-in de prazo** (`lib/checkinPrazo.ts`, `CheckinPrazoModal`): por
    dono, as atrasadas (da mais velha, em qualquer fila) e as sem prazo do Agora e
    do Próximo (Depois não tem compromisso de data), fora rotina, uma por vez, com o contexto (frente, quem aguarda, detalhe ou observação). Novo prazo:
    Sexta · +1 semana · +2 semanas (contadas de HOJE) · Outra data (de hoje em
    diante). Ou resolver: Concluir · Passar para · Manter. Sem motivo, e nenhuma
    saída é o botão cheio. "‹ Anterior" volta sem desfazer; escolher de novo
    SUBSTITUI: os campos que a decisão anterior mexeu voltam ao que eram na
    abertura, no mesmo PATCH (`Decisao.desfaz`), menos o que outra
    pessoa já mudou; sem vaga no Agora, a reaberta volta em Próximo e a tela diz.
    A lista congela ao abrir; recusa do servidor fica na tarefa da vez, com a mensagem dele. Entra pela faixa da Semana
    (`FaixaCheckin`) e pelo cabeçalho da pessoa na Lista (`CheckinContext`). O
    último check-in fica no navegador (`riskMatrix.tasks.checkin.v1`); antes de
    7 dias a faixa diz quando foi e o que sobrou, em vez de pedir de novo.
- **Fase 3 de Tarefas, Lote D (12/2026) — seleção múltipla:**
  - "Selecionar" na barra da **Lista** (não no Quadro nem na Semana) liga o
    modo: o glifo da linha vira caixa de marcar (`MarcarTarefa`), o clique na
    linha marca em vez de abrir (o nome continua editando), Shift marca o
    intervalo na ordem da tela (grupos abertos) e a faixa do grupo ganha "Marcar
    as N". Esc ou "Sair" desligam. No celular, ligar fecha os filtros. Estado em `SelecaoContext`
    (`TarefasTab/selecao.ts`); regras puras em `lib/loteTarefas.ts`.
  - A ação vale só para as marcadas **na tela**: o filtro pode esconder uma
    marcada, e ela não recebe nada. `BarraLote` (sticky na base da página, não
    fixed): Mover · Passar · Prazo (Hoje · Sexta · +7 dias ou data +
    "Definir") · Concluir (confirma, e avisa quando há mitigação) · Sair.
    A ≤760px a barra tem duas linhas (contagem, marcar, Concluir, Sair;
    Mover · Passar · "Prazo ▾") e os atalhos de prazo só abrem pelo botão:
    com tudo à vista ela tomava ~45% da tela. `.barra-lote-grupo` é
    `display: contents` no desktop e vira a grade da segunda linha.
  - **Uma ação, uma transação:** `POST /api/tasks/lote` (`api/_tasksLote.ts`,
    rota antes do `:id` no roteador) com `{ chave, itens: [{id, version}],
    acao }`, idempotente por `executarUmaVez`. Versão vencida → 409 e nada
    grava; o Agora é conferido **no lote inteiro** antes de gravar a primeira
    linha ("O Agora de X ficaria com N de 3") — tirar do Agora e concluir nunca
    são barrados, mesmo acima do limite. Cada linha passa por `updateTaskById`
    (mesmas regras, `fila_desde`, resumo do plano) e mitigação vai à
    auditoria. A barra desabilita Agora e as pessoas que estourariam com o
    motivo (`agoraNoLote`, a mesma conta); a recusa do servidor aparece na
    barra e as marcadas ficam marcadas.
  - `useTasks().aplicarEmLote` esvazia a fila de gravação antes (versão
    certa), aceita as tarefas que voltam e relê a lista no 409/404.
- **Fase 3 de Tarefas, Lote E (12/2026) — quem aguarda e origem:**
  - `tasks.quem_aguarda` e `tasks.origem` são texto livre (`text not null
    default ''`, criadas em `ensureColunasDeVinculo`), em `TASK_FIELDS`: o
    modal edita na fileira da Frente e grava pelo PATCH de sempre. A linha
    mostra "Aguarda X" sob o nome, só em tarefa aberta. Busca, trecho da busca e
    CSV leem os dois.
  - A Semana ganhou a seção **"Aguardam de você"**: aberta, com
    `quem_aguarda` preenchido e fora das três anteriores; conta no título.
    Não tem criação em linha.
  - **Conversão das Observações:** o parser é um só, `lib/camposDaObs.ts`
    (trechos "Quem aguarda: …" e "Origem: …" separados por `;` ou linha), lido
    pela prévia e pelo servidor. "Mais → Preencher a partir das Observações",
    no cabeçalho (o menu some quando não há o que converter), abre `ConverterObsModal`, que congela a prévia ao abrir; o envio vai por
    `POST /api/tasks/converter-obs` (`converterObservacoes`, em
    `api/_tasksLote.ts`): transação idempotente, `for update`, versão mudada
    desde a prévia → 409 e nada grava. O servidor **recalcula** sobre a linha
    do banco, **nunca sobrescreve** campo preenchido e **não mexe nas
    Observações**. Em 12/2026, 50 das 233 tarefas de produção tinham o que
    converter; quem roda é o usuário, pela tela.
- **Modo Planilha (12/2026):** quarta vista (Semana · Lista · Quadro ·
  Planilha), a lista plana da planilha de pendências do time: Frente
  (`tipo`), Tarefa, O que precisa ser feito (`detalhes`), Prazo, Fila,
  Status, Responsável, Quem aguarda, Origem, Observações e Risco (o
  `VinculoChip`, só leitura). Regras puras em `lib/planilhaTarefas.ts`;
  tela em `TarefasPlanilha.tsx`, sem agrupamento e sem seleção múltipla.
  - **Ordem:** sem escolha, Frente e depois Prazo; o cabeçalho cicla
    crescente → decrescente → padrão, vazio sempre no fim. **Filtro por
    coluna** (`FiltroColuna`, painel por portal no `<body>`): valores com
    contagem, "só" e Limpar; nada marcado = todos, marcar o último volta a
    todos (`alternarValor`). Texto livre casa por `chaveDoNome`; Prazo filtra
    por faixa (Atrasada, Vence em 7 dias, Mais adiante, Sem prazo, Rotina,
    Encerrada — encerrada não atrasa nem vence, e caía em "Mais adiante").
    Filtros e ordem em `useSessionState`. Valem SOBRE o recorte da aba
    (pílula, busca, "Filtros"): `linhasDaPlanilha(visibleRows, …)`, e a
    contagem e o **CSV da Planilha** (`planilhaParaCSV`, as onze colunas na
    ordem da tela) saem dessas mesmas linhas.
  - **Edição na célula:** clique, Enter ou F2 edita; digitar numa célula de
    texto começa a escrever. Enter grava e desce, Tab/Shift+Tab gravam e
    andam, Esc desiste, sair da célula grava; Shift+Enter quebra linha no
    texto longo. Fila, Status e Responsável são `<select>` que gravam ao
    escolher; o Agora recusado vem desabilitado com o motivo
    (`SemAgoraContext`). Grava por `gravarJa` (o PATCH de sempre, com versão e
    409); recusa marca a célula (`data-recusada-celula`) e a mensagem vai ao
    aviso fixo. `patchDaCelula` não grava o que não mudou, título vazio nem
    ano pela metade. Fila de encerrada e prazo de rotina não editam. "↗"
    abre o modal (anexos, vínculo, excluir). O glifo de concluir mora na coluna
    Tarefa, que é fixa (`BotaoConcluir`, com o "Desfazer" da Lista). Prazo vazio de
    aberta diz "definir".
  - **Teclado:** setas, Home/End (com Ctrl, a grade), PageUp/PageDown; só a
    célula ativa, e os botões dentro dela, têm `tabIndex=0`: depois deles Tab sai
    da grade.
  - **Grade:** rola dentro de si nos dois sentidos e termina na janela, com o pé
    (criar e contagem) sempre à vista; cabeçalho e Tarefa fixos (`sticky`), texto
    corta em duas linhas (três no celular) com o inteiro no `title`, larguras ajustáveis em
    `riskMatrix.tasks.planilha.colWidths.v1`. No celular não vira cartão: a
    Tarefa estreita a 196px e a grade rola de lado. Até Responsável cabe a
    1440px, e até Status a 1280px: coluna mais larga pede outra mais estreita.
  - **"+ Nova tarefa"** no pé: título, frente, prazo e dono (o autor por
    padrão), fila Depois; o título limpa e o resto fica.
- **Agora não se oferece quando vai ser recusado:** `SemAgoraContext`
  (`TarefasTab/semAgora.ts`) diz por que a tarefa não pode ir ao Agora ("cheio,
  9 de 3", "pede dono"), contando no quadro inteiro; o select da linha e o menu
  ⋯ desabilitam a opção com o motivo. Acima do limite, a tela mostra o número
  real em alerta (`vagasDoAgora().excedido`), nunca só "cheio". Recusa do
  servidor vai para o aviso fixo na base (`role="alert"`, "Tentar novamente"
  reenvia a gravação que falhou) e a linha recusada pisca (`data-recusada`).
  Concluir pela linha oferece "Desfazer"; reabrir devolve o status de antes.
  "+ Nova" da coluna do quadro nasce nela (fila, status, dono ou frente). O Quadro
  por fila não mistura encerradas nas faixas: elas vão para a coluna
  "Encerradas", só leitura. No modal, o erro é o DESTA tarefa; a recusa do
  Agora aparece junto do campo Fila e só o conflito oferece "Recarregar".
- **`POST /api/tasks` exige título, dono e prazo** (`checarNovaTarefaLivre`,
  422 `sem_titulo`/`sem_dono`/`sem_prazo`), na rota e não em `createTask` — a
  semeadura e a unificação criam linhas por outros caminhos. Rotina e
  mitigação não nascem por essa rota.
- **Sequência de esquema:** só existe em `api/_schema.ts` (`ensureTudo`). A ordem é dependência, não gosto — `risk_records` antes das FKs de `tasks`, `acoes_risco` congelada antes da cópia. Produção, `vite-plugin-dev-api.ts` e os testes chamam a mesma função; uma segunda versão da sequência faz o teste passar sobre um esquema que a produção não tem.
- **Dev:** `npm run dev` sobe a mesma API com Postgres embarcado (pglite) via `vite-plugin-dev-api.ts` — sem precisar de banco. Produção usa Neon (`DATABASE_URL`).
- Sem lib de charts obrigatória — heatmap/donuts/barras são CSS (grid, conic-gradient, larguras %).

## Regras de negócio (não alterar sem pedido)
```
score  = probab × impact                 // null se faltar algum
prioriz = impacto2 / esforco + gravidade // null se esforco ausente/0 ou faltar impacto2/gravidade
```
- score arredonda a 1 casa; prioriz a 2 casas.
- normStatus: vazio→"Não iniciado"; "ANDAMENTO"→"Em andamento"; "CONCLU"→"Concluído".
- Cor por criticidade (score): ≤4 `#15803D` · 5–9 `#B8901F` · 10–14 `#D97706` · >14 `#DC2626` · null `#94A3B8`.
- Cor por priorização: ≥6 `#DC2626` · ≥4.5 `#D97706` · ≥3 `#B8901F` · <3 `#15803D` · null `#94A3B8`.
- Esses hex valem para o **tema claro** e vivem em `--tier-*` (`src/styles/tokens.css`). O tema escuro usa degraus próprios das mesmas matizes, porque `#15803D` sobre superfície escura é ilegível; as **faixas** são idênticas nos dois temas.
- Limite alto/baixo na matriz de quadrantes = 2.5 (esforço e impacto).

## Convenções visuais
O visual é governado por **tokens**, não por hex soltos. Fonte da verdade:
`src/styles/tokens.css`. Os demais arquivos de `src/styles/` são importados por `App.css`; `fluidez.css` complementa os formulários e
vínculos após as regras existentes.

### Identidade Atlas (redesign de 12/2026) — VALE sobre a seção seguinte
A seção "Identidade Pague Menos" abaixo é a base anterior. **Onde divergir, vale
esta.** Mantêm-se: tokens em `tokens.css` com `light-dark()`, três estados
`data-theme`, nenhum hex fora dos tokens, `--sp-*`/`--fs-*`, anel de foco
sólido, `useConfirmacao`, `data-tier`/`data-badge`/`data-accent`, um primitivo
por papel, as regras de `transform`/`dvh`/`min-width: 0`.
- **Fontes:** Bricolage Grotesque (títulos e cifras, `--font-display`) e Hanken
  Grotesk (texto), auto-hospedadas por `@fontsource-variable/*`. Montserrat saiu.
- **Claro é o padrão; escuro é alternativo.** Cartão branco, borda 1px, raio 14,
  **sem sombra, degradê ou vidro** (`--elev-1: none`). Botão primário e rail em
  petróleo (`--brand-core`); no escuro o primário vira petróleo claro.
- **Camadas da cadeia:** objetivo verde, iniciativa azul, risco roxo, trabalho
  âmbar (âmbar só como marca gráfica; texto usa `--camada-trabalho-texto`).
- **Alerta é laranja** (`--alerta`, `--alerta-texto`, `--alerta-fundo`); `--brand-red`
  e `--coral-*` são aliases dele. Só para atraso, perda ou elo partido. O laranja
  `#C8401A` não passa AA como texto sobre a página: só preenchimento e texto grande.
- **Criticidade** = quatro barras crescentes numa cor mais a palavra
  (`common/Criticidade.tsx`); faixas e fórmulas inalteradas. **Estado de tarefa**
  por forma e palavra (`common/EstadoTarefa.tsx`).
- **Primitivos novos:** `FaixaGrupo` (todo agrupamento: Painel, Tarefas, Riscos),
  `FaltamDados` (lista de campos em branco, alimentada por `lib/faltamDados.ts`;
  substitui `Kpi vazio`, que não existe mais), `Insight` = "Comece por aqui".
  KPIs são um painel dividido por filetes, não cartões soltos.
- **Fila de tarefas substitui a GUT.** `fila` = agora | proximo | depois
  (`lib/filaTarefas.ts`); no máximo `LIMITE_AGORA` (3) tarefas "Agora" por pessoa
  — o servidor recusa a quarta com 422 `limite_agora`. Sinais automáticos
  (`sinaisDaTarefa`): atrasada, vence em 7 dias, mitiga risco crítico. Tarefa
  livre exige dono e prazo na criação. A GUT saiu da interface, do tipo `Task`,
  do servidor e do CSV; as colunas físicas `tasks.g/u/t` só somem pelo script
  `scripts/apagar-gut.ts --confirmo` (`api/_apagarGut.ts`), **que nunca roda
  sozinho** e exige backup. Lista abre agrupada por Fila (`listGroupBy.v2`).
- **Anotações:** "→ tarefa" no bloco cria tarefa (dono, prazo e fila) e deixa o
  nó `TarefaChip` no documento; a página pode ligar-se a objetivo, iniciativa ou
  risco (`vinculo_tipo`/`vinculo_id`, validado em `validarNota`).
- **Marcos são quadradinhos** (`MarcoQuadrado`, `formaDoMarco` em `lib/marcos.ts`):
  cheio entregue, meio em curso (o próximo marco pendente), vazado não iniciado,
  tracejado cancelado, triângulo laranja atrasado — o atrasado sempre vence.
  Marco sem data oferece "definir data →".
- **No escuro a escala de criticidade/priorização sobe em CLAREZA** (baixo
  escuro, crítico claro): é de propósito, não falta de cor.

### Lote 1 da revisão de design (12/2026): número, destino e acabamento
- **Riscos lê o plano de ação**, nunca `risk_records.status` (legado, vazio em
  quase todo risco): o grupo de cada um é `grupoDaFila` (`null` = encerrado), com
  nome em `ROTULO_GRUPO`, nos três modos. "Ações concluídas" é `andamentoDoTratamento`: ação dentro de
  iniciativa só conta quando a iniciativa conclui. No heatmap, empate de
  concentração fica com a célula de maior P × I.
- **Destino certo:** `irPara(destino, recorte?, modo?)`. Recorte de risco só
  existe na Tabela (`modoAoAbrirRiscos`), também quando chega pela URL ou pelo
  Voltar; a faixa do recorte só aparece onde ele vale (`recorteNaTela`) e diz o
  nome do elo. O botão da lacuna é `rotuloAbrir` ("Abrir os 12"), nunca o nome de
  uma tela, e a lista vai da maior para a menor.
- **"Comece por aqui" só recomenda o que está aberto**: já mandou começar por
  iniciativa concluída. No empate de prioridade vem antes quem custa menos
  (`compararPrioridade`, em `iniciativasUi.ts`). No Painel a frase é `LACUNAS[].comece(n)` + a parte do total.
- **Data do marco é `dataPlanoMarco`** (`lib/marcos.ts`): a atual ou, sem
  replanejamento, a original. Toda conta passa por ela — "Faltam dados" olhava só
  a atual e dizia 3 de 90 com os 90 datados.
- **"Faltam dados" nomeia a base** quando ela não é a da tela ("Valor de impacto
  das ativas", "Exposição em R$ dos abertos").
- **Nota e média passam por `formatarNota`** (vírgula, até duas casas); número cru
  no JSX sai com ponto.
- **Um primitivo por papel, também na Fila:** `Criticidade` e `EstadoTarefa`
  (`formaDoTratamento`), sem cópia local. A escala roxa só veste criticidade e
  priorização: limite passado é laranja (`data-alerta`); na trilha, só o marco ADIADO é
  alerta (`data-atrasou`), o antecipado leva o mesmo traço, quieto.
- **Cabeçalho diz a gravação em todas as abas** (`estadoDaSincronizacao`), Tarefas
  inclusive; recusa já dispensada não é falha.
- **Diálogos:** `window.prompt` também não existe mais (`NomeModal`). `ModalShell`
  devolve o foco a quem abriu. O botão cheio é o que conclui ("Salvar e fechar").
  Compacto guarda os quatro cantos no celular. O rótulo é "risco", não "registro".
- **`.form-aviso` é âmbar** (falta ou cuidado) e fica laranja só com
  `role="alert"` (erro). Menu que abre usa `.seta-menu`; grupo que recolhe, ▾/▸.
  Campo que não cabe termina em reticências.
- **O CSS tem teste** (`src/styles/contrato.test.ts`): contraste AA calculado dos
  tokens nos dois temas, `--ink-4` fora de texto, KPI e faixa de grupo desenhados
  num lugar só, escala de criticidade só em criticidade. Par novo de tinta e
  fundo entra lá.

### Lote 2 da revisão de design (12/2026): um topo só para todas as abas
- **Nenhuma aba monta o cabeçalho à mão.** É `<CabecalhoAba>`
  (`common/CabecalhoAba.tsx`): kicker (`kickerDe`), título, e, na linha do
  subtítulo, troca de vista → ação ocasional → botão principal, nesta ordem. Cada
  peça fica na mesma altura em toda aba e toda vista; antes a troca de vista
  aparecia em sete alturas. Riscos tem um cabeçalho só para os três modos,
  montado no `App` (`cabecalhoRisco`): cada modo manda título e subtítulo.
- **Título** afirma o achado, e só o trecho em alarme vai em `<em>`. **Subtítulo**
  é UMA linha a 1280px, com um fato que o título ainda não disse; some no
  celular, salvo com `subtituloNoCelular` (Anotações e Triagem, onde explica a
  própria aba; Semana, onde diz o que o título não conta). O botão principal é sempre "+ Novo…" ou "+ Nova…".
- **`<MenuAcoes>`** guarda o que se faz de vez em quando (CSV, backup, imprimir,
  converter): uma ação é o próprio botão, duas ou mais são menu, e no celular é
  sempre "⋯". As formas ficam no DOM e o CSS decide.
- **Abaixo do cabeçalho cabe UMA coisa** (52px): o aviso do recorte
  (`RecorteContext`, que o `App` alimenta) ou a faixa "Comece por aqui".
- **Faixa "Comece por aqui"** (`<Insight acao>`): uma por aba e só na vista que
  a abre — Painel, Árvore, Iniciativas (Lista e Matriz), Fila, Semana e Pessoas;
  Tabela, Análise, Revisão, Lista de Tarefas, Quadro, Planilha, Anotações e
  Triagem não têm. Começa com verbo, leva em `<b>` o número que a sustenta e termina no
  botão que resolve; **sem nada a recomendar, não há faixa** (nunca um elogio).
  A ação dela sai do resto da tela. No celular a faixa inteira é o alvo do toque,
  então a frase não leva outro link. O assunto sai de `LACUNAS[].comece`
  (Painel), `comecePorAqui` (Iniciativas), `dicaDaFila` (Fila), `FaixaCheckin`
  (Semana) e, no resto, da própria aba. O botão age sobre os MESMOS itens de que
  a frase fala, e fechar vários riscos mostra a lista antes.
- **Recorte só vale onde filtra:** no Plano abre a Árvore, em Iniciativas a
  Lista, em Tarefas a Lista (sem mexer na vista gravada), em Riscos a Tabela. Ir para a Revisão ou para a
  Semana solta o recorte.
- **"+ Novo risco" fechado em branco não deixa linha:** o `App` pede
  `DELETE /api/records/:id?se_vazia=1` para a linha que ele acabou de criar, e
  quem decide é o banco, no próprio `DELETE` (`deleteRecordIfBlank`: versão 1,
  todo campo no valor de nascença, nenhuma tarefa ligada). Sem rede, ou recarregando
  com o formulário aberto, a linha em branco fica.
- **`useConfirmacao` aceita blocos** em `consequencia` (parágrafo, lista).
- **Contrato** (`contrato.test.ts`): só `CabecalhoAba.tsx` escreve `page-*`; o
  desenho dele mora em `layout.css` e `responsive.css`, o da faixa em
  `primitives.css`.

### Lote 3 da revisão de design (12/2026): Painel, Plano e Iniciativas mais curtos
- **O que não tem dado não ocupa lugar.** Número do Painel, coluna Impacto ou
  Tendência do Plano e a linha de Total só existem com dado: a falta aparece uma
  vez, em "Faltam dados", e o número volta sozinho com o primeiro valor. O apoio
  diz sobre quantos ele fala ("3 de 20 com valor").
- **"Faltam dados" tem duas formas:** o quadro, ao lado do que explica (Painel), e
  a `linha`, no pé das listas. No celular as duas viram "Faltam dados em N campos".
  Seção de leitura ocasional é `<Dobra>`: nasce recolhida, com o resumo à direita,
  e só monta o conteúdo aberta.
- **Painel** não repete o que outra tela responde: carga é de Pessoas, tratamento
  dos riscos é da Análise, impacto por objetivo é do Plano. "Imprimir" promete uma
  folha (A4 em pé): mexeu na tela, meça o papel.
- **Plano:** a faixa `ResumoPlano` é do plano, não da lista, e um recorte não muda
  a base dela. O link da linha é o próximo passo do KR 1 (`passoDoKr`). Número de
  KR sai por `valorDoKr`, `caminhoDoKr` e `pedidoDeHoje` (`objetivosUi.ts`), como
  foi digitado, até duas casas: 5,89 arredondado para 5,9 é outra meta.
- **"Não move KR" tem uma regra só** (`krQueMove` e `iniciativasSemKr`,
  `planoKr.ts`), do Plano à visão Sem KR. O recorte `iniciativa_sem_kr`
  (`lib/recortes.ts`) leva à lista, mas não é elo partido: fica fora da conta do
  Painel.
- **Iniciativas · Lista** (`IniciativasLista`): uma linha por iniciativa, pronta em
  `linhasDasIniciativas` (`iniciativasUi.ts`); o que a faixa do grupo já diz não se
  repete na linha, e as encerradas esperam recolhidas no fim. A barra, o cabeçalho
  das colunas e a linha são os do rol (Lote 4, abaixo).
- **Iniciativas · Matriz é a antiga aba Priorização:** esforço × impacto e, ao
  lado, a fila na ordem da nota (regras puras em `matriz.ts`). Lê só as abertas com
  nota; a concluída entra pela Situação, com a palavra, e a cancelada nunca. **Uma
  cor só**: quem separa é o lugar, e o número no ponto conta quem o divide.
  Quadrante e ponto filtram a fila sem mudar a posição de ninguém. O modo "Riscos"
  saiu; esforço, impacto e gravidade do risco continuam no formulário dele.
- **A vista mora na sessão** (`iniciativas.vista`) e o endereço a pede na chegada
  (`vista=matriz`): `#tab=priorizacao` e o Ctrl+K abrem a Matriz.
- **`iniciativas.css` fica carregado depois da primeira visita:** classe genérica
  ali vaza para as outras abas. A vista é `.matriz-vista` porque `.matriz` é a
  tabela "Origem e vetor" do Painel.

### Lote 4 da revisão de design (12/2026): Riscos em três modos e Pessoas pela carga
- **O rol é uma peça só** (`rol.css`, `common/BarraDeLista`, `common/GrupoRecolhivel`):
  Tarefas, Iniciativas, Riscos e Pessoas têm o mesmo cartão, cabeçalho de colunas e
  linha; as três primeiras, também a barra (pílulas com contagem, busca com `/`,
  "Filtros"). A
  folha da aba declara `--rol-cols` e o que vai dentro das células, mais nada. As
  formas seguem a largura da PÁGINA (container `rol`), não a da janela: o menu aberto
  tira 160px. A barra conta a própria altura (`--barra-h`), porque o cabeçalho das
  colunas para sob ela; abaixo de 940px ela deixa de acompanhar a rolagem.
- **Riscos tem três modos: Fila, Tabela e Análise.** O Rastro saiu: o que foi feito e
  que objetivo isso protege é a linha aberta da Fila (`CaminhoDoRisco`: ação →
  iniciativa → objetivo, ou o elo que falta com "Vincular"), e a situação se declara
  ali. Quem não sustenta objetivo é o recorte do Painel, na Tabela.
- **Uma linha, três leituras** (`lib/linhasDeRisco.ts`): `linhasDeRisco` prepara cada
  risco uma vez e os três modos leem o mesmo objeto; `noFiltro` é o único filtro. Ele
  mora no `App` (`riscos.filtro`, na sessão), então trocar de modo muda a leitura,
  nunca o recorte. A pílula conta com os outros filtros aplicados, nunca com ela
  mesma. "Faltam dados" (`FALTAS`, `semCampo`) abre a Tabela só com quem falta.
- **Tabela:** seis colunas, sem rolagem lateral nem interna; o resto do cadastro fica
  no formulário e no CSV, sem seletor de colunas (decisão de 12/2026). Vazio vai para
  o fim nas duas direções e o encerrado depois de todos (`ordenarRiscos`). A linha sem
  descrição não é risco, mas pode ter ação: fica à parte, recolhida, com "Descrever a
  ameaça". Excluir é só no formulário, como em Tarefas. No celular é a MESMA tabela
  rearrumada pelo CSS, sem segunda lista de cartões.
- **Análise conta RISCOS** por faixa (`analise.ts`), nunca soma nota: somar escondia
  quem está sem nota, que agora é uma faixa ("Sem nota", `ROTULO_TIER.null`). Todo
  gráfico é botão: recorta os outros e lista os nomes. Campo em branco é lacuna, vai
  por último, e nunca é "quem concentra".
- **Pessoas** (`lib/pessoasCarga.ts`): quem carrega mais vem primeiro, com todas as
  barras na MESMA escala e o teto como traço. Sem carga medida, a linha diz por quê
  (falta esforço, venceu, nada este mês). Quem não tem trabalho nenhum fica numa linha
  só, a um clique. Conta as tarefas do `App`, não uma leitura própria.
- **Número clicável abre exatamente o que contou:** `recorteDaPessoa` põe
  `iniciativas_de:<id>` ou `tarefas_de:<id>` na URL e `itensDoRecorte` refaz a mesma
  conta. O filtro deixado na aba não tira linha do recorte: em Iniciativas e em Tarefas
  ele sai na chegada (o que se filtrar depois vale por cima), na Tabela o recorte vale
  sozinho. O link `objetivo=<id>` abre
  a linha do objetivo no Plano, uma vez por chegada.
- **Toque:** o link curto cresce por `::after` até `--tap-min` (`.links-curtos`), e o de
  baixo não pode cobrir o de cima. Botão fora da vista sai também do teclado
  (`visibility: hidden`), senão o foco some nele.

### Lote 5 da revisão de design (12/2026): Tarefas numa barra só, celular e tema escuro
- **Tarefas é mais um rol**, e a mesma linha serve o computador e o celular: quem a
  rearruma é o CSS (`tarefas.css`), pela largura da página, sem segunda lista de
  cartões. Os quatro números do topo viraram pílulas. A largura ajustável de coluna
  só existe na Planilha.
- **A primeira tela é do que está em jogo:** "Depois" e "Encerradas" abrem recolhidos
  (`tarefas.gruposFechados.v2`). Com busca, filtro, recorte ou pílula que não seja
  Abertas nem Todas, os grupos abrem e nenhum recolhe: esconder o que o filtro achou
  seria um segundo filtro.
- **Quadro e Planilha terminam na janela** (`useSobraDaJanela`): rola o conteúdo deles,
  nunca a página junto. Moram FORA de `.rol-pagina`, que é contêiner de medida e
  prenderia o que é `fixed`, como a cópia do card arrastado. No celular o Quadro volta a
  rolar com a página.
- **Card do Quadro:** glifo · nome em até três linhas, quando, quem e a frente · ⋯. A
  data nunca perde o "há quantos dias", e o card não repete o que a coluna já diz.
- **O menu ⋯ sai por portal com lugar calculado** (`lib/lugarDoMenu.ts`): nunca cobre o
  botão que o abriu nem sai da janela. No celular ele é o caminho para mudar a fila,
  que na linha vira só leitura.
- **Quem passou do Agora tem nome e número** ("acima do limite de 3: Fulano 9"), e o
  nome é o link que resolve. "Cheio" escondia um 9 de 3.
- **Topo do celular:** o nome da aba, se gravou e os botões da página
  (`AcoesNoTopo`, por portal), numa barra só; "+ Nova tarefa" vira "+ Nova", com o
  nome inteiro no `aria-label`. A busca geral mora na folha "Mais", porque telefone não
  tem Ctrl+K. Nos formulários, "Cancelar" sai (`.modal-cancelar`): o × fecha igual e
  pergunta antes de descartar.
- **`useEstreito()` só para o que o CSS não resolve:** mudar um elemento de lugar no DOM
  ou uma medida calculada. O resto é `@media` ou `@container`.
- **No escuro, o que está por cima é mais claro:** página, poço (`--poco`, fundo que
  contém cartões), cartão, trilho e segmento escolhido (`--segmento-ativo`), nesta
  ordem. Fundo de aviso não brilha mais que o conteúdo. O claro não mudou.
- **Área de toque invisível não cobre o vizinho:** o `::after` que cresce até `--tap-min`
  cresce para o lado livre. Para cima, "Marcar as 17" cobria o nome do grupo, e tocar em
  "Agora" marcava as 17.

### Identidade Pague Menos (redesign de 10/2026 — superada pelo Atlas onde divergir)
A tese: o app é um **registro de governança** — guarda decisões, cobra donos e
mede promessa contra entrega — com a linguagem visual do sistema Pague Menos:
**azul é estrutura, coral é alerta**, Montserrat, cantos arredondados como o
símbolo da marca, cartão com sombra curta, composição plana e **títulos que
afirmam o achado** ("21 elos soltos travam a cadeia"). A fonte de design é o
canvas "Gestão de Riscos — redesenho" (Claude Design) e o design system
"Pague Menos"; o app **não usa o logo da Pague Menos** — o glifo é a rede de
decisão própria do produto. Consequências, todas em `tokens.css`:

- **Claro é o padrão** (`#0000BE` rende 12,0:1 sobre o papel e 1,6:1 sobre navy).
  O padrão é declarado no CSS (`:root { color-scheme: light }`), não no JS, para
  o primeiro frame já pintar claro. Os **três** estados do tema são marcados no
  `<html>` (`data-theme="light|dark|system"`), 'system' inclusive — regra presa
  a `[data-theme='dark']` fica muda para quem segue um sistema escuro, então
  refinamento de tema vira token `light-dark()`, nunca seletor de atributo.
  Neutros **azulados** (página `#F6F7FB`, cartão branco); o escuro é o **navy**
  do sistema (palco `#070A1F`, cartão `#10163A`). O chrome fixo — header, rail,
  barra inferior — é opaco, **sem vidro** (nada de `backdrop-filter`).
- **Dois azuis:** `--brand` preenche controle (botão, aba ativa, seleção;
  `#0000BE` no claro, `#5250F5` no escuro, texto branco por cima) e
  `--brand-text` é o azul COMO TEXTO (título, link, número neutro; `#0000BE` /
  `#A5A8FF`). `--brand-core` (`#0000BE` fixo) é o bloco de estrutura: rail,
  cabeçalho de tabela, faixa de insight. Nunca `--brand` como cor de texto no
  escuro.
- **Cor é semáforo, nunca decoração.** Azul é estrutura: navegação, link,
  foco, estado ativo, rail, cabeçalho de tabela. **Coral (`--brand-red`) só onde
  significa ameaça, atraso, perda ou elo partido** — o nó de risco do glifo,
  a série "evitar perda", o toco no Sankey. Nunca como
  destaque; se nada está em alerta, a tela não tem coral. A **camada de risco da
  cadeia é roxa** (`--camada-risco`), justamente para o toco coral do Sankey não
  se confundir com ela. Texto de ameaça usa `--coral-texto` (`#C80027`, ≥5:1);
  `#FF2342` reprova AA abaixo de 18px e fica para preenchimento, ícone e cifra
  grande. Verde só onde algo foi concluído ou está dentro do limite.
- **Etiqueta tem quatro papéis, não sete cores:** `BadgeKind = 'neutro' |
  'atencao' | 'ok' | 'risco'`. Só três recebem croma; `neutro` é texto sobre
  hairline. Categoria (origem, vetor, resposta padrão, status inicial, situação
  do risco) é neutra; croma é para estado. A tinta dos três com cor
  vem dos degraus `-texto` do sistema (`--badge-atencao/-ok/-risco`, ≥4,5:1
  sobre o próprio fundo tingido); os degraus de criticidade (`--tier-*`) passam
  3:1 e servem à marca gráfica, não ao texto. "Mitigar" nem vira etiqueta — repetia o mesmo pill
  tela abaixo; só a exceção (evitar, aceitar, transferir) é etiqueta
  (`RegistroTab/Resposta.tsx`). As quatro camadas da cadeia têm família
  própria, `--camada-objetivo/-iniciativa/-risco/-trabalho`, usada pela lista
  de lacunas e pelo Sankey.
- **Raio diz o papel:** `--r-control` e `--r-card` (14px) em botão, campo e
  cartão; `--r-row` (0) em linha de tabela; `--r-float` (22px) no que flutua —
  modal, gaveta, popover, folha, snackbar; chips e pílulas usam `--r-full`.
- **Toda cifra sai com algarismos tabulares** (`font-variant-numeric:
  tabular-nums`) por uma regra só em `base.css` (score, GUT, prazo, percentual,
  valor, contagem, o número grande do KPI e o do centro do donut), na mesma
  família do texto: não há mais fonte mono. A lista é de CLASSE DE CIFRA, não de
  tudo que tem dígito: `.lista-nota` às vezes é prosa, `.acao-prazo` é o
  contêiner de um campo de data, `.marco-num` são glifos. Texto de tabela é 14px.
- **Anel de foco sólido**, 2px com vão de 2px (`--focus-w`, `--focus-offset`),
  em todo interativo; no CAMPO ele encosta na borda (`base.css`), porque com o vão
  cobria o rótulo, que mora a 4px. O anterior era alpha de 24–32%, invisível
  sobre papel.
- **Texto ≤13px nunca abaixo de `--ink-3`** (5,5:1 no claro, 6,8–7,6:1 no
  escuro). `--ink-4` é o degrau reservado a ≥14px e ao que é decorativo.
- **Vocabulário de vazio, duas formas só** (`.nao-preenchido` em
  `primitives.css`): travessão para o campo que não se aplica; "Não preenchido"
  — itálico, sempre clicável, leva ao campo — para o que se aplica e falta
  preencher. Se preencher muda uma decisão, é link; se não muda, é travessão.
  Nunca `R$ 0` nem `0%` onde a causa é campo em branco: o número sai e a falta
  vai para "Faltam dados"; o KR sem meta ou sem leitura mostra trilha tracejada,
  não barra em 0%.
- **Estado vazio** é "o que é + por que está vazio + o que fazer", com o glifo
  da rede de decisão (`EmptyState` não aceita ícone — a prop existia e ninguém
  renderizava). Famílias de verbo: **Abrir …** navega e recorta; **Declarar …**
  é quando o sistema já provou o fato e falta a pessoa assumi-lo.
- **Confirmação destrutiva nunca é `window.confirm`.** `useConfirmacao()`
  (`common/Confirmacao.tsx`, sobre o `ModalShell` compacto) diz a consequência
  em números ("Os 5 marcos vão junto") e nomeia os dois botões — o verbo, e
  "Manter". Vale para excluir risco, iniciativa, objetivo, pessoa, tarefa,
  mitigação e medição, e para juntar fichas e declarar atingido. Também vale
  para descartar rascunho, recarregar a versão do servidor, remover anexo de
  imagem da tarefa, excluir marco e desvincular ação: `window.confirm` não
  existe mais no app (só o `beforeunload` do navegador, que não é
  substituível). Única exceção, sem diálogo nenhum: o bloco de imagem da nota,
  que o Ctrl+Z desfaz.
- **Shell:** o rail azul (`--rail-bg`) vai de ponta a ponta e leva a marca
  (`common/Marca.tsx`) no topo; o header é só da direita (migalha `Grupo ·
  Seção`, busca "Buscar ou ir para…", sync, tema, autor) e **não navega** — a
  fita de abas saiu: com nove destinos ela não cabia. O glifo da marca volta ao
  header só ≤760px, onde o rail sai, com o topo do Lote 5. Entre 761 e 900px o chip de autor vira o círculo
  das iniciais (nome no `title` e no nome acessível): a folha "Mais", onde ele
  mora no celular, não existe nessa faixa. As regras de cor do rail são
  escopadas em `.nav-rail` porque a folha "Mais" reusa `.rail-item` e continua
  clara. **Tema é `SeletorTema`** — três segmentos escritos (Claro, Escuro,
  Sistema), nunca um botão que cicla.
- **Faixa de KPI = cartões separados**, barra lateral de 6px na cor do estado,
  valor → rótulo → apoio → `status`. `<Kpi status={{ rotulo, kind }}>` escreve
  o juízo em pílula ("Fora do prazo"): a barra colorida sozinha não diz nada.
- **Faixa de insight** (`common/Insight.tsx`, `.insight`): uma frase calculada,
  o que fazer primeiro, com o número. O lugar e as regras são os do Lote 2 (acima).
  Texto fixo nunca. O quadrante de alto impacto e baixo esforço continua se
  chamando **Ganho rápido** (não "Fazer agora") e é o único tingido na Matriz.
- **Juízo do KPI é um só:** `julgar(kind, rotulo)` (`lib/portfolioUi.ts`) devolve
  acento + etiqueta escrita (hoje, só a Triagem tem tile com juízo). O tile que
  carrega `status` não deita no celular (a pílula cortava).
- **Cabeçalho de tabela é claro** (`--ink-3` sobre a superfície) em toda tabela:
  a base de `<table>` mora em `table.css` (vale para a tabela sem classe própria)
  e as tabelas com classe (`.risk-table`, a das tarefas; `.tabela-riscos`;
  `.marcos-tabela`) só ajustam o que lhes é próprio. Lista em grid de `div`
  (Plano, Iniciativas, Fila, Pessoas) tem UM cabeçalho de colunas: repetido a cada
  grupo, pesava mais que informava.
- **Título de Riscos, Tarefas, Pessoas e Triagem** afirma o achado: "20 dos 46
  riscos ainda estão sem nota", "4 tarefas atrasadas, 55 sem dono", "Paulo Mendes
  responde por 12 das 20 iniciativas ativas", "5 itens do plano antigo esperam destino".
  Cada um sai de uma regra que já existe (`linhasDeRisco`, `saudeTrabalho`,
  `concentracaoDeIniciativas`, a fila da Triagem) — o título e a lista nunca contam a
  mesma coisa por duas contas.
- **Triagem usa `<CabecalhoAba>` e `<KpiRow>`** como as outras abas; os KPIs continuam
  clicando para filtrar (`.kpi-strip button.kpi-card`, em `triagem.css`).
- **Visões salvas de Iniciativas** mostram a contagem (`Fim vencido 19`); filtro e
  contagem usam a MESMA regra (`naVisao`). As visões são as do Lote 4.
- **Paleta de comando** (`common/PaletaComando.tsx`, Ctrl/⌘+K): o listener mora
  no `App`, indexa os destinos de `NavRail/secoes.tsx`, os registros das
  camadas e as páginas de Anotações (tipo "Página", para a nota "Triagem" não
  se confundir com a aba), e **não abre enquanto há outro `[role="dialog"]`** —
  o foco preso do modal brigaria com ela. `/` foca a busca de Iniciativas e de Riscos.
- **Modal é diálogo centralizado, não gaveta.** `modal.css` é a única dona:
  `.modal-card` 640px (`data-largo` 960px, `.modal-card--editor` 1040px para risco
  e tarefa, `data-compact` 440px na confirmação), `--r-float`, `--elev-3`, scrim de
  uma cor só nos dois temas (`--bg-overlay`, sem blur — sem vidro). Abaixo de
  760px vira folha inferior (`responsive.css`: 94dvh, raio só no topo, safe-area
  no rodapé). A animação de entrada usa `fill-mode: backwards`, nunca `both`: um
  `transform` residual no cartão o torna o bloco recipiente de todo `position:
  fixed` de dentro. Foi assim que o visualizador de imagem passou a cobrir só o
  modal; hoje ele sai por `createPortal` no `<body>`, como os três modais. As
  abas do risco (`.detail-tabs`) são sublinhado azul e seguem `aria-pressed`
  (o teste consulta `button`). O rodapé é `--bg-sunken` com `border-top`.
- **Paleta e folha "Mais":** a paleta (680px, centralizada) marca o item ativo com
  `--brand-soft` e barra inset azul, e leva o quadradinho da camada da cadeia
  (`data-camada`); o foco é o item destacado (`aria-activedescendant`), então o
  campo não repete o anel. A folha "Mais" é `role="dialog"` com alvos de 48px.
- **Estado vazio** é um cartão (`--elev-1`) com glifo, `contexto` opcional em caixa
  alta, título 18px/800 e a explicação; dentro de um `.card` ele é achatado, sem
  segundo cartão. O título é curto ("Nenhuma tarefa com esses filtros") e o "por
  quê + o que fazer" vai no `hint`.
- **Não existe mais `redesign.css`.** A identidade nova foi fundida nas folhas
  donas (tokens, base, primitives, layout, rail, table, kanban, charts, modal,
  portfolio, triagem, responsive); **não recriar uma camada final** sobre elas.
  Exceção conhecida de hex fora de `tokens.css`: a lupa do `.search-input`
  (`primitives.css`), SVG em data-URI que não troca com o tema. A seta do
  `<select>` é o token `--seta-select`.
- **Nenhum hex literal fora de `tokens.css`.** Nenhum espaçamento fora da escala
  `--sp-*`; nenhum tamanho de fonte fora de `--fs-*`. Altura de controle vem de
  `--control-h`, alvo de toque de `--tap-min`, corpo de campo de `--fs-field` —
  nunca um `height: 32px` novo.
- **Cor semântica viaja por atributo, não por `style={{}}`**: `data-tier`
  (criticidade/priorização/GUT), `data-badge` (resposta/status), `data-accent`
  (KPI). As funções `scoreTier`/`priorizTier` devolvem a
  faixa; o CSS resolve a cor. É o que permite o tema escuro sem tocar em
  componente.
- **Tema**: cada token declara claro e escuro numa linha via `light-dark()`. O
  `color-scheme` do `:root` decide; `[data-theme]` no `<html>` força um lado
  (botão no header, persistido em `riskMatrix.theme.v1`).
- **Elevação:** cartão em repouso leva borda de hairline mais `--elev-1` (sombra
  curta do sistema); `--elev-2` popover e menu · `--elev-3` modal ·
  `--elev-insight` só na faixa de insight. Sem cartão dentro de cartão e sem
  degradê em tela de trabalho.
- Marca no azul oficial (`#0000BE` no claro); conteúdo limitado a `--container`
  (1600px). O glifo da marca é a rede de decisão própria do produto, com o nó
  de risco em coral — não o logo da Pague Menos, e o wordmark nunca é recriado
  em fonte.
- Tipografia: **Montserrat Variable** (eixo de peso, `@fontsource-variable/montserrat/wght.css`)
  para interface, prosa e cifra, auto-hospedada. Sem serif e sem eixo óptico.
  A família fica no `<html>`, não só no `<body>`: sem isso o elemento-raiz caía
  em serif de sistema. Título de página 800, rótulo em caixa alta 700 com
  tracking `--tracking-rotulo`. Montserrat é ~10% mais larga que a Plex que
  substituiu: confira tabela densa a 1280px antes de apertar coluna.
  `font-synthesis: none`, porque peso sintético suja o traço ao lado do real.
  Nenhum tamanho de fonte fora de `--fs-*`; o degrau `--fs-3xs` (10px) existe
  só para micro-rótulo em caixa alta com tracking aberto, nunca para prosa.
- **Um primitivo por papel**: `common/Kpi.tsx` (`<Kpi>` / `<KpiRow>`) é o ÚNICO
  tile de indicador, e `common/Composicao.tsx` a única barra empilhada. Havia
  três componentes de KPI quase idênticos e dois seletores CSS com as mesmas
  regras (`.kpi-card` e `.kpi-tile`) — o resultado eram tamanhos de número
  diferentes para o mesmo papel, dependendo da aba. A faixa é
  `<KpiRow colunas={4}>`, auto-ajuste, ou `linha` (Painel), em que o
  número é caminho para a lista e a lista é o conteúdo. A barra empilhada tem 28px (`--viz-bar-h`) e escreve o valor dentro do segmento que tem
  largura para ele; a legenda continua, porque é ela que identifica. Cabeçalho
  é sempre `<CabecalhoAba>`, e toda aba tem um. O título **afirma o
  achado com número**, calculado dos dados (`cadeiaQuebrada`, `saudeObjetivos`…),
  com texto fixo de reserva no estado vazio.
- Sem ícones externos: glifos Unicode (↓ + × ▲ ▼ ‹ ›) ou desenho em CSS/SVG inline
  (ver `AnexosBadge`). Sem emojis. Cuidado: o Inter **não** tem ☀ ☾ ◐ — glifos
  assim caem em fallback torto.
- **`flex-basis` é base, não teto.** A coluna do Kanban é
  `flex: 0 0 var(--kanban-col-w)` **mais `min-width: 0`**. Sem o piso zerado, o
  `min-width: auto` do flex eleva a largura usada ao min-content do conteúdo, e
  qualquer texto `nowrap` do usuário — o chip de tipo, o nome da iniciativa no
  chip de vínculo — esticava a coluna de 288px para 600px, empurrando as outras
  quatro para fora da tela. Com o piso zerado quem cede é o texto, com
  reticências. Vale para todo item de flex-row que contém texto livre.
- A largura da coluna é **um token só** (`--kanban-col-w`), redefinido para 82vw
  no celular; a cópia levantada no arraste tem a largura do próprio card. Eram
  dois literais (288px e 272px) e já divergiam.
- **A coluna do quadro ocupa o que sobra da viewport** (`100dvh -
  --kanban-offset`, medido por `useSobraDaJanela`), com piso de três cards
  (`--kanban-col-h`, derivado de `--kanban-card-h`); numa janela baixa quem
  rola é a página. Era uma janela fixa de cinco cards de 172px (984px), mais
  alta que a tela. O card **não tem altura mínima** — o piso de 172px deixava
  32 a 49px vazios em todo card. `--kanban-card-h` (86px) é o card
  REPRESENTATIVO; não travar a altura do card com ele. Até quatro colunas
  (fila, status), elas dividem a largura (`flex: 1`, teto de 480px); por
  responsável continua a largura fixa e o quadro rola na horizontal.
- **Camada fixa não tolera `transform` em contêiner de página.** `transform`,
  `filter`, `contain` ou `will-change` num ancestral — mesmo identidade, mesmo
  residual de `animation-fill-mode: both` — tornam o elemento o bloco recipiente
  de todo descendente `position: fixed`. Modal, lightbox, guia GUT em folha e
  menu do Kanban param de medir a viewport e passam a medir a aba: o diálogo
  nasce deslocado (largura do rail + altura do header) e o rodapé com "Salvar"
  cai fora da tela. Foi o que a animação de entrada de `.tab-page` fazia; hoje
  ela anima só opacidade. Os três modais (`ModalShell`, `TarefaEditModal`,
  `EditModal`) saem por `createPortal` no `<body>` como segunda linha de defesa.
  Altura de modal é `dvh`, nunca `vh` — com a barra de endereço aberta `vh` mede
  a tela inteira e empurra o rodapé para fora.
- O visualizador de imagem em tela cheia é escuro nos dois temas (`--scrim`,
  `--scrim-ink`): scrim claro lava as cores da imagem.

### Navegação e formulários
- `navigation.ts` e `useAppNavigation` mantêm destino e seleção na URL, com
  Voltar/Avançar do navegador. `useDraftGuard` protege rascunhos ao fechar,
  trocar de destino ou sair da página, e devolve `[fechar, dialogo]` — a tela
  renderiza o `dialogo`. O guard de navegação é **assíncrono**: `canNavigate()`
  devolve Promise e para no primeiro "não"; `useAppNavigation` restaura o hash
  na hora no Voltar e só o reaplica se o usuário confirmar e nada mais navegou
  no meio. `irPara` é `async`. Não salvar implicitamente ao fechar.
- **Enquanto uma navegação guardada espera, o destino pedido tem a vez.** Quem
  navega depois dos guards chama `perguntar()` (o `canNavigate` que conta como
  espera), nunca `canNavigate()` direto. Correção automática da URL é
  `navigate(..., true)` e é **descartada** durante a espera (devolve `false`);
  sem isso a escolha automática da primeira página trocava o hash no meio do
  diálogo e o Voltar sumia calado. Navegação explícita mais nova ainda ganha.
- `useSessionState` preserva busca, filtros e ordenação das listas principais
  na sessão. Os atalhos do Painel levam os IDs da lacuna ao destino e oferecem
  limpeza explícita do recorte.
- Vínculo risco–iniciativa sempre passa pela ação. O seletor busca nome e
  objetivo, exclui novos vínculos com iniciativas encerradas e permite ler
  vínculos históricos. Ações canceladas não contam como cobertura ativa.
- O modal do risco separa Resumo, Tratamento e Histórico. Prioridade e retorno
  da iniciativa ficam em seção recolhível. Os campos e fórmulas continuam os mesmos.

### Mobile
- **Três faixas de navegação, uma lista de destinos.** `NavRail/secoes.tsx` é a
  fonte única (ícones, grupos, ordem), lida pelo `NavRail`, pela `NavBottom` e
  pela paleta: rail pela preferência gravada (≥1101px), rail **recolhido à
  força** e sem o botão "Recolher" (761–1100, `FAIXA_RECOLHIDA`, nome no
  `title` e no `aria-label`) e barra inferior (≤760). As regras de visibilidade
  ficam juntas no fim de `styles/rail.css` — separadas, duas formas aparecem ao
  mesmo tempo numa faixa que ninguém olhou. A barra inferior tem 4 destinos
  fixos (`DESTINOS_BARRA`: Painel, Iniciativas, Riscos e Tarefas; o Plano se lê em
  reunião) + "Mais", que abre a folha com a busca geral, os grupos inteiros, o
  chip de autor e o botão de tema. Tema e autor moram no `App`,
  como `useTasks`: dois `useState` dariam duas verdades sobre o mesmo tema.
- **A adaptação a toque é um bloco só** — `@media (pointer: coarse) and
  (max-width: 1100px)` em `tokens.css`, que troca três valores. Todo controle já
  lê o token, então não existe (e não deve nascer) regra de toque por
  componente. A única coisa que muda de COMPORTAMENTO na mesma faixa é a
  bolha de formato das Anotações, que cede à barra acima do teclado
  (`FAIXA_TOQUE`, a mesma consulta). `--tap-min` é PISO, não tamanho: botão de
  ícone declara `max(<repouso>, var(--tap-min))`, e no desktop o piso é zero.
- **16px em campo não é gosto:** abaixo disso o Safari do iOS amplia a viewport
  ao focar e não volta. É o que `--fs-field` resolve.
- **O nome vem primeiro em toda lista**, com a taxonomia embaixo dele, e prioridade
  sai sem pílula: não é severidade. Na Tabela de riscos, em Iniciativas e em Pessoas a
  linha inteira abre o item; na Fila ela abre o caminho, e o nome abre o risco. No
  celular o botão da Fila vai para dentro da linha aberta, depois da evidência.
- **Nenhuma lista tem segunda forma para o celular.** É a mesma linha, rearrumada pelo
  CSS: montar por largura em JS quebraria o modo salvo, e duas formas no DOM divergiam.
- **A tabela dos marcos (`.marcos-tabela`) empilha** com `data-rotulo` + `::before`.
- **Chrome acima do conteúdo é o inimigo:** faixa de KPI deita (rótulo e número
  na mesma linha, via `:has()` — só o tile sem barra/subtítulo), a barra
  da lista é uma fileira (pílulas que rolam de lado, lupa e "Filtros", com selo de
  quantos recortes estão ativos), o subtítulo da página sai e o nome da aba e os botões
  sobem para a barra do topo. Sem isso o primeiro cartão da aba Tarefas nascia a 850px.
- **Lista → detalhe:** Iniciativas em toda largura ("← Voltar ao portfólio"
  devolve a rolagem e o foco à linha aberta, uma vez); Anotações a ≤960px
  ("‹ Páginas", `DUAS_COLUNAS`; o porquê está em "Aba Anotações").
- `viewport-fit=cover` no `index.html` e `env(safe-area-inset-*)` em tudo que é
  fixo na base (barra, barra de formato das Anotações, rodapé de modal, folhas,
  snackbar).

### Data viz (regras do skill `dataviz`)
- Vão de 2px de superfície (`--viz-gap`) entre preenchimentos adjacentes: células
  do heatmap, segmentos empilhados, arcos do donut (`src/lib/donut.ts`).
- Marcas finas (barra de 8px, anel de donut de 14px); eixos e grade recessivos.
- Anel de superfície de 2px em marca que se sobrepõe (bolhas da matriz).
- Legenda sempre presente; **identidade nunca por cor sozinha** — toda cor de
  tier aparece junto do número ou do rótulo. Isso não é decoração: a escada
  semáforo verde→amarelo→laranja→vermelho não passa nos limites de daltonismo
  por matiz (médio `#B8901F` × alto `#D97706` medem ΔE 1.1 em deuteranopia).
- Célula vazia do heatmap mostra o `0`, não texto transparente. A célula cheia é
  TINGIDA (24% da faixa) com contorno inset da faixa, o número a 18px e a
  pontuação P × I escrita embaixo: a faixa nunca viaja só por cor.
- O **Sankey da cadeia** (`PainelTab/SankeyCadeia.tsx`) é SVG inline sem lib.
  A altura de cada coluna cresce com a **raiz quadrada** do total — três
  objetivos e sessenta tarefas na mesma tela é a forma normal do domínio, e em
  escala linear os objetivos viravam um fio de 10px; as partes dentro de uma
  coluna continuam proporcionais e todo número está escrito. O SVG encolhe com a
  tela, então a letra cresce por degrau (`--sankey-corpo`). A ≤760px o desenho dá
  lugar a `.cadeia-curta` (uma camada por linha, com o total e os soltos), por
  CSS — os dois ficam no DOM. O nome da ponta solta começa DEPOIS do toco e nunca encosta em outro
  (`semEncostar`); o número da faixa pousa perto da coluna de chegada.
- Na **Matriz de Iniciativas** o nome do ponto nunca cobre outro nome, outro
  ponto nem o nome do quadrante (`nomesQueCabem`, `matriz.ts`): sem lugar, some e
  continua no hover, que é cruzado com a fila. A conta é feita na medida do menor
  gráfico (`GRAFICO`); abaixo dela o CSS esconde os nomes, e mudar um lado sem o
  outro quebra o contrato.

## Idioma
Toda a UI e cópia em **português (Brasil)**.

## Ao fazer alterações
- Mudanças pequenas: alterar só o que foi pedido; não redesenhar o que não foi solicitado.
- Manter os cálculos de `score`/`prioriz` e as faixas de cor idênticos, salvo instrução explícita.

