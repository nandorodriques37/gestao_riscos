import { createContext } from 'react';

/**
 * O recorte que um atalho trouxe ("Risco aberto sem tratamento: 12"). O `App`
 * sabe qual é (`recorteNaTela`) e o `CabecalhoAba` avisa, no lugar da faixa
 * "Comece por aqui": acima do título, o aviso empurrava o cabeçalho e a aba
 * mudava de altura conforme a porta de entrada.
 */
export const RecorteContext = createContext<{ texto: string; limpar: () => void } | null>(null);
