import { useSelecao } from './selecao';

/**
 * A caixa de marcar que toma o lugar do botão de concluir enquanto a seleção
 * está ativa. O clique não sobe para a linha (que também marca): seriam dois
 * toques no mesmo clique, e a linha voltaria ao estado de antes.
 */
export function MarcarTarefa({ id, titulo }: { id: string; titulo: string }) {
  const { marcadas, alternar } = useSelecao();
  return (
    <input
      type="checkbox"
      className="marcar-tarefa"
      checked={marcadas.has(id)}
      onChange={() => {}}
      onClick={e => { e.stopPropagation(); alternar(id, e.shiftKey); }}
      aria-label={`Marcar tarefa: ${titulo}`}
    />
  );
}
