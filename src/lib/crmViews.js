export const CRM_BOARD_STAGES = [
  { key: 'fila', label: 'Responder', color: 'var(--warning)' },
  { key: 'agendados', label: 'Agendados', color: 'var(--info)' },
  { key: 'reagendar', label: 'Reagendar', color: 'var(--danger)' },
  { key: 'atendidos', label: 'Atendidos', color: 'var(--success)' },
  { key: 'perdidos', label: 'Perdidos', color: 'var(--text-muted)' },
];

export function groupCrmBoardLeads(leads) {
  const groups = Object.fromEntries(CRM_BOARD_STAGES.map(({ key }) => [key, []]));

  for (const lead of leads) {
    const journey = lead._journey;
    // O horário atual e a necessidade de reagendar prevalecem sobre a etapa persistida.
    let stage = 'fila';
    if (journey?.key === 'agendada') stage = 'agendados';
    else if (journey?.key === 'faltou') stage = 'reagendar';
    else if (journey?.isPayingClient) stage = 'atendidos';
    else if (journey?.pipelineStatus === 'encerrado_perdido' || lead.status === 'encerrado_perdido') {
      stage = 'perdidos';
    }
    groups[stage].push(lead);
  }

  return groups;
}

export function getCrmActionDeadline(lead, today) {
  const deadline = lead.proxima_acao_prazo;
  if (!deadline || lead.proxima_acao_concluida) return '';
  if (deadline < today) return 'atrasadas';
  if (deadline === today) return 'hoje';
  return 'a_vencer';
}
