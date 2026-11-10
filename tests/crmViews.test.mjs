import assert from 'node:assert/strict';
import test from 'node:test';
import { getSaoPauloDate } from '../src/lib/crmJourney.js';
import { getCrmActionDeadline, groupCrmBoardLeads } from '../src/lib/crmViews.js';

test('quadro mantém cada interessado em uma única coluna e preserva a prioridade da lista', () => {
  const leads = [
    { id: 'cliente-com-novo-horario', status: 'encerrado_ganho', _journey: { key: 'agendada', isPayingClient: true } },
    { id: 'falta-sem-retorno', status: 'encerrado_perdido', _journey: { key: 'faltou' } },
    { id: 'cliente-com-falta', status: 'encerrado_ganho', _journey: { key: 'faltou', isPayingClient: true } },
    { id: 'cliente-inativo', _journey: { key: 'inativa', isPayingClient: true } },
    { id: 'perda-pela-agenda', _journey: { key: 'inativa', pipelineStatus: 'encerrado_perdido' } },
    { id: 'perda-legada', status: 'encerrado_perdido' },
    { id: 'interessado-novo', _journey: { key: 'interessada' } },
    { id: 'interessado-legado' },
  ];

  const groups = groupCrmBoardLeads(leads);
  assert.deepEqual(Object.fromEntries(
    Object.entries(groups).map(([stage, records]) => [stage, records.map(lead => lead.id)]),
  ), {
    fila: ['interessado-novo', 'interessado-legado'],
    agendados: ['cliente-com-novo-horario'],
    reagendar: ['falta-sem-retorno', 'cliente-com-falta'],
    atendidos: ['cliente-inativo'],
    perdidos: ['perda-pela-agenda', 'perda-legada'],
  });
});

test('filtro de prazo usa o dia da clínica e ignora ações concluídas ou sem prazo', () => {
  const today = getSaoPauloDate(new Date('2026-11-11T01:30:00Z'));
  assert.equal(getCrmActionDeadline({ proxima_acao_prazo: '2026-11-09' }, today), 'atrasadas');
  assert.equal(getCrmActionDeadline({ proxima_acao_prazo: '2026-11-10' }, today), 'hoje');
  assert.equal(getCrmActionDeadline({ proxima_acao_prazo: '2026-11-11' }, today), 'a_vencer');
  assert.equal(getCrmActionDeadline({ proxima_acao_prazo: '2026-11-10', proxima_acao_concluida: true }, today), '');
  assert.equal(getCrmActionDeadline({}, today), '');
});
