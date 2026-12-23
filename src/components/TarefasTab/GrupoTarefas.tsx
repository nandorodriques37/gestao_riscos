import { useState, type ReactNode } from 'react';
import type { VagasAgora } from '../../lib/agrupamentoDono';
import { JANELA_VENCE_DIAS, somaDias, type AcimaDoLimite } from '../../lib/filaTarefas';
import { rotuloVencimentos } from '../../lib/filaRotulos';
import { formatarData } from '../../lib/portfolioLabels';
import { hojeISO } from '../../lib/portfolioMetrics';
import { comFalta } from '../../lib/recorteTarefas';
import { initials } from '../../lib/taskRows';
import type { CorFaixa } from '../common/FaixaGrupo';
import { GrupoRecolhivel } from '../common/GrupoRecolhivel';
import { useCriarEmLinha } from './criarEmLinha';
import { useEscolherAgora } from './escolherAgora';
import { ExcessoDoAgora } from './ExcessoDoAgora';
import { FaixaPessoa, type VerSemana } from './FaixaPessoa';
import { tipoDoGrupo, type GrupoLista } from './gruposDaLista';
import { NovaTarefaEmLinha } from './NovaTarefaEmLinha';
import { useSelecao } from './selecao';

interface GrupoTarefasProps {
  grupo: GrupoLista;
  aberto: boolean;
  /** Ausente = o grupo não recolhe (há um recorte ligado). */
  onAlternar?: () => void;
  /** Só na faixa do Agora por fila: quem passou das vagas. */
  excesso?: readonly AcimaDoLimite[];
  /** As atrasadas que o título da aba já anuncia: a faixa não repete o mesmo número. */
  atrasadasNoTitulo?: number;
  /** Só na faixa de uma pessoa. */
  verSemana?: VerSemana;
  children: ReactNode;
}

/**
 * Um grupo da Lista: a faixa com o nome e, à direita, o que pede decisão. O
 * número é o de linhas NA TELA, não o de abertas: a faixa tem de bater com o que
 * está embaixo dela.
 */
export function GrupoTarefas({ grupo, aberto, onAlternar, excesso = [], atrasadasNoTitulo = 0, verSemana, children }: GrupoTarefasProps) {
  const [criando, setCriando] = useState(false);
  const { id, nome, semDono, linhas } = grupo;
  const tipo = tipoDoGrupo(grupo);
  const secao = tipo === 'fila' || tipo === 'semana' ? id : null;
  // Sem dono e atraso são o elo partido; o Agora é a faixa da marca; encerradas,
  // entrega feita. O resto é trabalho.
  const cor: CorFaixa = semDono || secao === 'atrasadas' ? 'alerta'
    : secao === 'agora' ? 'petroleo'
      : secao === 'encerradas' ? 'objetivo'
        : 'trabalho';

  function abrirNova() {
    if (!aberto) onAlternar?.();
    setCriando(true);
  }

  return (
    <GrupoRecolhivel
      titulo={nome} n={linhas.length} unidade={['tarefa', 'tarefas']} cor={cor}
      icone={tipo === 'pessoa' ? <span className="grupo-iniciais">{semDono ? '?' : initials(nome)}</span> : undefined}
      direita={'donoId' in grupo || 'tipoGrupo' in grupo
        ? <ResumoDoGrupo grupo={grupo} aberto={aberto} excesso={excesso} atrasadasNoTitulo={atrasadasNoTitulo} onNova={abrirNova} />
        : <FaixaPessoa grupo={grupo} aberto={aberto} onAlternar={onAlternar} onNova={abrirNova} verSemana={verSemana} />}
      aberto={aberto}
      onAlternar={onAlternar && (() => { setCriando(false); onAlternar(); })}
    >
      {criando && <NovaTarefaEmLinha grupo={grupo} onFechar={() => setCriando(false)} />}
      {children}
    </GrupoRecolhivel>
  );
}

/** À direita da faixa, do que se decide agora ao que só informa; "+ Nova" fecha a fila. */
function ResumoDoGrupo({ grupo, aberto, excesso, atrasadasNoTitulo, onNova }: {
  grupo: GrupoLista; aberto: boolean; excesso: readonly AcimaDoLimite[]; atrasadasNoTitulo: number; onNova: () => void;
}) {
  const selecao = useSelecao();
  const criar = useCriarEmLinha();

  const { id, nome, linhas, atrasadas, riscoCritico } = grupo;
  const vagas = 'agora' in grupo ? grupo.agora : null;
  const semDonoN = 'semDonoN' in grupo ? grupo.semDonoN : 0;
  const semPrazo = linhas.filter(r => comFalta(r, 'semPrazo')).length;
  const porFila = tipoDoGrupo(grupo) === 'fila';
  // No Agora falta de prazo é decisão, mesmo com as linhas à vista: são 10 de 17.
  const dizSemPrazo = semPrazo > 0 && id !== 'sem_prazo' && (!aberto || (porFila && id !== 'depois'));
  // O título da aba já disse as mesmas atrasadas, e a seção Atrasadas é só isso.
  const dizAtrasadas = atrasadas > 0 && id !== 'atrasadas' && !(porFila && atrasadas === atrasadasNoTitulo);
  const vencem = porFila && id !== 'agora' ? rotuloVencimentos(linhas.map(r => (r.atrasada ? null : r.venceEmDias))) : null;
  // Rotina também cai em "Mais adiante", e não tem data a prometer.
  const comData = linhas.every(r => r.task.prazo && r.task.triagem !== 'rotina');

  return (
    <>
      {selecao.ativa && <MarcarGrupo ids={linhas.map(r => r.task.id)} nome={nome} />}
      <ExcessoDoAgora excesso={excesso} />
      {vagas && <Vagas vagas={vagas} />}
      {/* Na semana o grupo é a seção, não a pessoa. */}
      <EscolherDoGrupo vagas={vagas} pessoa={'donoId' in grupo ? grupo.donoId : id} nome={nome} />
      {vencem && <b className="tabular">{vencem}</b>}
      {dizAtrasadas && (
        <span data-alerta="true"><b className="tabular">{atrasadas}</b> {atrasadas === 1 ? 'atrasada' : 'atrasadas'}</span>
      )}
      {riscoCritico > 0 && <span><b className="tabular">{riscoCritico}</b> em risco crítico</span>}
      {semDonoN > 0 && <span data-alerta="true"><b className="tabular">{semDonoN}</b> sem dono</span>}
      {dizSemPrazo && <span><b className="tabular">{semPrazo}</b> sem prazo</span>}
      {id === 'mais_adiante' && comData && <span>depois de <span className="tabular">{formatarData(somaDias(hojeISO(), JANELA_VENCE_DIAS))}</span></span>}
      {criar?.presetDoGrupo(grupo) != null && (
        <button type="button" className="link-ini tf-nova" aria-label={`Nova tarefa em ${nome}`} onClick={onNova}>
          +<span className="rol-unidade"> Nova</span>
        </button>
      )}
    </>
  );
}

/** "Marcar as 17": o grupo inteiro na seleção múltipla. */
export function MarcarGrupo({ ids, nome }: { ids: string[]; nome: string }) {
  const selecao = useSelecao();
  if (ids.length === 0) return null;
  const marcado = ids.every(i => selecao.marcadas.has(i));
  return (
    <button
      type="button" className="link-ini" aria-pressed={marcado}
      aria-label={`${marcado ? 'Desmarcar' : 'Marcar'} as ${ids.length} de ${nome}`}
      onClick={() => selecao.alternarGrupo(ids)}
    >
      {marcado ? 'Desmarcar' : 'Marcar'} as <span className="tabular">{ids.length}</span>
    </button>
  );
}

/** "Escolher 3", só para quem passou das vagas. */
export function EscolherDoGrupo({ vagas, pessoa, nome }: { vagas: VagasAgora | null; pessoa: string; nome: string }) {
  const escolher = useEscolherAgora();
  if (!vagas?.excedido || !escolher) return null;
  return (
    <button
      type="button" className="link-ini tf-escolher"
      aria-label={`Escolher as ${vagas.limite} tarefas do Agora de ${nome}`} onClick={() => escolher(pessoa)}
    >
      Escolher {vagas.limite}
    </button>
  );
}

/** Um quadradinho por vaga e o número escrito: "cheio" escondia um 9 de 3. */
export function Vagas({ vagas, comNome = false }: { vagas: VagasAgora; comNome?: boolean }) {
  const { ocupadas, limite, cheio, excedido } = vagas;
  const nome = excedido ? `Agora acima do limite: ${ocupadas} de ${limite}`
    : cheio ? `Agora cheio: ${ocupadas} de ${limite}`
      : `Agora: ${ocupadas} de ${limite} vagas ocupadas`;
  return (
    <span className="tf-agora tabular" role="img" aria-label={nome} data-alerta={excedido || undefined}>
      {comNome && <span className="tf-p-rotulo">Agora</span>}
      <span className="tf-vagas">
        {Array.from({ length: limite }, (_, i) => <i key={i} data-cheia={i < ocupadas || undefined} />)}
      </span>
      {ocupadas} de {limite}
    </span>
  );
}
