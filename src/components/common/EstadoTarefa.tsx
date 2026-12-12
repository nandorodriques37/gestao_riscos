/**
 * Estado da tarefa por FORMA + palavra: círculo vazio (a fazer), meio
 * preenchido (em andamento), check (concluída), triângulo laranja (atrasada).
 * A cor nunca carrega o estado sozinha — a palavra vai ao lado e a forma muda.
 *
 * SVG de 16px, sem lib. As cores vêm de classes (tema escuro sem tocar aqui).
 */
export type EstadoDaTarefa = 'a_fazer' | 'em_andamento' | 'concluida' | 'atrasada';

const ROTULO: Record<EstadoDaTarefa, string> = {
  a_fazer: 'A fazer',
  em_andamento: 'Em andamento',
  concluida: 'Concluída',
  atrasada: 'Atrasada',
};

export function GlifoEstadoTarefa({ estado }: { estado: EstadoDaTarefa }) {
  return (
    <svg className="estado-tarefa-glifo" data-estado={estado} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {estado === 'a_fazer' && <circle className="et-contorno" cx="8" cy="8" r="6" fill="none" strokeWidth="1.6" />}
      {estado === 'em_andamento' && (
        <>
          <circle className="et-contorno" cx="8" cy="8" r="6" fill="none" strokeWidth="1.6" />
          <path className="et-cheio" d="M8 2A6 6 0 0 0 8 14Z" />
        </>
      )}
      {estado === 'concluida' && (
        <>
          <circle className="et-cheio" cx="8" cy="8" r="6.8" />
          <path d="M5 8.2 7.2 10.4 11.2 6" fill="none" stroke="currentColor" strokeWidth="1.6" className="et-check" />
        </>
      )}
      {estado === 'atrasada' && <path className="et-cheio" d="M8 1.5 15 14.5H1Z" />}
    </svg>
  );
}

interface EstadoTarefaProps {
  estado: EstadoDaTarefa;
  /** Sobrescreve a palavra: "Atrasada 12 dias". */
  rotulo?: string;
}

export function EstadoTarefa({ estado, rotulo }: EstadoTarefaProps) {
  return (
    <span className="estado-tarefa" data-estado={estado}>
      <GlifoEstadoTarefa estado={estado} />
      {rotulo ?? ROTULO[estado]}
    </span>
  );
}
