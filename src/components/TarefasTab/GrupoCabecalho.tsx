import type { GrupoDono, VagasAgora } from '../../lib/agrupamentoDono';
import type { GrupoFila } from '../../lib/agrupamentoFila';
import type { GrupoFrente } from '../../lib/agrupamentoFrente';
import type { GrupoSemana } from '../../lib/minhaSemana';
import { initials } from '../../lib/taskRows';
import { plural } from '../../lib/portfolioLabels';
import { FaixaGrupo, type CorFaixa } from '../common/FaixaGrupo';
import { useEscolherAgora } from './escolherAgora';
import { useCheckin } from './checkin';
import { useSelecao } from './selecao';

/** Grupo da Lista: por pessoa, por fila, por frente, ou seção da semana. */
export type GrupoLista = GrupoDono | GrupoFila | GrupoFrente | GrupoSemana;

function ehGrupoFila(g: GrupoLista): g is GrupoFila {
  return 'tipoGrupo' in g && g.tipoGrupo === 'fila';
}

function ehGrupoFrente(g: GrupoLista): g is GrupoFrente {
  return 'tipoGrupo' in g && g.tipoGrupo === 'frente';
}

function ehGrupoSemana(g: GrupoLista): g is GrupoSemana {
  return 'tipoGrupo' in g && g.tipoGrupo === 'semana';
}

interface GrupoCabecalhoProps {
  grupo: GrupoLista;
  aberto: boolean;
  onToggle: () => void;
  /** id do bloco que o botão abre e fecha, para `aria-controls`. */
  controla: string;
}

/**
 * Cabeçalho de um grupo da Lista — o mesmo na tabela e nos cartões do celular,
 * e o MESMO `FaixaGrupo` do Painel, de Iniciativas e de Riscos: um agrupamento
 * só no app. A faixa inteira recolhe (o botão do nome se estica sobre ela);
 * vagas do Agora e alertas ficam à direita.
 *
 * O número é o de linhas NA TELA ("8 tarefas"), não o de abertas: o filtro de
 * status pode mostrar concluídas, e o cabeçalho tem de bater com o que está
 * embaixo dele. Atrasadas e risco crítico são trabalho aberto por definição.
 *
 * Por pessoa, o cabeçalho também diz quantas das 3 vagas do Agora ela ocupa —
 * é o número que explica por que mover mais uma tarefa para lá vai ser recusado.
 *
 * A barra de status de um segmento saiu: com a aba aberta em "Abertas" ela era
 * quase sempre uma cor só, e a composição já está nas linhas.
 */
export function GrupoCabecalho({ grupo, aberto, onToggle, controla }: GrupoCabecalhoProps) {
  const { nome, semDono, inativa, linhas, atrasadas, riscoCritico } = grupo;
  const porFila = ehGrupoFila(grupo);
  const porFrente = ehGrupoFrente(grupo);
  const semana = ehGrupoSemana(grupo) ? grupo : null;
  const agora = !porFila && !porFrente ? grupo.agora : null;
  const semDonoN = porFila || porFrente ? grupo.semDonoN : 0;
  // Na semana o grupo é a seção; a pessoa é quem usa o app.
  const donoDoGrupo = semana ? semana.donoId : grupo.id;
  const escolherAgora = useEscolherAgora();
  // Acima do limite, o cabeçalho oferece o conserto: escolher as 3 que ficam.
  const podeEscolher = agora?.excedido && !semDono && escolherAgora != null;
  // Check-in de prazo: só no grupo de uma pessoa, e só com o que decidir.
  const checkin = useCheckin();
  const porPessoa = !porFila && !porFrente && !semana && !semDono;
  const nCheckin = porPessoa && checkin ? checkin.pendentes(grupo.id) : 0;
  // Selecionando: marcar o grupo inteiro de uma vez.
  const selecao = useSelecao();
  const idsDoGrupo = linhas.map(r => r.task.id);
  const grupoMarcado = idsDoGrupo.length > 0 && idsDoGrupo.every(id => selecao.marcadas.has(id));
  const temPrazoAberto = linhas.some(r => (
    r.normSt !== 'Concluída' && r.normSt !== 'Cancelada' && r.task.triagem !== 'rotina' && Boolean(r.task.prazo)
  ));
  // Sem dono é elo partido (laranja); o Agora é a faixa da marca; encerradas,
  // entrega feita (verde). O resto é trabalho.
  const cor: CorFaixa = semDono ? 'alerta'
    : porFila && grupo.id === 'agora' ? 'petroleo'
    : porFila && grupo.id === 'encerradas' ? 'objetivo'
    : semana?.id === 'agora' ? 'petroleo'
    : semana?.id === 'atrasadas' ? 'alerta'
    : 'trabalho';

  const alertas = (
    <>
      {/* Na seção Atrasadas da semana o nome já diz. */}
      {atrasadas > 0 && semana?.id !== 'atrasadas' && (
        <span className="badge tabular" data-badge="risco">{plural(atrasadas, 'atrasada', 'atrasadas')}</span>
      )}
      {riscoCritico > 0 && (
        <span className="tier-chip tabular" data-tier="critico">
          <span className="tier-dot" />
          {riscoCritico} risco crítico
        </span>
      )}
      {semDonoN > 0 && (
        <span className="badge tabular" data-badge="risco">{semDonoN} sem dono</span>
      )}
      {/* "Nada atrasado" só diz algo quando há prazo para vencer: num grupo
          sem nenhuma data o selo verde afirmava o que ninguém mediu. */}
      {atrasadas === 0 && riscoCritico === 0 && semDonoN === 0 && temPrazoAberto && (
        <span className="badge" data-badge="ok">Nada atrasado</span>
      )}
    </>
  );

  return (
    <FaixaGrupo
      className="grupo-faixa"
      cor={cor}
      // Por pessoa, as iniciais no círculo; por fila, o ponto na cor da faixa.
      icone={porFila || porFrente || semana ? undefined : <span className="grupo-iniciais">{semDono ? '?' : initials(nome)}</span>}
      titulo={(
        <button
          type="button"
          className="grupo-toggle"
          aria-expanded={aberto}
          aria-controls={controla}
          onClick={onToggle}
        >
          <span className="grupo-seta" aria-hidden="true">{aberto ? '▾' : '▸'}</span>
          {nome}
        </button>
      )}
      contagem={plural(linhas.length, 'tarefa', 'tarefas')}
      direita={(
        <span className="grupo-direita">
          {selecao.ativa && idsDoGrupo.length > 0 && (
            <button
              type="button"
              className="grupo-marcar"
              aria-pressed={grupoMarcado}
              onClick={() => selecao.alternarGrupo(idsDoGrupo)}
              aria-label={grupoMarcado ? `Desmarcar as ${idsDoGrupo.length} de ${nome}` : `Marcar as ${idsDoGrupo.length} de ${nome}`}
            >
              {grupoMarcado ? 'Desmarcar' : 'Marcar'} <span className="tabular">{idsDoGrupo.length}</span>
            </button>
          )}
          {inativa && <span className="badge" data-badge="neutro">inativa</span>}
          {agora && <VagasDoAgora vagas={agora} />}
          {nCheckin > 0 && checkin && (
            <button
              type="button"
              className="grupo-checkin"
              onClick={() => checkin.abrir(grupo.id)}
              aria-label={`Check-in de prazo de ${nome}: ${nCheckin} ${nCheckin === 1 ? 'tarefa' : 'tarefas'}`}
            >
              Check-in <span className="tabular">{nCheckin}</span>
            </button>
          )}
          {podeEscolher && (
            <button
              type="button"
              className="grupo-escolher"
              onClick={() => escolherAgora(donoDoGrupo)}
              aria-label={`Escolher as ${agora.limite} tarefas do Agora de ${nome}`}
            >
              Escolher {agora.limite}
            </button>
          )}
          <span className="grupo-alertas">{alertas}</span>
        </span>
      )}
    />
  );
}

/**
 * "Agora ▪▪▫ 2 de 3" — uma marca por vaga. Cheio vira texto em destaque: é o
 * estado em que mover mais uma tarefa para o Agora é recusado.
 */
function VagasDoAgora({ vagas }: { vagas: VagasAgora }) {
  const { ocupadas, limite, cheio, excedido } = vagas;
  return (
    <span
      className="grupo-agora tabular"
      data-cheio={cheio || undefined}
      data-excedido={excedido || undefined}
      aria-label={excedido
        ? `Agora acima do limite: ${ocupadas} de ${limite}`
        : cheio ? `Agora cheio: ${ocupadas} de ${limite}` : `Agora: ${ocupadas} de ${limite} vagas ocupadas`}
    >
      <span aria-hidden="true">
        Agora{' '}
        <span className="grupo-agora-marcas">
          {Array.from({ length: limite }, (_, i) => (i < ocupadas ? '▪' : '▫')).join('')}
        </span>
      </span>
      {/* Acima do limite, o número real — "cheio" escondia 9 de 3. */}
      <span aria-hidden="true">{excedido ? `${ocupadas} de ${limite}` : cheio ? 'cheio' : `${ocupadas} de ${limite}`}</span>
    </span>
  );
}
