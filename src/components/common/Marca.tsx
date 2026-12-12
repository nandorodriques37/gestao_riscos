/**
 * O glifo da marca: a rede de decisão, quatro nós ligados por um fio — um em
 * cada cor das camadas da cadeia (objetivo, iniciativa, risco, trabalho). É
 * desenho próprio do produto.
 *
 * Mora em um componente porque aparece em dois lugares que nunca aparecem juntos:
 * no topo do rail (≥761px, expandido ou recolhido) e no header (≤760px, quando
 * o rail sai de cena). As cores vêm de classes, não de atributos de preenchimento,
 * para o tema escuro trocar sem tocar aqui.
 */
export function Marca() {
  return (
    <div className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 30 30" fill="none">
        <path className="brand-mark-fio" d="M5 15H25" />
        <circle className="brand-mark-objetivo" cx="5" cy="15" r="3.5" />
        <circle className="brand-mark-iniciativa" cx="11.7" cy="15" r="3.5" />
        <circle className="brand-mark-risco" cx="18.3" cy="15" r="3.5" />
        <circle className="brand-mark-trabalho" cx="25" cy="15" r="3.5" />
      </svg>
    </div>
  );
}
