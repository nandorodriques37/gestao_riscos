import { describe, expect, it } from 'vitest';
import { camposDaObs, conversaoDaTarefa, previaDaConversao } from './camposDaObs';

describe('camposDaObs', () => {
  it('lê os rótulos do formato fixo, em qualquer posição e caixa', () => {
    expect(camposDaObs('Urgência: Alta; Quem aguarda: V360, Graziela; Origem: Grupo Alta 16/12; resto'))
      .toEqual({ quem_aguarda: 'V360, Graziela', origem: 'Grupo Alta 16/12' });
    expect(camposDaObs('origem: WhatsApp 17/12.\nQUEM AGUARDA: Lis'))
      .toEqual({ quem_aguarda: 'Lis', origem: 'WhatsApp 17/12' });
  });
  it('sem rótulo, nada: prosa não vira campo', () => {
    expect(camposDaObs('Graziela aguarda a planilha')).toEqual({ quem_aguarda: '', origem: '' });
    expect(camposDaObs(null)).toEqual({ quem_aguarda: '', origem: '' });
  });
});

describe('conversaoDaTarefa e prévia', () => {
  const t = (obs: string, extra = {}) => ({ id: 'x', version: 1, obs, ...extra });
  it('só preenche campo vazio', () => {
    expect(conversaoDaTarefa(t('Quem aguarda: A; Origem: B', { quem_aguarda: 'C' }))).toEqual({ origem: 'B' });
    expect(conversaoDaTarefa(t('Quem aguarda: A', { quem_aguarda: 'C' }))).toBeNull();
  });
  it('a prévia lista só quem muda', () => {
    expect(previaDaConversao([t('Origem: B'), t('nada aqui')])).toHaveLength(1);
  });
});
