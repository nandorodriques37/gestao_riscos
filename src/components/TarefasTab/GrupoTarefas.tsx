import { useState, type ReactNode } from 'react';
import type { VagasAgora } from '../../lib/agrupamentoDono';
import { JANELA_VENCE_DIAS, somaDias, type AcimaDoLimite } from '../../lib/filaTarefas';
import { formatarData } from '../../lib/portfolioLabels';
import { hojeISO } from '../../lib/portfolioMetrics';
import { comFalta } from '../../lib/recorteTarefas';
import { initials } from '../../lib/taskRows';
import type { CorFaixa } from '../common/FaixaGrupo';
import { GrupoRecolhivel } from '../common/GrupoRecolhivel';
import { useCheckin } from './checkin';
import { useCriarEmLinha } from './criarEmLinha';
import { useEscolherAgora } from './escolherAgora';
import { ExcessoDoAgora } from './ExcessoDoAgora';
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
  children: ReactNode;
}

/**
 * Um grupo da Lista: a faixa com o nome e, à direita, o que pede decisão. O
 * número é o de linhas NA TELA, não o de abertas: a faixa tem de bater com o que
 * está embaixo dela.
 */
export function GrupoTarefas({ grupo, aberto, onAlternar, excesso = [], children }: GrupoTarefasProps) {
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

  return (
    <GrupoRecolhivel
      titulo={nome} n={linhas.length} unidade={['tarefa', 'tarefas']} cor={cor}
      icone={tipo === 'pessoa' ? <span className="grupo-iniciais">{semDono ? '?' : initials(nome)}</span> : undefined}
      direita={(
        <ResumoDoGrupo
          grupo={grupo} aberto={aberto} excesso={excesso}
          onNova={() => { if (!aberto) onAlternar?.(); setCriando(true); }}
        />
      )}
      aberto={aberto}
      onAlternar={onAlternar && (() => { setCriando(false); onAlternar(); })}
    >
      {criando && <NovaTarefaEmLinha grupo={grupo} onFechar={() => setCriando(false)} />}
      {children}
    </GrupoRecolhivel>
  );
}

/** À direita da faixa, do que se decide agora ao que só informa; "+ Nova" fecha a fila. */
function ResumoDoGrupo({ grupo, aberto, excesso, onNova }: {
  grupo: GrupoLista; aberto: boolean; excesso: readonly AcimaDoLimite[]; onNova: () => void;
}) {
  const selecao = useSelecao();
  const escolher = useEscolherAgora();
  const checkin = useCheckin();
  const criar = useCriarEmLinha();

  const { id, nome, linhas, semDono, inativa, atrasadas, riscoCritico } = grupo;
  const tipo = tipoDoGrupo(grupo);
  const ids = linhas.map(r => r.task.id);
  const marcado = ids.length > 0 && ids.every(i => selecao.marcadas.has(i));
  const vagas = 'agora' in grupo ? grupo.agora : null;
  // Na semana o grupo é a seção, não a pessoa.
  const pessoa = 'donoId' in grupo ? grupo.donoId : id;
  const semDonoN = 'semDonoN' in grupo ? grupo.semDonoN : 0;
  const semPrazo = linhas.filter(r => comFalta(r, 'semPrazo')).length;
  // Rotina também cai em "Mais adiante", e não tem data a prometer.
  const comData = linhas.every(r => r.task.prazo && r.task.triagem !== 'rotina');
  const nCheckin = tipo === 'pessoa' && !semDono && checkin ? checkin.pendentes(id) : 0;

  return (
    <>
      {selecao.ativa && ids.length > 0 && (
        <button
          type="button" className="link-ini" aria-pressed={marcado}
          aria-label={`${marcado ? 'Desmarcar' : 'Marcar'} as ${ids.length} de ${nome}`}
          onClick={() => selecao.alternarGrupo(ids)}
        >
          {marcado ? 'Desmarcar' : 'Marcar'} as <span className="tabular">{ids.length}</span>
        </button>
      )}
      {inativa && <span className="badge" data-badge="neutro">inativa</span>}
      <ExcessoDoAgora excesso={excesso} />
      {vagas && <Vagas vagas={vagas} comNome={tipo === 'pessoa'} />}
      {vagas?.excedido && !semDono && escolher && (
        <button
          type="button" className="link-ini"
          aria-label={`Escolher as ${vagas.limite} tarefas do Agora de ${nome}`} onClick={() => escolher(pessoa)}
        >
          Escolher {vagas.limite}
        </button>
      )}
      {nCheckin > 0 && (
        <button
          type="button" className="link-ini"
          aria-label={`Check-in de prazo de ${nome}: ${nCheckin} ${nCheckin === 1 ? 'tarefa' : 'tarefas'}`}
          onClick={() => checkin!.abrir(id)}
        >
          Check-in <span className="tabular">{nCheckin}</span>
        </button>
      )}
      {/* Na seção Atrasadas da semana o nome já diz. */}
      {atrasadas > 0 && id !== 'atrasadas' && (
        <span data-alerta="true"><b className="tabular">{atrasadas}</b> {atrasadas === 1 ? 'atrasada' : 'atrasadas'}</span>
      )}
      {riscoCritico > 0 && <span><b className="tabular">{riscoCritico}</b> em risco crítico</span>}
      {semDonoN > 0 && <span data-alerta="true"><b className="tabular">{semDonoN}</b> sem dono</span>}
      {/* Aberta, cada linha já oferece "definir prazo". */}
      {!aberto && semPrazo > 0 && id !== 'sem_prazo' && <span><b className="tabular">{semPrazo}</b> sem prazo</span>}
      {id === 'mais_adiante' && comData && <span>depois de <span className="tabular">{formatarData(somaDias(hojeISO(), JANELA_VENCE_DIAS))}</span></span>}
      {criar?.presetDoGrupo(grupo) != null && (
        <button type="button" className="link-ini tf-nova" aria-label={`Nova tarefa em ${nome}`} onClick={onNova}>
          +<span className="rol-unidade"> Nova</span>
        </button>
      )}
    </>
  );
}

/** Um quadradinho por vaga e o número escrito: "cheio" escondia um 9 de 3. */
function Vagas({ vagas, comNome }: { vagas: VagasAgora; comNome: boolean }) {
  const { ocupadas, limite, cheio, excedido } = vagas;
  const nome = excedido ? `Agora acima do limite: ${ocupadas} de ${limite}`
    : cheio ? `Agora cheio: ${ocupadas} de ${limite}`
      : `Agora: ${ocupadas} de ${limite} vagas ocupadas`;
  return (
    <span className="tf-agora tabular" role="img" aria-label={nome} data-alerta={excedido || undefined}>
      {comNome && 'Agora '}
      <span className="tf-vagas">
        {Array.from({ length: limite }, (_, i) => <i key={i} data-cheia={i < ocupadas || undefined} />)}
      </span>
      {ocupadas} de {limite}
    </span>
  );
}
