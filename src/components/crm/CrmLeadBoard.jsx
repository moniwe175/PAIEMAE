/* eslint-disable react/prop-types */
import { CRM_BOARD_STAGES, getCrmActionDeadline, groupCrmBoardLeads } from '../../lib/crmViews';
import './crm-views.css';

const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'UTC' });
const DEADLINE_LABELS = { atrasadas: 'Atrasada', hoje: 'Vence hoje' };

function LeadCard({ lead, today, onOpen }) {
  const hasAction = Boolean(lead.proxima_acao_descricao?.trim() && !lead.proxima_acao_concluida);
  const deadline = hasAction ? getCrmActionDeadline(lead, today) : '';
  const nextAppointment = lead._journey?.nextAppointmentDate;

  return (
    <button type="button" className="crm-board-card" onClick={() => onOpen(lead)}>
      <strong className="crm-board-card-name">{lead.nome}</strong>
      {lead.servico_interesse && <span>{lead.servico_interesse}</span>}
      {lead.responsavel && <span>{lead.responsavel}</span>}
      {nextAppointment && (
        <span>Agendado para {dateFormatter.format(new Date(nextAppointment))}</span>
      )}
      {hasAction && (
        <span className="crm-board-action" data-deadline={deadline}>
          <strong>{lead.proxima_acao_descricao}</strong>
          {deadline && (
            <small>
              {DEADLINE_LABELS[deadline] && `${DEADLINE_LABELS[deadline]} · `}
              <time dateTime={lead.proxima_acao_prazo}>
                {dateFormatter.format(new Date(lead.proxima_acao_prazo))}
              </time>
            </small>
          )}
        </span>
      )}
    </button>
  );
}

export default function CrmLeadBoard({ leads, today, onOpen }) {
  const groups = groupCrmBoardLeads(leads);

  return (
    <div className="crm-board" role="region" aria-label="Quadro de interessados" tabIndex={0}>
      {CRM_BOARD_STAGES.map(({ key, label, color }) => (
        <section key={key} className="crm-board-column" aria-labelledby={`crm-stage-${key}`}>
          <h3 id={`crm-stage-${key}`}>
            <span className="crm-board-stage-dot" style={{ background: color }} aria-hidden="true" />
            {label}
            <span className="crm-board-count">{groups[key].length}</span>
          </h3>
          {groups[key].length > 0 ? (
            <ul>
              {groups[key].map(lead => (
                <li key={lead.id}><LeadCard lead={lead} today={today} onOpen={onOpen} /></li>
              ))}
            </ul>
          ) : <p className="crm-board-empty">Nenhum interessado</p>}
        </section>
      ))}
    </div>
  );
}
