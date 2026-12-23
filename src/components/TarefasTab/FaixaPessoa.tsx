import type { GrupoDono } from '../../lib/agrupamentoDono';
import { comFalta } from '../../lib/recorteTarefas';
import { useCheckin } from './checkin';
import { useCriarEmLinha } from './criarEmLinha';
import { EscolherDoGrupo, MarcarGrupo, Vagas } from './GrupoTarefas';
import { useSelecao } from './selecao';

/** Leva à Semana de uma pessoa. Nulo na lista = quem usa o app não tem Semana. */
export interface VerSemana {
  tem: (donoId: string) => boolean;
  abrir: (donoId: string) => void;
}

/**
 * A faixa de uma pessoa na Lista por responsável, sempre com as mesmas colunas:
 * o time se compara de cima a baixo sem abrir ninguém. Onde não cabem colunas, os
 * mesmos números viram uma linha de texto (`tarefas.css`).
 */
export function FaixaPessoa({ grupo, aberto, onAlternar, onNova, verSemana }: {
  grupo: GrupoDono; aberto: boolean; onAlternar?: () => void; onNova: () => void; verSemana?: VerSemana;
}) {
  const selecao = useSelecao();
  const checkin = useCheckin();
  const criar = useCriarEmLinha();
  const { id, nome, linhas, semDono, inativa, atrasadas, riscoCritico, agora } = grupo;
  const nCheckin = semDono || !checkin ? 0 : checkin.pendentes(id);

  return (
    <>
      <span className="tf-p-extra">
        {inativa && <span className="badge" data-badge="neutro">inativa</span>}
        {riscoCritico > 0 && <span><b className="tabular">{riscoCritico}</b> em risco crítico</span>}
      </span>
      <span className="tf-p-agora">
        {agora ? <Vagas vagas={agora} comNome /> : <span className="tf-p-vazio" aria-hidden="true">—</span>}
        <EscolherDoGrupo vagas={agora} pessoa={id} nome={nome} />
      </span>
      <Numero n={atrasadas} rotulo={atrasadas === 1 ? 'atrasada' : 'atrasadas'} alerta />
      <Numero n={linhas.filter(r => comFalta(r, 'semPrazo')).length} rotulo="sem prazo" />
      {/* A pílula ao lado do nome já diz para o leitor de tela. */}
      <span className="tf-p-total tabular" aria-hidden="true">{linhas.length}</span>
      <span className="tf-p-acoes">
        {selecao.ativa ? <MarcarGrupo ids={linhas.map(r => r.task.id)} nome={nome} /> : (
          <>
            {semDono && !aberto && onAlternar && (
              <button
                type="button" className="link-ini"
                onClick={e => {
                  // Aberto o grupo, este botão some: o foco vai para o nome dele.
                  e.currentTarget.closest('.rol-grupo')?.querySelector<HTMLElement>('.grupo-toggle')?.focus();
                  onAlternar();
                }}
              >
                Dar um dono →
              </button>
            )}
            {nCheckin > 0 && (
              <button
                type="button" className="link-ini tf-p-checkin"
                aria-label={`Check-in de prazo de ${nome}: ${nCheckin} ${nCheckin === 1 ? 'tarefa' : 'tarefas'}`}
                onClick={() => checkin!.abrir(id)}
              >
                Check-in
              </button>
            )}
            {aberto && criar?.presetDoGrupo(grupo) != null && (
              <button type="button" className="link-ini tf-p-nova" aria-label={`Nova tarefa em ${nome}`} onClick={onNova}>+ Nova</button>
            )}
            {verSemana?.tem(id) && (
              <button type="button" className="link-ini tf-p-semana" aria-label={`Ver a semana de ${nome}`} onClick={() => verSemana.abrir(id)}>
                <span className="tf-p-ver">Ver semana</span><span className="tf-p-curto">Semana</span> →
              </button>
            )}
          </>
        )}
      </span>
    </>
  );
}

function Numero({ n, rotulo, alerta = false }: { n: number; rotulo: string; alerta?: boolean }) {
  return (
    <span className="tf-p-num" data-alerta={(alerta && n > 0) || undefined} data-zero={n === 0 || undefined}>
      <b className="tabular">{n}</b><span className="tf-p-rotulo"> {rotulo}</span>
    </span>
  );
}
