import { FALTAS, ROTULO_FALTA, semCampo, type Falta, type LinhaRisco } from '../../lib/linhasDeRisco';
import { FaltamDados } from '../common/FaltamDados';

/** No pé da Fila e da Tabela: os campos em branco, cada um levando à lista de quem falta. */
export function FaltamDadosDosRiscos({ linhas, onVerFalta }: { linhas: LinhaRisco[]; onVerFalta: (falta: Falta) => void }) {
  return (
    <FaltamDados
      linha
      itens={FALTAS.map(f => ({
        rotulo: ROTULO_FALTA[f],
        feitos: linhas.filter(l => !semCampo(l, f)).length,
        total: linhas.length,
        onAbrir: () => onVerFalta(f),
      }))}
    />
  );
}
