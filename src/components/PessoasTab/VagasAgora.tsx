import { LIMITE_AGORA } from '../../lib/filaTarefas';

/**
 * As vagas do Agora de uma pessoa: um quadradinho cheio por tarefa no Agora e
 * um tracejado por vaga livre. "cheio" é escrito quando acabaram — o estado
 * nunca depende de ver o quadradinho.
 */
export function VagasAgora({ agora, nome }: { agora: number; nome: string }) {
  const cheio = agora >= LIMITE_AGORA;
  return (
    <span className="vagas-agora" data-cheio={cheio || undefined} title={`${nome}: ${agora} de ${LIMITE_AGORA} vagas do Agora`}>
      <span className="vagas-agora-quadros" aria-hidden="true">
        {Array.from({ length: LIMITE_AGORA }, (_, i) => <i key={i} data-ocupada={i < agora ? 'true' : undefined} />)}
      </span>
      <span className="vagas-agora-texto tabular">{cheio ? 'cheio' : `${agora}/${LIMITE_AGORA}`}</span>
    </span>
  );
}
