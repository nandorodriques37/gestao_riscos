import type { GrupoDono, VagasAgora } from '../../lib/agrupamentoDono';
import type { GrupoFila } from '../../lib/agrupamentoFila';
import { initials } from '../../lib/taskRows';
import { plural } from '../../lib/portfolioLabels';
import { FaixaGrupo, type CorFaixa } from '../common/FaixaGrupo';

/** Grupo da Lista: por pessoa ou por fila. O cabeçalho serve aos dois. */
export type GrupoLista = GrupoDono | GrupoFila;

function ehGrupoFila(g: GrupoLista): g is GrupoFila {
  return 'tipoGrupo' in g && g.tipoGrupo === 'fila';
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
  const agora = !porFila ? grupo.agora : null;
  const semDonoN = porFila ? grupo.semDonoN : 0;
  const temPrazoAberto = linhas.some(r => (
    r.normSt !== 'Concluída' && r.normSt !== 'Cancelada' && r.task.triagem !== 'rotina' && Boolean(r.task.prazo)
  ));
  // Sem dono é elo partido (laranja); o Agora é a faixa da marca; encerradas,
  // entrega feita (verde). O resto é trabalho.
  const cor: CorFaixa = semDono ? 'alerta'
    : porFila && grupo.id === 'agora' ? 'petroleo'
    : porFila && grupo.id === 'encerradas' ? 'objetivo'
    : 'trabalho';

  const alertas = (
    <>
      {atrasadas > 0 && (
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
      icone={porFila ? undefined : <span className="grupo-iniciais">{semDono ? '?' : initials(nome)}</span>}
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
          {inativa && <span className="badge" data-badge="neutro">inativa</span>}
          {agora && <VagasDoAgora vagas={agora} />}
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
