import './Agenda.css';
import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, Plus, Star, XCircle, CheckCircle,
  Clock, User, Scissors, AlertCircle, Calendar, UserPlus,
  Trash2, Edit3, Phone, DollarSign,
  CalendarCheck, Grid, List, CheckSquare, X,
  Ban, Coffee, UtensilsCrossed, Lock, AlertTriangle, Repeat2, FileText, Tablet,
  UserX, Timer, ReceiptText
} from 'lucide-react';
import { useProfissionais } from '../lib/profissionais';
import { useServicos } from '../lib/servicos';
import {
  fetchClients,
  insertClient,
  fetchAppointments,
  insertAppointment,
  updateAppointment,
  deleteAppointment,
  fetchAnamneses,
  updateAppointmentWaitlist,
  fetchPatientPackages,
  fetchPatientPackageSessions
} from '../services/supabaseService';
import TabletAnamneseModal from '../components/agenda/TabletAnamneseModal';
import WaitlistPanel from '../components/agenda/WaitlistPanel';
import DigitalComandaModal from '../components/agenda/DigitalComandaModal';
import { eligiblePatientPackages, packageProgress, resolvePackageChoice } from '../lib/patientPackages';
import { findUniqueExactClient, searchClients } from '../lib/clientSearch';
import { clinicDateKey } from '../lib/clinicDate';

// ─── Search helpers ──────────────────────────────────────────

/* Busca antiga mantida apenas neste bloco durante a migração.
function normalizeSearchText(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function getPhoneticKey(str) {
  return normalizeSearchText(str)
    .replace(/z/g, 's')
    .replace(/c([ei])/g, 's$1')
    .replace(/ç/g, 's');
}

function scoreClientMatch(clientName, clientPhone, rawQuery) {
  if (!rawQuery) return 0;
  const q = normalizeSearchText(rawQuery);
  if (!q) return 0;

  const qPhonetic = getPhoneticKey(rawQuery);
  const nameNorm = normalizeSearchText(clientName);
  const namePhonetic = getPhoneticKey(clientName);
  const phoneNorm = (clientPhone || '').replace(/\D/g, '');
  const qPhone = rawQuery.replace(/\D/g, '');

  if (nameNorm === q) return 1000;
  if (nameNorm.startsWith(q)) return 900;

  const wordsNorm = nameNorm.split(/\s+/);
  if (wordsNorm.some(w => w.startsWith(q))) return 800;

  if (namePhonetic.startsWith(qPhonetic)) return 700;
  const wordsPhonetic = namePhonetic.split(/\s+/);
  if (wordsPhonetic.some(w => w.startsWith(qPhonetic))) return 600;

  if (nameNorm.includes(q)) return 500;
  if (namePhonetic.includes(qPhonetic)) return 400;

  if (qPhone && phoneNorm.includes(qPhone)) return 300;

  return 0;
}
*/

// ─── Constants ───────────────────────────────────────────────

const SLOT_HEIGHT = 120;
const HOUR_START = 7;
const HOUR_END = 20;
const PX_PER_MIN = SLOT_HEIGHT / 60;

const HORARIOS_SUGERIDOS = [];
for (let h = HOUR_START; h <= HOUR_END; h++) {
  HORARIOS_SUGERIDOS.push(`${String(h).padStart(2, '0')}:00`);
  if (h < HOUR_END) HORARIOS_SUGERIDOS.push(`${String(h).padStart(2, '0')}:30`);
}

const STATUS_CONFIG = {
  aguardando_confirmacao: { label: 'Aguardando Confirmação', bg: '#FDF2E9', color: '#E67E22', dot: '#E67E22', border: '#F5CBA7' },
  confirmado: { label: 'Confirmado', bg: '#EAFAF1', color: '#27AE60', dot: '#27AE60', border: '#ABEBC6' },
  em_atendimento: { label: 'Em Atendimento', bg: '#E5FAF6', color: '#46D6BF', dot: '#46D6BF', border: '#A8E8DA' },
  finalizado: { label: 'Finalizado', bg: '#EBF5FB', color: '#3498DB', dot: '#3498DB', border: '#AED6F1' },
  falta: { label: 'Falta / Não Compareceu', bg: '#FEE2E2', color: '#DC2626', dot: '#DC2626', border: '#FCA5A5' },
  cliente_faltou: { label: 'Cliente Faltou', bg: '#FEE2E2', color: '#DC2626', dot: '#DC2626', border: '#FCA5A5' },
  cancelado: { label: 'Cancelado', bg: '#F3F4F6', color: '#6B7280', dot: '#6B7280', border: '#D1D5DB' },
};

// ─── Bloqueios config ─────────────────────────────────────────
const BLOQUEIO_TIPOS = {
  almoco: { label: 'Almoço', icon: UtensilsCrossed, bg: '#D1D5DB', color: '#374151', border: '#9CA3AF', stripe: true },
  pausa: { label: 'Pausa', icon: Coffee, bg: '#E0E7FF', color: '#3730A3', border: '#A5B4FC', stripe: false },
  agenda_fechada: { label: 'Agenda Fechada', icon: Lock, bg: '#FEE2E2', color: '#991B1B', border: '#FCA5A5', stripe: true },
  ausencia: { label: 'ausencia', icon: null, bg: '#D1D5DB', color: '#6B7280', border: '#9CA3AF', stripe: false },
  outro: { label: 'Outro bloqueio', icon: AlertTriangle, bg: '#FEF3C7', color: '#92400E', border: '#FDE68A', stripe: false },
};

// ─── Storage keys ─────────────────────────────────────────────
const AGENDA_KEY = 'erp_agenda_v3';
const BLOQUEIOS_KEY = 'erp_bloqueios_v1';
const PACIENTES_KEY = 'erp_pacientes';

// ─── Helpers ──────────────────────────────────────────────────
function timeToMinutes(time) {
  const [h, m] = (time || '00:00').split(':').map(Number);
  return h * 60 + m;
}
function minutesToTime(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
function calcEndTime(hora, duracao) {
  return minutesToTime(timeToMinutes(hora) + (Number(duracao) || 60));
}
function fmtDate(d) {
  return clinicDateKey(d);
}
function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}
function genId() {
  return 'id_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
}

function mapToSupabase(item, isBlock = false) {
  const time = item.hora.length === 5 ? `${item.hora}:00` : item.hora;
  if (isBlock) {
    return {
      client_name: 'BLOQUEIO',
      procedure: item.tipo,
      professional: item.profissional,
      appointment_date: item.data,
      appointment_time: time,
      status: 'bloqueado',
      notes: item.observacoes || ''
    };
  } else {
    const payload = {
      client_name: item.paciente,
      client_phone: item.telefone || '',
      client_id: item.client_id || null,
      procedure: item.servico,
      professional: item.profissional,
      appointment_date: item.data,
      appointment_time: time,
      status: item.status,
      exames_pendentes: !!item.exames_pendentes,
      notes: JSON.stringify({
        valor: item.valor,
        duracao: item.duracao,
        service_id: item.service_id || null,
        observacoes: item.observacoes,
        fixo: item.fixo,
        ficha_pendente: !!item.ficha_pendente
      })
    };
    if (Object.prototype.hasOwnProperty.call(item, 'patient_package_id')) {
      payload.patient_package_id = item.patient_package_id || null;
    }
    return payload;
  }
}

function mapFromSupabase(item) {
  const time = item.appointment_time ? item.appointment_time.substring(0, 5) : '00:00';
  if (item.status === 'bloqueado') {
    return {
      id: item.id,
      data: item.appointment_date,
      hora: time,
      horaFim: calcEndTime(time, 60),
      duracao: 60,
      tipo: item.procedure || 'almoco',
      profissional: item.professional,
      observacoes: item.notes || ''
    };
  } else {
    let extra = { valor: 0, duracao: 60, service_id: null, observacoes: '', fixo: false, ficha_pendente: false };
    try {
      if (item.notes && item.notes.startsWith('{')) {
        extra = JSON.parse(item.notes);
      } else {
        extra.observacoes = item.notes || '';
      }
    } catch (e) {}

    const mapped = {
      id: item.id,
      data: item.appointment_date,
      hora: time,
      horaFim: calcEndTime(time, extra.duracao || 60),
      duracao: extra.duracao || 60,
      paciente: item.client_name,
      telefone: item.client_phone || '',
      profissional: item.professional,
      servico: item.procedure,
      service_id: extra.service_id || null,
      status: item.status || 'aguardando_confirmacao',
      client_id: item.client_id || null,
      exames_pendentes: !!item.exames_pendentes,
      ficha_pendente: !!extra.ficha_pendente,
      valor: extra.valor || 0,
      observacoes: extra.observacoes || '',
      fixo: extra.fixo || false
    };
    if (Object.prototype.hasOwnProperty.call(item, 'patient_package_id')) {
      mapped.patient_package_id = item.patient_package_id || null;
    }
    return mapped;
  }
}

// ─── Overlap layout algorithm ─────────────────────────────────
// Retorna para cada item: { col, totalCols }
function computeColumns(items) {
  const result = {};
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  const ends = [];
  const group = [];
  let groupEnd = -1;

  // Toda a sequência de horários sobrepostos compartilha as mesmas faixas.
  function finishGroup() {
    for (const id of group) result[id].totalCols = ends.length;
    group.length = 0;
    ends.length = 0;
  }

  for (const item of sorted) {
    if (item.startMin >= groupEnd) finishGroup();
    const free = ends.findIndex((end) => end <= item.startMin);
    const col = free === -1 ? ends.length : free;
    ends[col] = item.endMin;
    group.push(item.id);
    groupEnd = Math.max(groupEnd, item.endMin);
    result[item.id] = { col };
  }
  finishGroup();
  return result;
}

function loadAgendamentos() { return []; }
function saveAgendamentos(list) {}
function loadBloqueios() { return []; }
function saveBloqueios(list) {}
function loadPacientes() { return []; }
function savePacientes(list) {}

function getWeekDays(date) {
  const d = new Date(date);
  const day = d.getDay();
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((day + 6) % 7));
  return Array.from({ length: 6 }, (_, i) => {
    const dd = new Date(monday);
    dd.setDate(monday.getDate() + i);
    return dd;
  });
}

// ═══════════════════════════════════════════════════════════════
// ─── MiniCalendar ─────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
function MiniCalendar({ selectedDate, onSelect, agendamentos }) {
  const [viewDate, setViewDate] = useState(new Date(selectedDate));

  useEffect(() => {
    setViewDate(new Date(selectedDate));
  }, [selectedDate]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const today = new Date();

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startPad = firstDay.getDay();
  const days = [];
  for (let i = 0; i < startPad; i++) days.push(null);
  for (let i = 1; i <= lastDay.getDate(); i++) days.push(new Date(year, month, i));

  const monthLabel = viewDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const weekLabels = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  const daysWithApts = useMemo(() => {
    const s = new Set(); agendamentos.forEach(a => s.add(a.data)); return s;
  }, [agendamentos]);

  return (
    <div style={{ background: '#fff', borderRadius: 16, padding: 16, border: '1px solid #F0EBE6', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <button onClick={() => setViewDate(new Date(year, month - 1, 1))} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, borderRadius: 6, color: '#6B7280' }}>
          <ChevronLeft style={{ width: 15, height: 15 }} />
        </button>
        <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'capitalize', color: '#1F2937' }}>{monthLabel}</span>
        <button onClick={() => setViewDate(new Date(year, month + 1, 1))} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, borderRadius: 6, color: '#6B7280' }}>
          <ChevronRight style={{ width: 15, height: 15 }} />
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 1, marginBottom: 4 }}>
        {weekLabels.map((l, i) => <div key={i} style={{ textAlign: 'center', fontSize: 9, fontWeight: 700, color: '#9CA3AF', padding: '2px 0' }}>{l}</div>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 1 }}>
        {days.map((d, i) => {
          if (!d) return <div key={i} />;
          const isToday = sameDay(d, today);
          const isSelected = sameDay(d, selectedDate);
          const hasApt = daysWithApts.has(fmtDate(d));
          return (
            <button key={i} onClick={() => onSelect(new Date(d))} style={{
              width: '100%', maxWidth: 28, justifySelf: 'center', padding: 0, aspectRatio: '1', borderRadius: '50%', border: 'none',
              cursor: 'pointer', fontSize: 11, position: 'relative',
              fontWeight: isToday || isSelected ? 700 : 400,
              background: isToday ? '#C73B6D' : 'transparent',
              color: isToday ? '#fff' : isSelected ? '#C73B6D' : '#374151',
              outline: isSelected && !isToday ? '2px solid #C73B6D' : 'none',
              outlineOffset: -2, transition: 'all 0.12s',
            }}>
              {d.getDate()}
              {hasApt && !isToday && (
                <span style={{ position: 'absolute', bottom: 2, left: '50%', transform: 'translateX(-50%)', width: 4, height: 4, borderRadius: '50%', background: '#C73B6D' }} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// ─── QuickClientModal ─────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
function QuickClientModal({ onClose, onSave }) {
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [email, setEmail] = useState('');
  const [instagram, setInstagram] = useState('');
  const [dataNascimento, setDataNascimento] = useState('');
  const [erro, setErro] = useState('');
  const [erroTelefone, setErroTelefone] = useState('');
  const [erroNascimento, setErroNascimento] = useState('');

  const handleSubmit = () => {
    let hasError = false;
    if (!nome.trim()) { setErro('Nome obrigatório'); hasError = true; }
    if (!telefone.trim()) { setErroTelefone('Telefone obrigatório'); hasError = true; }
    if (!dataNascimento) { setErroNascimento('Data de nascimento obrigatória'); hasError = true; }
    if (hasError) return;
    onSave({ nome: nome.trim(), telefone, email, instagram, data_nascimento: dataNascimento });
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 11000, backdropFilter: 'blur(4px)' }} onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 20, padding: 28, width: 420, boxShadow: '0 24px 64px rgba(0,0,0,0.2)' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(135deg,#C73B6D,#9B2C50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <UserPlus style={{ width: 18, height: 18, color: '#fff' }} />
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#1F2937' }}>Cadastro Rápido</div>
            <div style={{ fontSize: 12, color: '#9CA3AF' }}>Novo cliente</div>
          </div>
          <button onClick={onClose} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer' }}>
            <X style={{ width: 20, height: 20, color: '#9CA3AF' }} />
          </button>
        </div>
        {[
          { label: 'Nome completo *', val: nome, set: v => { setNome(v); setErro(''); }, type: 'text', placeholder: 'Ex: Maria da Silva', err: erro },
          { label: 'Telefone *', val: telefone, set: v => { setTelefone(v); setErroTelefone(''); }, type: 'tel', placeholder: '(11) 99999-9999', err: erroTelefone },
          { label: 'E-mail', val: email, set: setEmail, type: 'email', placeholder: 'email@exemplo.com' },
          { label: 'Instagram', val: instagram, set: setInstagram, type: 'text', placeholder: '@usuario' },
          { label: 'Data de Nascimento *', val: dataNascimento, set: v => { setDataNascimento(v); setErroNascimento(''); }, type: 'date', placeholder: '', err: erroNascimento },
        ].map(({ label, val, set, type, placeholder, err }) => (
          <div key={label} style={{ marginBottom: 14 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 }}>{label}</label>
            <input type={type} placeholder={placeholder} value={val} onChange={e => set(e.target.value)} autoFocus={label === 'Nome completo *'}
              style={{ width: '100%', padding: '10px 12px', border: `1.5px solid ${err ? '#EF4444' : '#E5E7EB'}`, borderRadius: 10, fontSize: 14, outline: 'none', boxSizing: 'border-box' }} />
            {err && <div style={{ fontSize: 11, color: '#EF4444', marginTop: 3 }}>{err}</div>}
          </div>
        ))}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
          <button onClick={onClose} style={{ padding: '9px 18px', borderRadius: 10, border: '1.5px solid #E5E7EB', background: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#6B7280' }}>Cancelar</button>
          <button onClick={handleSubmit} style={{ padding: '9px 18px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg,#C73B6D,#A83158)', fontSize: 13, fontWeight: 700, cursor: 'pointer', color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle style={{ width: 15, height: 15 }} /> Cadastrar
          </button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// ─── BloqueioModal ────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
function BloqueioModal({ onClose, date, profissional: prefillProf, hora: prefillHora, profissionais, bloqueio, onSave, onDelete }) {
  const isEdit = !!bloqueio;
  const [form, setForm] = useState(() => isEdit ? { ...bloqueio } : {
    data: fmtDate(date),
    hora: prefillHora || '12:00',
    horaFim: calcEndTime(prefillHora || '12:00', 60),
    duracao: 60,
    tipo: 'almoco',
    profissional: prefillProf || '',
    recorrente: false,
    diasSemana: [],
    observacoes: '',
  });

  const set = (k, v) => setForm(f => {
    const next = { ...f, [k]: v };
    if (k === 'hora' || k === 'duracao') {
      next.horaFim = calcEndTime(k === 'hora' ? v : f.hora, k === 'duracao' ? Number(v) : Number(f.duracao));
    }
    return next;
  });

  const inputSt = { width: '100%', padding: '9px 12px', border: '1.5px solid #E5E7EB', borderRadius: 10, fontSize: 13, outline: 'none', boxSizing: 'border-box', background: '#FAFAFA', fontFamily: 'inherit' };
  const canSave = form.profissional && form.tipo && form.hora;

  const handleSave = () => {
    if (!canSave) return;
    onSave({ ...form, id: bloqueio?.id || genId(), duracao: Number(form.duracao), horaFim: calcEndTime(form.hora, Number(form.duracao)) });
    onClose();
  };

  const tipoConfig = BLOQUEIO_TIPOS[form.tipo] || BLOQUEIO_TIPOS.outro;
  const TipoIcon = tipoConfig.icon;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,30,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, backdropFilter: 'blur(6px)', padding: 16 }} onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 22, width: '100%', maxWidth: 500, boxShadow: '0 32px 80px rgba(0,0,0,0.25)', maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div style={{ padding: '22px 26px 18px', borderBottom: '1px solid #F0EBE6', background: 'linear-gradient(135deg,#F9FAFB,#fff)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(135deg,#6B7280,#374151)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Ban style={{ width: 18, height: 18, color: '#fff' }} />
              </div>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: '#1F2937' }}>{isEdit ? 'Editar Bloqueio' : 'Novo Bloqueio'}</div>
                <div style={{ fontSize: 12, color: '#9CA3AF' }}>Marcar período indisponível</div>
              </div>
            </div>
            <button onClick={onClose} style={{ background: '#F3F4F6', border: 'none', borderRadius: 10, width: 34, height: 34, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <X style={{ width: 16, height: 16, color: '#6B7280' }} />
            </button>
          </div>
        </div>

        <div style={{ padding: '20px 26px 26px' }}>
          {/* Tipo */}
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#6B7280', display: 'block', marginBottom: 8 }}>Tipo de bloqueio</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {Object.entries(BLOQUEIO_TIPOS).map(([k, v]) => {
                const Icon = v.icon;
                const sel = form.tipo === k;
                return (
                  <button key={k} onClick={() => set('tipo', k)} type="button" style={{
                    display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 10,
                    border: `1.5px solid ${sel ? v.border : '#E5E7EB'}`,
                    background: sel ? v.bg : '#fff',
                    cursor: 'pointer', transition: 'all 0.12s',
                  }}>
                    {Icon ? <Icon style={{ width: 14, height: 14, color: sel ? v.color : '#9CA3AF', flexShrink: 0 }} /> : null}
                    <span style={{ fontSize: 12, fontWeight: 600, color: sel ? v.color : '#6B7280' }}>{v.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Profissional */}
          <div style={{ marginBottom: 14 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#6B7280', display: 'block', marginBottom: 5 }}>Profissional *</label>
            <select value={form.profissional} onChange={e => set('profissional', e.target.value)} style={inputSt}>
              <option value="">Selecione...</option>
              {profissionais.map(p => <option key={p.nome} value={p.nome}>{p.nome} — {p.cargo}</option>)}
            </select>
          </div>

          {/* Data + Hora + Duração */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 14 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: '#6B7280', display: 'block', marginBottom: 5 }}>Data</label>
              <input type="date" value={form.data} onChange={e => set('data', e.target.value)} style={inputSt} />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: '#6B7280', display: 'block', marginBottom: 5 }}>Início</label>
              <input list="bl-horarios" value={form.hora} onChange={e => set('hora', e.target.value)} style={inputSt} placeholder="00:00" />
              <datalist id="bl-horarios">{HORARIOS_SUGERIDOS.map(h => <option key={h} value={h} />)}</datalist>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: '#6B7280', display: 'block', marginBottom: 5 }}>Duração (min)</label>
              <select value={form.duracao} onChange={e => set('duracao', e.target.value)} style={inputSt}>
                {[15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480].map(d => <option key={d} value={d}>{d} min</option>)}
              </select>
            </div>
          </div>

          {/* Término */}
          {form.hora && (
            <div style={{ marginBottom: 14, padding: '7px 12px', borderRadius: 10, background: '#F3F4F6', fontSize: 12, color: '#374151', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock style={{ width: 13, height: 13, color: '#6B7280' }} />
              Bloqueado das <strong>{form.hora}</strong> às <strong>{form.horaFim}</strong>
            </div>
          )}

          {/* Observações */}
          <div style={{ marginBottom: 22 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: '#6B7280', display: 'block', marginBottom: 5 }}>Observações / Motivo</label>
            <textarea value={form.observacoes} onChange={e => set('observacoes', e.target.value)} placeholder={tipoConfig.label}
              style={{ ...inputSt, minHeight: 64, resize: 'vertical' }} />
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', gap: 8, paddingTop: 16, borderTop: '1px solid #F0EBE6' }}>
            {isEdit && (
              <button onClick={() => { onDelete(bloqueio.id); onClose(); }} style={{ padding: '9px 14px', borderRadius: 10, border: '1.5px solid #FCA5A5', background: '#FFF5F5', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#EF4444', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Trash2 style={{ width: 14, height: 14 }} /> Excluir
              </button>
            )}
            <button onClick={onClose} style={{ padding: '9px 18px', borderRadius: 10, border: '1.5px solid #E5E7EB', background: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#6B7280' }}>Cancelar</button>
            <button onClick={handleSave} disabled={!canSave} style={{
              flex: 1, padding: '9px 18px', borderRadius: 10, border: 'none',
              background: canSave ? 'linear-gradient(135deg,#374151,#1F2937)' : '#E5E7EB',
              fontSize: 13, fontWeight: 700, cursor: canSave ? 'pointer' : 'not-allowed',
              color: canSave ? '#fff' : '#9CA3AF',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            }}>
              <Ban style={{ width: 14, height: 14 }} /> {isEdit ? 'Salvar Bloqueio' : 'Criar Bloqueio'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// ─── AppointmentDetailModal ───────────────────────────────────
// ═══════════════════════════════════════════════════════════════
function AppointmentDetailModal({ apt, profissionais, onClose, onEdit, onDelete, onDeleteAll, onStatusChange, onOpenComanda, canEdit }) {
  const navigate = useNavigate();
  const [showConfirmDeleteAll, setShowConfirmDeleteAll] = useState(false);
  const prof = profissionais.find(p => p.nome === apt.profissional);
  const st = STATUS_CONFIG[apt.status] || STATUS_CONFIG.aguardando_confirmacao;
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, backdropFilter: 'blur(4px)', padding: 16 }} onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 20, width: '100%', maxWidth: 460, boxShadow: '0 24px 64px rgba(0,0,0,0.2)', overflow: 'hidden', position: 'relative' }} onClick={e => e.stopPropagation()}>
        
        {showConfirmDeleteAll && (
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0, 0, 0, 0.35)', zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, backdropFilter: 'blur(4px)' }}>
            <div style={{ background: '#fff', border: '1px solid #FCA5A5', borderRadius: 16, padding: 24, boxShadow: '0 10px 30px rgba(0,0,0,0.1)', textAlign: 'center', maxWidth: 320 }}>
              <AlertTriangle style={{ width: 44, height: 44, color: '#EF4444', margin: '0 auto 12px' }} />
              <h3 style={{ fontSize: 18, fontWeight: 700, color: '#1F2937', marginBottom: 8 }}>Excluir Todos</h3>
              <p style={{ fontSize: 14, color: '#4B5563', marginBottom: 24, lineHeight: 1.4 }}>
                Deseja realmente excluir TODOS os agendamentos fixos desta pessoa?
              </p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                <button onClick={() => setShowConfirmDeleteAll(false)} style={{ flex: 1, padding: '10px 16px', borderRadius: 10, border: '1.5px solid #E5E7EB', background: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer', color: '#6B7280' }}>
                  Voltar
                </button>
                <button onClick={() => onDeleteAll(apt)} style={{ flex: 1, padding: '10px 16px', borderRadius: 10, border: 'none', background: '#EF4444', fontSize: 14, fontWeight: 700, cursor: 'pointer', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  Excluir Todos
                </button>
              </div>
            </div>
          </div>
        )}

        <div style={{ background: prof ? `linear-gradient(135deg,${prof.cor},${prof.cor}88)` : 'linear-gradient(135deg,#C73B6D,#9B2C50)', padding: '22px 22px 18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.7)', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 5 }}>Agendamento</div>
              <div style={{ fontSize: 20, fontWeight: 700, color: '#fff', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {apt.paciente}
                {apt.fixo && (
                  <div title="Cliente Fixo" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#3B82F6', borderRadius: 20, padding: '2px 10px', fontSize: 10, fontWeight: 700, color: '#fff' }}>
                    <Repeat2 style={{ width: 10, height: 10 }} />FIXO
                  </div>
                )}
                <button
                  onClick={() => navigate('/pacientes', { state: { selectedClientId: apt.client_id, selectedPaciente: apt.paciente, selectedTelefone: apt.telefone } })}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    background: 'rgba(255,255,255,0.25)',
                    border: '1px solid rgba(255,255,255,0.4)',
                    borderRadius: 20,
                    padding: '3px 10px',
                    fontSize: 11,
                    fontWeight: 600,
                    color: '#fff',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                  title="Ver Perfil do Paciente"
                >
                  <User style={{ width: 11, height: 11 }} /> Ver Perfil
                </button>
              </div>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.85)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Scissors style={{ width: 13, height: 13 }} />{apt.servico}
              </div>
            </div>
            <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: 10, width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <X style={{ width: 16, height: 16, color: '#fff' }} />
            </button>
          </div>
          <div style={{ marginTop: 12, display: 'inline-flex', alignItems: 'center', gap: 5, background: 'rgba(255,255,255,0.2)', borderRadius: 20, padding: '3px 10px' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#fff', display: 'block' }} />
            <span style={{ fontSize: 11, fontWeight: 700, color: '#fff' }}>{st.label}</span>
          </div>
        </div>
        <div style={{ padding: 22 }}>
          {[
            { icon: Calendar, label: 'Data', value: new Date(apt.data + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) },
            { icon: Clock, label: 'Horário', value: `${apt.hora} – ${apt.horaFim} (${apt.duracao} min)` },
            { icon: User, label: 'Profissional', value: apt.profissional },
            { icon: DollarSign, label: 'Valor', value: apt.valor ? `R$ ${Number(apt.valor).toFixed(2)}` : '—' },
            apt.telefone && { icon: Phone, label: 'Telefone', value: apt.telefone },
            apt.observacoes && { icon: Edit3, label: 'Obs.', value: apt.observacoes },
          ].filter(Boolean).map(({ icon: Icon, label, value }) => (
            <div key={label} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
              <div style={{ width: 30, height: 30, borderRadius: 8, background: '#FDF8F5', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon style={{ width: 13, height: 13, color: '#C73B6D' }} />
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#9CA3AF', fontWeight: 600, marginBottom: 1 }}>{label}</div>
                <div style={{ fontSize: 13, color: '#1F2937', fontWeight: 500 }}>{value}</div>
              </div>
            </div>
          ))}
          <div style={{ marginTop: 4, marginBottom: 14 }}>
            <div style={{ fontSize: 11, color: '#9CA3AF', fontWeight: 700, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Alterar Status</div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                <button key={k} onClick={() => onStatusChange(apt, k)} style={{
                  padding: '4px 9px', borderRadius: 20, fontSize: 11, fontWeight: 600,
                  border: `1.5px solid ${apt.status === k ? v.color : v.border}`,
                  background: apt.status === k ? v.bg : '#fff',
                  color: apt.status === k ? v.color : '#6B7280',
                  cursor: 'pointer', transition: 'all 0.12s',
                }}>{v.label}</button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, paddingTop: 14, borderTop: '1px solid #F0EBE6', flexWrap: 'wrap' }}>
            <button onClick={() => onOpenComanda(apt)} disabled={!canEdit} style={{ padding: '8px 14px', borderRadius: 10, border: '1.5px solid #D9B0BE', background: '#FFF5F8', fontSize: 13, fontWeight: 700, cursor: canEdit ? 'pointer' : 'not-allowed', color: '#9B2C50', display: 'flex', alignItems: 'center', gap: 5, opacity: canEdit ? 1 : .55 }}>
              <ReceiptText style={{ width: 14, height: 14 }} />Comanda
            </button>
            <button onClick={() => onDelete(apt.id)} style={{ padding: '8px 14px', borderRadius: 10, border: '1.5px solid #FCA5A5', background: '#FFF5F5', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#EF4444', display: 'flex', alignItems: 'center', gap: 5 }}>
              <Trash2 style={{ width: 13, height: 13 }} />Excluir
            </button>
            {apt.fixo && (
              <button onClick={() => setShowConfirmDeleteAll(true)} style={{ padding: '8px 14px', borderRadius: 10, border: '1.5px solid #EF4444', background: '#FEF2F2', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#DC2626', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Trash2 style={{ width: 13, height: 13 }} />Excluir Todos
              </button>
            )}
            <button
              onClick={() => navigate('/pacientes', { state: { selectedClientId: apt.client_id, selectedPaciente: apt.paciente, selectedTelefone: apt.telefone } })}
              style={{ padding: '8px 14px', borderRadius: 10, border: '1.5px solid #C73B6D', background: '#FFF5F8', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#C73B6D', display: 'flex', alignItems: 'center', gap: 5 }}
            >
              <User style={{ width: 13, height: 13 }} />Ver Perfil
            </button>
            <button onClick={() => onEdit(apt)} style={{ flex: 1, padding: '8px 14px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg,#C73B6D,#A83158)', fontSize: 13, fontWeight: 700, cursor: 'pointer', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, minWidth: 90 }}>
              <Edit3 style={{ width: 13, height: 13 }} />Editar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Atendimento Blocked Alert Modal ──────────────────────────
function AtendimentoBlockedModal({ info, onClose, onPreencherFicha }) {
  if (!info) return null;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,30,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 12000, backdropFilter: 'blur(6px)', padding: 16 }} onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 22, width: '100%', maxWidth: 460, padding: 28, boxShadow: '0 24px 64px rgba(0,0,0,0.3)', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
        <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#FEE2E2', border: '1px solid #FCA5A5', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <AlertTriangle style={{ width: 28, height: 28, color: '#DC2626' }} />
        </div>
        <div style={{ fontSize: 18, fontWeight: 700, color: '#1F2937', marginBottom: 8 }}>
          Atendimento Bloqueado
        </div>
        <div style={{ fontSize: 13, color: '#4B5563', lineHeight: 1.6, marginBottom: 20 }}>
          O atendimento para o procedimento <strong style={{ color: '#1F2937' }}>"{info.servico}"</strong> não pode ser iniciado porque o(a) cliente <strong style={{ color: '#1F2937' }}>"{info.paciente}"</strong> não possui a <span style={{ color: '#DC2626', fontWeight: 700 }}>"{info.fichaExigida}"</span> preenchida em seu perfil.
        </div>
        <div style={{ background: '#FFF1F2', borderRadius: 12, padding: 12, border: '1px solid #FECDD3', fontSize: 12, color: '#9F1239', marginBottom: 24, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10 }}>
          <FileText style={{ width: 20, height: 20, flexShrink: 0, color: '#E11D48' }} />
          <span>Trava de segurança: é obrigatório preencher a ficha de anamnese antes de iniciar o atendimento deste serviço.</span>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '10px 16px', borderRadius: 10, border: '1.5px solid #E5E7EB', background: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#6B7280' }}>
            Voltar
          </button>
          <button
            onClick={() => onPreencherFicha(info)}
            style={{ flex: 1, padding: '10px 16px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg,#C73B6D,#A83158)', fontSize: 13, fontWeight: 700, cursor: 'pointer', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: '0 4px 14px rgba(199,59,109,0.35)' }}>
            <FileText style={{ width: 14, height: 14 }} /> Preencher Ficha
          </button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// ─── AgendamentoModal ─────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
function AgendamentoModal({ onClose, date, profissional: prefillProf, hora: prefillHora, profissionais, servicosCatalogo = [], apt, prefill, onSave, appointments, blocks }) {
  const isEdit = !!apt;
  const [pacientes, setPacientes] = useState([]);
  const [patientPackages, setPatientPackages] = useState([]);
  const [packageSessions, setPackageSessions] = useState([]);
  const [packageLoadError, setPackageLoadError] = useState('');
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showNewClient, setShowNewClient] = useState(false);
  const [clienteBusca, setClienteBusca] = useState(isEdit ? apt.paciente : prefill?.patientName || '');
  const [showClienteList, setShowClienteList] = useState(false);
  const [activeClientIndex, setActiveClientIndex] = useState(0);
  const clienteRef = useRef(null);

  useEffect(() => {
    async function load() {
      const { data } = await fetchClients();
      if (data) {
        setPacientes(data.map(item => ({
          id: item.id,
          nome: item.name,
          telefone: item.phone,
          email: item.email
        })));
      }
    }
    load();
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (clienteRef.current && !clienteRef.current.contains(e.target)) setShowClienteList(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const clientesFiltrados = useMemo(() => {
    return searchClients(pacientes, clienteBusca, 12);
  }, [pacientes, clienteBusca]);

  const [form, setForm] = useState(() => isEdit ? { ...apt } : {
    data: prefill?.date || fmtDate(date), hora: prefill?.time || prefillHora || '09:00',
    horaFim: calcEndTime(prefill?.time || prefillHora || '09:00', 60), duracao: 60,
    paciente: prefill?.patientName || '', telefone: prefill?.phone || '',
    client_id: prefill?.clientId || null,
    profissional: prefill?.professional || prefillProf || '', servico: prefill?.service || '',
    service_id: servicosCatalogo.find((service) => service.nome === (prefill?.service || ''))?.id || null,
    waitlist_id: prefill?.waitlistId || null,
    status: 'aguardando_confirmacao', valor: '', observacoes: '', exames_pendentes: false,
    ficha_pendente: false,
  });

  useEffect(() => {
    if (!form.client_id) {
      setPatientPackages([]);
      setPackageSessions([]);
      setPackageLoadError('');
      setPackagesLoading(false);
      return;
    }
    let cancelled = false;
    setPackagesLoading(true);
    Promise.all([
      fetchPatientPackages(form.client_id),
      fetchPatientPackageSessions(form.client_id),
    ]).then(([packagesRes, sessionsRes]) => {
      if (cancelled) return;
      setPatientPackages(packagesRes.data || []);
      setPackageSessions(sessionsRes.data || []);
      const error = packagesRes.error || sessionsRes.error;
      setPackageLoadError(error ? (error.message || String(error)) : '');
      setPackagesLoading(false);
    });
    return () => { cancelled = true; };
  }, [form.client_id]);
  const [repetir, setRepetir] = useState(false);
  const [recFreq, setRecFreq] = useState('semanal');
  const [recAte, setRecAte] = useState('');

  const REC_FREQ = [
    { k: 'semanal', l: 'Toda semana' },
    { k: 'quinzenal', l: 'Semana sim, semana não' },
    { k: '3semanas', l: 'A cada 3 semanas' },
    { k: '4semanas', l: 'A cada 4 semanas' },
    { k: '6semanas', l: 'A cada 6 semanas' },
    { k: '8semanas', l: 'A cada 8 semanas' },
    { k: '12semanas', l: 'A cada 12 semanas' },
  ];

  const previewRecDates = useMemo(() => {
    if (!repetir || !recAte || !form.data) return [];
    const dates = [];
    const base = new Date(form.data + 'T12:00:00');
    const until = new Date(recAte + 'T23:59:59');
    const step = { semanal: 7, quinzenal: 14, '3semanas': 21, '4semanas': 28, '6semanas': 42, '8semanas': 56, '12semanas': 84 }[recFreq] || 7;
    let cur = new Date(base);
    cur.setDate(cur.getDate() + step);
    while (cur <= until && dates.length < 52) {
      dates.push(clinicDateKey(cur));
      cur = new Date(cur);
      cur.setDate(cur.getDate() + step);
    }
    return dates;
  }, [repetir, recAte, recFreq, form.data]);

  const serviceOptions = useMemo(() => {
    const activeCatalog = (servicosCatalogo || []).filter((service) => service.ativo !== false);
    if (activeCatalog.length > 0) return activeCatalog;
    return [...new Set(profissionais.flatMap((professional) => professional.servicos || []))]
      .sort((a, b) => a.localeCompare(b, 'pt-BR'))
      .map((nome) => ({ id: null, nome, duracao: 60, preco: 0 }));
  }, [servicosCatalogo, profissionais]);

  useEffect(() => {
    if (!form.service_id) return;
    const currentService = serviceOptions.find((service) => service.id && String(service.id) === String(form.service_id));
    if (currentService && currentService.nome !== form.servico) {
      setForm((current) => ({ ...current, servico: currentService.nome }));
    }
  }, [serviceOptions, form.service_id, form.servico]);

  const set = useCallback((k, v) => setForm(f => {
    const next = { ...f, [k]: v };
    if (k === 'profissional') {
      const selectedProfessional = profissionais.find((professional) => professional.nome === v);
      if (f.servico && !selectedProfessional?.servicos?.includes(f.servico)) {
        next.servico = '';
        next.service_id = null;
        next.patient_package_id = null;
      }
    }
    if (k === 'hora' || k === 'duracao') next.horaFim = calcEndTime(k === 'hora' ? v : f.hora, k === 'duracao' ? Number(v) : Number(f.duracao));
    if (k === 'paciente') {
      const p = pacientes.find(x => x.nome === v);
      next.client_id = p?.id || null;
      next.patient_package_id = null;
      if (p) next.telefone = p.telefone || '';
    }
    if (k === 'servico') {
      const service = serviceOptions.find((item) => item.nome === v);
      const selectedProfessional = profissionais.find((professional) => professional.nome === f.profissional);
      next.service_id = service?.id || null;
      next.patient_package_id = null;
      next.valor = service ? Number(service.preco) || 0 : '';
      if (service?.duracao) {
        next.duracao = Number(service.duracao);
        next.horaFim = calcEndTime(f.hora, Number(service.duracao));
      }
      if (selectedProfessional && !selectedProfessional.servicos?.includes(v)) next.profissional = '';
    }
    return next;
  }), [pacientes, profissionais, serviceOptions]);

  const selectClient = useCallback((patient) => {
    if (!patient) return;
    setClienteBusca(patient.nome || '');
    setShowClienteList(false);
    setActiveClientIndex(0);
    setForm((current) => ({
      ...current,
      paciente: patient.nome || '',
      telefone: patient.telefone || '',
      client_id: patient.id || null,
      patient_package_id: null,
    }));
  }, []);

  const handleClientSearchChange = useCallback((value) => {
    const exact = findUniqueExactClient(pacientes, value);
    setActiveClientIndex(0);
    setShowClienteList(!exact);
    if (exact) {
      setClienteBusca(exact.nome || value);
      setForm((current) => ({
        ...current,
        paciente: exact.nome || value,
        telefone: exact.telefone || '',
        client_id: exact.id || null,
        patient_package_id: null,
      }));
      return;
    }

    setClienteBusca(value);
    setForm((current) => ({
      ...current,
      paciente: value,
      telefone: '',
      client_id: null,
      patient_package_id: null,
    }));
  }, [pacientes]);

  const handleClientSearchKeyDown = useCallback((event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setShowClienteList(true);
      setActiveClientIndex((current) => Math.min(current + 1, Math.max(clientesFiltrados.length - 1, 0)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveClientIndex((current) => Math.max(current - 1, 0));
    } else if (event.key === 'Enter' && showClienteList && clientesFiltrados[activeClientIndex]) {
      event.preventDefault();
      selectClient(clientesFiltrados[activeClientIndex]);
    } else if (event.key === 'Escape') {
      setShowClienteList(false);
    }
  }, [activeClientIndex, clientesFiltrados, selectClient, showClienteList]);

  const selectedService = serviceOptions.find((service) => (
    (form.service_id && service.id && String(service.id) === String(form.service_id))
    || service.nome === form.servico
  ));
  const compatibleProfessionals = useMemo(() => form.servico
    ? profissionais.filter((professional) => professional.servicos?.includes(form.servico))
    : [], [profissionais, form.servico]);
  const eligiblePackages = useMemo(
    () => form.client_id && form.servico
      ? eligiblePatientPackages(patientPackages, packageSessions, form.client_id, selectedService || form.servico)
      : [],
    [patientPackages, packageSessions, form.client_id, form.servico, selectedService]
  );
  const packageChoice = useMemo(
    () => resolvePackageChoice(eligiblePackages, form.patient_package_id),
    [eligiblePackages, form.patient_package_id],
  );

  useEffect(() => {
    setForm((current) => {
      if (!current.client_id || !current.servico || packagesLoading) return current;
      if (packageChoice.mode === 'automatic' && String(current.patient_package_id || '') !== String(packageChoice.packageId)) {
        return { ...current, patient_package_id: packageChoice.packageId, valor: 0 };
      }
      if ((packageChoice.mode === 'none' || packageChoice.mode === 'choose') && current.patient_package_id) {
        return { ...current, patient_package_id: null, valor: Number(selectedService?.preco) || 0 };
      }
      if (packageChoice.mode === 'selected' && Number(current.valor) !== 0) {
        return { ...current, valor: 0 };
      }
      return current;
    });
  }, [packageChoice.mode, packageChoice.packageId, packagesLoading, selectedService?.preco]);

  const overlapping = useMemo(() => {
    if (!form.profissional || !form.data || !form.hora) return [];
    const start = timeToMinutes(form.hora);
    const end = start + Number(form.duracao);
    return [...appointments, ...blocks].filter((entry) =>
      entry.id !== apt?.id && entry.data === form.data && entry.profissional === form.profissional
      && !['cancelado', 'falta', 'cliente_faltou'].includes(entry.status)
      && timeToMinutes(entry.hora) < end && timeToMinutes(entry.horaFim) > start
    );
  }, [appointments, blocks, apt, form.profissional, form.data, form.hora, form.duracao]);

  const canSave = form.paciente && form.profissional && form.servico && form.hora && form.data
    && !packagesLoading && packageChoice.mode !== 'choose';

  const handleSave = async () => {
    if (!canSave || saving) return;

    const isFixo = repetir && previewRecDates.length > 0;
    // Vincula o agendamento ao cadastro do cliente (client_id) — exigido pelo motor de marketing
    const nomeNorm = (form.paciente || '').trim().toLowerCase();
    const clientMatch = pacientes.find(p => (p.nome || '').trim().toLowerCase() === nomeNorm);
    const base = {
      ...form,
      horaFim: calcEndTime(form.hora, Number(form.duracao) || 60),
      duracao: Number(form.duracao) || 60,
      valor: Number(form.valor) || 0,
      fixo: isFixo || false,
      client_id: form.client_id || clientMatch?.id || null,
      ficha_pendente: false,
    };
    setSaving(true);
    try {
      let result;
      if (isFixo && !isEdit) {
        const all = [{ ...base, id: genId() }];
        previewRecDates.forEach(d => all.push({ ...base, id: genId(), data: d }));
        result = await onSave(all);
      } else {
        result = await onSave({ ...base, id: apt?.id || genId() });
      }
      if (result?.success !== false) onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputSt = { width: '100%', padding: '9px 12px', border: '1.5px solid #E5E7EB', borderRadius: 10, fontSize: 13, outline: 'none', boxSizing: 'border-box', background: '#FAFAFA', fontFamily: 'inherit' };
  const labelSt = { fontSize: 12, fontWeight: 600, color: '#6B7280', display: 'block', marginBottom: 5 };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,30,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, backdropFilter: 'blur(6px)', padding: 16 }} onClick={onClose}>
      {showNewClient && (
        <QuickClientModal onClose={() => setShowNewClient(false)} onSave={async (c) => {
          const clientData = {
            name: c.nome,
            phone: c.telefone,
            email: c.email || '',
            instagram: c.instagram || '',
            birthdate: c.data_nascimento || null,
            status: 'ativo'
          };
          const { data } = await insertClient(clientData);
          if (data) {
            const mapped = { id: data.id, nome: data.name, telefone: data.phone, email: data.email, instagram: data.instagram };
            setPacientes(prev => [...prev, mapped]);
            set('paciente', mapped.nome);
            set('telefone', mapped.telefone || '');
            set('client_id', mapped.id);
            setClienteBusca(mapped.nome);
          }
          setShowNewClient(false);
        }} />
      )}
      <div style={{ background: '#fff', borderRadius: 22, width: '100%', maxWidth: 560, boxShadow: '0 32px 80px rgba(0,0,0,0.25)', maxHeight: '92vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
        <div style={{ padding: '22px 26px 18px', borderBottom: '1px solid #F0EBE6', background: 'linear-gradient(135deg,#FDF8F5,#fff)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(135deg,#C73B6D,#9B2C50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CalendarCheck style={{ width: 18, height: 18, color: '#fff' }} />
              </div>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: '#1F2937' }}>{isEdit ? 'Editar Agendamento' : 'Novo Agendamento'}</div>
                <div style={{ fontSize: 12, color: '#9CA3AF' }}>{isEdit ? 'Altere os dados e salve' : 'Preencha os dados abaixo'}</div>
              </div>
            </div>
            <button onClick={onClose} style={{ background: '#F3F4F6', border: 'none', borderRadius: 10, width: 34, height: 34, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <X style={{ width: 16, height: 16, color: '#6B7280' }} />
            </button>
          </div>
        </div>

        <div style={{ padding: '18px 26px 26px' }}>
          {/* Cliente */}
          <div style={{ marginBottom: 14 }}>
            <label style={labelSt}><span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><User style={{ width: 12, height: 12, color: '#C73B6D' }} />Cliente *</span></label>
            <div style={{ display: 'flex', gap: 6 }}>
              <div ref={clienteRef} style={{ position: 'relative', flex: 1 }}>
                <input
                  type="text"
                  value={clienteBusca}
                  onChange={(event) => handleClientSearchChange(event.target.value)}
                  onKeyDown={handleClientSearchKeyDown}
                  onFocus={() => { setActiveClientIndex(0); setShowClienteList(true); }}
                  placeholder="Digite o nome do cliente..."
                  style={inputSt}
                  autoComplete="off"
                />
                {showClienteList && (
                  <div style={{
                    position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100,
                    background: '#fff', border: '1.5px solid #E5E7EB', borderRadius: 10,
                    marginTop: 4, maxHeight: 200, overflowY: 'auto',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                  }}>
                    {clientesFiltrados.length > 0 ? (
                      clientesFiltrados.map((p, index) => {
                        const isSelected = form.paciente === p.nome;
                        const isActive = index === activeClientIndex;
                        return (
                          <div key={p.id || `${p.nome}-${p.telefone || index}`} onClick={() => selectClient(p)}
                            style={{
                              padding: '9px 12px', cursor: 'pointer', fontSize: 13,
                              background: isSelected || isActive ? '#FDF4F7' : '#fff',
                              borderBottom: '1px solid #F3F4F6',
                              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                              transition: 'background 0.15s'
                            }}
                            onMouseEnter={(event) => { setActiveClientIndex(index); event.currentTarget.style.background = '#FDF4F7'; }}
                            onMouseLeave={event => { if (!isSelected && index !== activeClientIndex) event.currentTarget.style.background = '#fff'; }}>
                            <span style={{ fontWeight: 600, color: '#1F2937' }}>{p.nome}</span>
                            {p.telefone && <span style={{ fontSize: 11, color: '#9CA3AF' }}>{p.telefone}</span>}
                          </div>
                        );
                      })
                    ) : (
                      <div style={{ padding: '12px 14px', fontSize: 12, color: '#9CA3AF', textAlign: 'center' }}>
                        Nenhum cliente encontrado
                      </div>
                    )}
                  </div>
                )}
              </div>
              <button onClick={() => setShowNewClient(true)} title="Cadastrar novo cliente" style={{ width: 40, height: 40, borderRadius: 10, border: 'none', flexShrink: 0, background: 'linear-gradient(135deg,#C73B6D,#A83158)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(199,59,109,0.3)' }}>
                <Plus style={{ width: 18, height: 18, color: '#fff' }} />
              </button>
            </div>
          </div>

          {/* Data + Hora + Duração */}
          <div className="agenda-date-fields" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 14 }}>
            <div>
              <label style={labelSt}><span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Calendar style={{ width: 12, height: 12, color: '#C73B6D' }} />Data *</span></label>
              <input type="date" value={form.data} onChange={e => set('data', e.target.value)} style={inputSt} />
            </div>
            <div>
              <label style={labelSt}><span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Clock style={{ width: 12, height: 12, color: '#C73B6D' }} />Horário *</span></label>
              <input list="apt-horarios" value={form.hora} onChange={e => set('hora', e.target.value)} placeholder="09:00" style={inputSt} />
              <datalist id="apt-horarios">{HORARIOS_SUGERIDOS.map(h => <option key={h} value={h} />)}</datalist>
            </div>
            <div>
              <label style={labelSt}>Duração (min)</label>
              <select value={form.duracao} onChange={e => set('duracao', e.target.value)} style={inputSt}>
                {[...new Set([10, 15, 20, 30, 40, 45, 60, 75, 90, 120, 150, 180, Number(form.duracao)])].filter(d => d > 0).sort((a, b) => a - b).map(d => <option key={d} value={d}>{d} min</option>)}
              </select>
            </div>
          </div>

          {form.hora && form.duracao && (
            <div style={{ marginBottom: 14, padding: '7px 12px', borderRadius: 10, background: '#F0FDF4', border: '1px solid #BBF7D0', display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: '#065F46' }}>
              <CheckCircle style={{ width: 13, height: 13 }} />Término previsto: <strong>{form.horaFim}</strong>
            </div>
          )}

          {overlapping.length > 0 && (
            <div className="agenda-overlap" role="status">
              <strong>{form.profissional} já tem horário reservado nesse intervalo</strong>
              {overlapping.map((entry) => (
                <div key={entry.id}>
                  {entry.hora}–{entry.horaFim} · {entry.servico || entry.tipo || 'Ausência'}
                </div>
              ))}
            </div>
          )}

          {/* Serviço */}
          <div style={{ marginBottom: 14 }}>
            <label style={labelSt}><span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Star style={{ width: 12, height: 12, color: '#C73B6D' }} />Serviço *</span></label>
            {serviceOptions.length === 0 ? (
              <div style={{ padding: '10px 12px', borderRadius: 10, border: '1.5px dashed #FCA5A5', color: '#EF4444', fontSize: 13, background: '#FFF5F5' }}>Nenhum serviço cadastrado</div>
            ) : (
              <select value={form.servico} onChange={e => set('servico', e.target.value)} style={inputSt}>
                <option value="">Selecione o serviço...</option>
                {serviceOptions.map((service) => <option key={service.id || service.nome} value={service.nome}>{service.nome}</option>)}
              </select>
            )}
            <div style={{ marginTop: 5, fontSize: 10.5, color: '#9CA3AF' }}>Escolha o procedimento uma única vez. O pacote será identificado automaticamente.</div>
          </div>

          {/* Profissional compatível com o serviço */}
          <div style={{ marginBottom: 14 }}>
            <label style={labelSt}><span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Scissors style={{ width: 12, height: 12, color: '#C73B6D' }} />Profissional *</span></label>
            {!form.servico ? (
              <div style={{ padding: '10px 12px', borderRadius: 10, border: '1.5px dashed #E5E7EB', color: '#9CA3AF', fontSize: 13, display: 'flex', alignItems: 'center', gap: 7 }}>
                <AlertCircle style={{ width: 14, height: 14 }} />{form.profissional ? form.profissional + ' · Escolha o serviço' : 'Selecione o serviço primeiro'}
              </div>
            ) : compatibleProfessionals.length === 0 ? (
              <div style={{ padding: '10px 12px', borderRadius: 10, border: '1.5px dashed #FCA5A5', color: '#EF4444', fontSize: 13, background: '#FFF5F5' }}>Nenhum profissional está vinculado a este serviço.</div>
            ) : (
              <select value={form.profissional} onChange={e => set('profissional', e.target.value)} style={inputSt}>
                <option value="">Selecione...</option>
                {compatibleProfessionals.map((professional) => <option key={professional.id || professional.nome} value={professional.nome}>{professional.nome} — {professional.cargo}</option>)}
              </select>
            )}
          </div>

          {form.client_id && form.servico && (
            <div style={{ marginBottom: 14 }}>
              <label style={labelSt}><span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><CheckSquare style={{ width: 12, height: 12, color: '#C73B6D' }} />Forma do atendimento</span></label>
              {packagesLoading ? (
                <div style={{ padding: '9px 11px', borderRadius: 8, background: '#F9FAFB', color: '#6B7280', fontSize: 11 }}>Verificando os pacotes da paciente...</div>
              ) : packageLoadError ? (
                <div style={{ padding: '9px 11px', borderRadius: 8, background: '#FFF7ED', border: '1px solid #FED7AA', color: '#9A3412', fontSize: 11 }}>Pacotes indisponíveis no momento. O agendamento será salvo como avulso; verifique se patient_packages_migration.sql foi executado.</div>
              ) : eligiblePackages.length > 1 ? (
                <div style={{ padding: 10, borderRadius: 9, background: '#FFFBEB', border: '1px solid #FDE68A' }}>
                  <div style={{ marginBottom: 7, color: '#92400E', fontSize: 10.5, fontWeight: 700 }}>Esta paciente possui mais de um pacote compatível. Escolha qual saldo utilizar:</div>
                  <select
                    value={form.patient_package_id || ''}
                    onChange={(event) => {
                      const packageId = event.target.value || null;
                      setForm((current) => ({ ...current, patient_package_id: packageId, valor: packageId ? 0 : Number(selectedService?.preco) || 0 }));
                    }}
                    style={inputSt}
                  >
                    <option value="">Selecione o pacote...</option>
                    {eligiblePackages.map((item) => {
                      const progress = packageProgress(item, packageSessions);
                      return <option key={item.id} value={item.id}>{item.package_name} · {progress.remaining} de {progress.total} restantes</option>;
                    })}
                  </select>
                </div>
              ) : form.patient_package_id ? (() => {
                const selectedPackage = eligiblePackages.find((item) => String(item.id) === String(form.patient_package_id));
                const progress = packageProgress(selectedPackage, packageSessions);
                return <div style={{ padding: '9px 11px', borderRadius: 8, background: '#ECFDF5', border: '1px solid #A7F3D0', color: '#047857', fontSize: 10.5 }}>
                  <strong>Pacote identificado automaticamente:</strong> {selectedPackage?.package_name} · próxima sessão {progress.used + 1} de {progress.total}. A sessão só será descontada quando o repasse aparecer na planilha.
                </div>;
              })() : (
                <div style={{ padding: '9px 11px', borderRadius: 8, background: '#F9FAFB', border: '1px solid #E5E7EB', color: '#6B7280', fontSize: 10.5 }}>
                  Atendimento avulso — nenhum pacote ativo compatível foi encontrado.
                </div>
              )}
            </div>
          )}

          {/* Valor + Telefone */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
            <div>
              <label style={labelSt}><span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><DollarSign style={{ width: 12, height: 12, color: '#C73B6D' }} />Valor (R$)</span></label>
              <input type="number" step="0.01" placeholder="0,00" value={form.valor} onChange={e => set('valor', e.target.value)} disabled={!!form.patient_package_id} style={{ ...inputSt, opacity: form.patient_package_id ? 0.65 : 1 }} />
            </div>
            <div>
              <label style={labelSt}><span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Phone style={{ width: 12, height: 12, color: '#C73B6D' }} />Telefone</span></label>
              <input type="tel" placeholder="(11) 99999-9999" value={form.telefone} onChange={e => set('telefone', e.target.value)} style={inputSt} />
            </div>
          </div>

          {/* Status */}
          <div style={{ marginBottom: 14 }}>
            <label style={labelSt}>Status</label>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                <button key={k} type="button" onClick={() => set('status', k)} style={{
                  padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
                  border: `1.5px solid ${form.status === k ? v.color : v.border}`,
                  background: form.status === k ? v.bg : '#fff',
                  color: form.status === k ? v.color : '#9CA3AF',
                  cursor: 'pointer', transition: 'all 0.12s',
                }}>{v.label}</button>
              ))}
            </div>
          </div>

          {/* Repetir */}
          <div style={{ marginBottom: 14, padding: 14, borderRadius: 12, border: '1.5px solid #E5E7EB', background: '#F9FAFB' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <label style={{ ...labelSt, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 0, whiteSpace: 'nowrap' }}>
                <Repeat2 style={{ width: 14, height: 14, color: '#C73B6D' }} />Repetir:
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', fontSize: 13, fontWeight: 500, color: !repetir ? '#1F2937' : '#9CA3AF' }}>
                  <input type="radio" name="repetir" checked={!repetir} onChange={() => setRepetir(false)} style={{ width: 16, height: 16, accentColor: '#C73B6D', cursor: 'pointer' }} />
                  Não
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', fontSize: 13, fontWeight: 500, color: repetir ? '#1F2937' : '#9CA3AF' }}>
                  <input type="radio" name="repetir" checked={repetir} onChange={() => setRepetir(true)} style={{ width: 16, height: 16, accentColor: '#C73B6D', cursor: 'pointer' }} />
                  Sim
                </label>
              </div>
            </div>
            {repetir && (
              <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ ...labelSt, fontSize: 11 }}>Frequência</label>
                  <select value={recFreq} onChange={e => setRecFreq(e.target.value)} style={inputSt}>
                    {REC_FREQ.map(o => <option key={o.k} value={o.k}>{o.l}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ ...labelSt, fontSize: 11 }}>Repetir até</label>
                  <input type="date" value={recAte} min={form.data} onChange={e => setRecAte(e.target.value)} style={inputSt} />
                </div>
                {previewRecDates.length > 0 && (
                  <div style={{ gridColumn: 'span 2' }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: '#6B7280', marginBottom: 6 }}>{previewRecDates.length} agendamento(s) adicionais:</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxHeight: 60, overflowY: 'auto' }}>
                      {previewRecDates.map(d => {
                        const [y, m, dd] = d.split('-');
                        return <span key={d} style={{ fontSize: 10, background: '#FDF2F8', color: '#C73B6D', padding: '2px 8px', borderRadius: 99, fontWeight: 600 }}>{dd}/{m}</span>;
                      })}
                    </div>
                  </div>
                )}
                {repetir && !recAte && (
                  <div style={{ gridColumn: 'span 2', fontSize: 11, color: '#E67E22' }}>Selecione a data final da recorrência</div>
                )}
              </div>
            )}
          </div>

          {/* Exames pendentes — Ferramenta 10 do motor de marketing */}
          <div style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" id="exames_pendentes" checked={!!form.exames_pendentes} onChange={e => set('exames_pendentes', e.target.checked)} style={{ width: 15, height: 15, accentColor: '#C73B6D', cursor: 'pointer' }} />
            <label htmlFor="exames_pendentes" style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', cursor: 'pointer' }}>Cliente tem exames pendentes para trazer (enviar lembrete)</label>
          </div>

          {/* Observações */}
          <div style={{ marginBottom: 22 }}>
            <label style={labelSt}>Observações (opcional):</label>
            <textarea value={form.observacoes} maxLength={400} onChange={e => set('observacoes', e.target.value)} placeholder="Notas sobre o atendimento..." style={{ ...inputSt, minHeight: 64, resize: 'vertical' }} />
            <div style={{ textAlign: 'right', fontSize: 10, color: '#9CA3AF', marginTop: 2 }}>{(form.observacoes || '').length} de 400 caracteres</div>
          </div>

          <div style={{ display: 'flex', gap: 8, paddingTop: 14, borderTop: '1px solid #F0EBE6' }}>
            <button onClick={onClose} style={{ padding: '9px 18px', borderRadius: 10, border: '1.5px solid #E5E7EB', background: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', color: '#6B7280' }}>Cancelar</button>
            <button onClick={handleSave} disabled={!canSave || saving} style={{
              flex: 1, padding: '9px 18px', borderRadius: 10, border: 'none',
              background: canSave && !saving ? 'linear-gradient(135deg,#C73B6D,#A83158)' : '#E5E7EB',
              fontSize: 13, fontWeight: 700, cursor: canSave && !saving ? 'pointer' : 'not-allowed',
              color: canSave && !saving ? '#fff' : '#9CA3AF',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            }}>
              <CheckCircle style={{ width: 14, height: 14 }} />{saving ? 'Salvando...' : isEdit ? 'Salvar Alterações' : 'Confirmar Agendamento'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// ─── DayStats ─────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
function DayStats({ apts, weekly }) {
  const total = apts.length;

  const conf = apts.filter(a => a.status === 'confirmado').length;
  const pend = apts.filter(a => a.status === 'aguardando_confirmacao').length;
  const atend = apts.filter(a => a.status === 'em_atendimento').length;
  const finalizado = apts.filter(a => a.status === 'finalizado').length;
  const faltou = apts.filter(a => a.status === 'falta' || a.status === 'cliente_faltou').length;
  const cancelado = apts.filter(a => a.status === 'cancelado').length;

  const getPct = (val) => total > 0 ? Math.round((val / total) * 100) : 0;

  const confPct = getPct(conf);
  const pendPct = getPct(pend);
  const atendPct = getPct(atend);
  const finalizadoPct = getPct(finalizado);
  const faltouPct = getPct(faltou);
  const canceladoPct = getPct(cancelado);

  const items = [
    { label: 'Confirmados', value: conf, pct: confPct, icon: CheckSquare, color: '#27AE60', bg: '#EAFAF1' },
    { label: 'Aguardando', value: pend, pct: pendPct, icon: Clock, color: '#E67E22', bg: '#FDF2E9' },
    { label: 'Em Atendimento', value: atend, pct: atendPct, icon: Scissors, color: '#46D6BF', bg: '#E5FAF6' },
    { label: 'Finalizado', value: finalizado, pct: finalizadoPct, icon: CheckCircle, color: '#3498DB', bg: '#EBF5FB' },
    { label: 'Falta / Não Compareceu', value: faltou, pct: faltouPct, icon: UserX, color: '#DC2626', bg: '#FEE2E2' },
    { label: 'Cancelado', value: cancelado, pct: canceladoPct, icon: XCircle, color: '#6B7280', bg: '#F3F4F6' },
  ];

  return (
    <div style={{ background: '#fff', borderRadius: 16, padding: 14, border: '1px solid #F0EBE6', boxShadow: '0 1px 4px rgba(0,0,0,0.04)', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1, color: '#9CA3AF', marginBottom: 2, textTransform: 'uppercase' }}>{weekly ? 'Resumo da semana' : 'Resumo do dia'}</div>
      
      {/* Total Card Hero */}
      <div style={{ background: 'linear-gradient(135deg, #FDF4F7, #FFF5F8)', borderRadius: 12, padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 800, color: '#C73B6D', lineHeight: 1 }}>{total}</div>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#852A4B', marginTop: 2 }}>Agendamentos</div>
        </div>
        <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 6px rgba(199,59,109,0.1)' }}>
          <CalendarCheck style={{ width: 14, height: 14, color: '#C73B6D' }} />
        </div>
      </div>

      {/* Progress bar */}
      {total > 0 && (
        <div style={{ display: 'flex', height: 6, borderRadius: 3, overflow: 'hidden', background: '#F3F4F6' }}>
          <div style={{ width: `${confPct}%`, background: '#27AE60', transition: 'width 0.3s ease' }} title={`Confirmados: ${confPct}%`} />
          <div style={{ width: `${pendPct}%`, background: '#E67E22', transition: 'width 0.3s ease' }} title={`Aguardando: ${pendPct}%`} />
          <div style={{ width: `${atendPct}%`, background: '#46D6BF', transition: 'width 0.3s ease' }} title={`Em Atendimento: ${atendPct}%`} />
          <div style={{ width: `${finalizadoPct}%`, background: '#3498DB', transition: 'width 0.3s ease' }} title={`Finalizado: ${finalizadoPct}%`} />
          <div style={{ width: `${faltouPct}%`, background: '#DC2626', transition: 'width 0.3s ease' }} title={`Faltas: ${faltouPct}%`} />
          <div style={{ width: `${canceladoPct}%`, background: '#9CA3AF', transition: 'width 0.3s ease' }} title={`Cancelados: ${canceladoPct}%`} />
        </div>
      )}

      {/* Rows */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div style={{ width: 22, height: 22, borderRadius: 6, background: item.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon style={{ width: 11, height: 11, color: item.color }} />
                </div>
                <span style={{ fontSize: 11, fontWeight: 600, color: '#4B5563' }}>{item.label}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#1F2937' }}>{item.value}</span>
                {total > 0 && (
                  <span style={{ fontSize: 9, color: '#6B7280', background: '#F3F4F6', padding: '1px 4px', borderRadius: 4 }}>
                    {item.pct}%
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// ─── BlockCard ────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
function BlockCard({ blq, onClick, col, totalCols }) {
  const cfg = BLOQUEIO_TIPOS[blq.tipo] || BLOQUEIO_TIPOS.outro;
  const Icon = cfg.icon;
  const w = totalCols > 1 ? `${100 / totalCols}%` : '100%';
  const left = totalCols > 1 ? `${(col / totalCols) * 100}%` : '0px';

  return (
    <div onClick={e => { e.stopPropagation(); onClick(blq); }}
      style={{
        position: 'absolute', left: `calc(${left} + 1px)`, width: `calc(${w} - 2px)`, height: '100%',
        backgroundImage: cfg.stripe
          ? `repeating-linear-gradient(-45deg, ${cfg.bg} 0px, ${cfg.bg} 5px, ${cfg.bg}cc 5px, ${cfg.bg}cc 10px)`
          : 'none',
        backgroundColor: cfg.bg,
        border: `1.5px solid ${cfg.border}`,
        borderRadius: 6, padding: '3px 7px',
        cursor: 'pointer', overflow: 'hidden', transition: 'opacity 0.12s',
        display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 1,
        boxSizing: 'border-box',
        pointerEvents: 'auto',
      }}
      onMouseEnter={e => e.currentTarget.style.opacity = '0.8'}
      onMouseLeave={e => e.currentTarget.style.opacity = '1'}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {Icon ? <Icon style={{ width: 10, height: 10, color: cfg.color, flexShrink: 0 }} /> : null}
        <span style={{ fontSize: 10, fontWeight: 700, color: cfg.color, textTransform: 'uppercase', letterSpacing: 0.5 }}>
          {blq.observacoes || cfg.label}
        </span>
      </div>
      <div style={{ fontSize: 9, color: cfg.color, opacity: 0.8 }}>{blq.hora} – {blq.horaFim}</div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// ─── AppointmentCard ──────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
function AppointmentCard({ apt, weekly, onClick, col, totalCols }) {
  const st = STATUS_CONFIG[apt.status] || STATUS_CONFIG.aguardando_confirmacao;
  const w = totalCols > 1 ? `${100 / totalCols}%` : '100%';
  const left = totalCols > 1 ? `${(col / totalCols) * 100}%` : '0px';

  return (
    <div className="agenda-appointment"
      data-compact={weekly && totalCols > 1}
      title={[apt.hora + '–' + apt.horaFim, apt.paciente, apt.servico, apt.profissional, st.label].join(' · ')}
      onClick={e => { e.stopPropagation(); onClick(apt); }}
      style={{
        position: 'absolute',
        left: `calc(${left} + 2px)`,
        width: `calc(${w} - 4px)`,
        height: '100%',
        background: st.bg,
        border: `1.5px solid ${st.border}`,
        borderLeft: `3px solid ${st.color}`,
        borderRadius: 6, padding: weekly ? '1px 2px' : apt.duracao <= 15 ? '1px 4px' : '3px 6px',
        cursor: 'pointer', overflow: 'hidden',
        transition: 'transform 0.1s, box-shadow 0.1s',
        zIndex: 10,
        pointerEvents: 'auto',
      }}
      onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.01)'; e.currentTarget.style.boxShadow = `0 3px 10px ${st.color}30`; }}
      onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = 'none'; }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: st.color, lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>
          <span className="agenda-start-time">{apt.hora}</span> {apt.paciente}{apt.duracao <= 15 && ' · ' + apt.servico}
        </div>
        {apt.fixo && !(weekly && totalCols > 1) && (
          <div title="Cliente Fixo" style={{ width: 14, height: 14, borderRadius: '50%', background: '#3B82F6', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Repeat2 style={{ width: 8, height: 8, color: '#fff' }} />
          </div>
        )}
      </div>
      {apt.duracao > 15 && <div style={{ fontSize: 11, color: '#475569', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{apt.servico}</div>}
      <div style={{ display: apt.duracao < 25 ? 'none' : 'flex', alignItems: 'center', gap: 3, marginTop: 1 }}>
        <span style={{ width: 5, height: 5, borderRadius: '50%', background: st.dot, flexShrink: 0 }} />
        <span style={{ fontSize: 10, color: '#475569', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Até {apt.horaFim}{weekly ? ' · ' + apt.profissional : ''}</span>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// ─── Main Agenda ──────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════
export default function Agenda() {
  const { profissionais } = useProfissionais();
  const { servicos: todosServicos } = useServicos();
  const { canEdit } = useAuth();
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [agendamentos, setAgendamentos] = useState([]);
  const [bloqueios, setBloqueios] = useState([]);
  const [viewMode, setViewMode] = useState('day');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [professionalFilter, setProfessionalFilter] = useState('');

  // Modals
  const [formModal, setFormModal] = useState({ open: false, apt: null, prefillProf: '', prefillHora: '', prefill: null });
  const [detailModal, setDetailModal] = useState({ open: false, apt: null });
  const [comandaModal, setComandaModal] = useState({ open: false, apt: null });
  const [bloqueioModal, setBloqueioModal] = useState({ open: false, bloqueio: null, prefillProf: '', prefillHora: '' });
  const [atendimentoBlockedInfo, setAtendimentoBlockedInfo] = useState(null);
  const [tabletModal, setTabletModal] = useState({ open: false, paciente: null, tipoFicha: '', apt: null });
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [waitlistVacancy, setWaitlistVacancy] = useState(null);
  const [waitlistRefreshKey, setWaitlistRefreshKey] = useState(0);

  // Load from Supabase on mount
  useEffect(() => {
    async function loadData() {
      const { data: aptData } = await fetchAppointments();
      if (aptData) {
        const mappedApts = [];
        const mappedBloqueios = [];
        aptData.forEach(item => {
          const mapped = mapFromSupabase(item);
          if (item.status === 'bloqueado') {
            mappedBloqueios.push(mapped);
          } else {
            mappedApts.push(mapped);
          }
        });
        setAgendamentos(mappedApts);
        setBloqueios(mappedBloqueios);
      }
    }
    loadData();
  }, []);

  const weekDays = useMemo(() => getWeekDays(selectedDate), [selectedDate]);

  const navigateDate = dir => {
    const d = new Date(selectedDate);
    if (viewMode === 'week') d.setDate(d.getDate() + dir * 7);
    else d.setDate(d.getDate() + dir);
    setSelectedDate(d);
  };

  const openNew = (prof = '', hora = '', prefill = null) => setFormModal({ open: true, apt: null, prefillProf: prof, prefillHora: hora, prefill });
  const openEdit = apt => { setDetailModal({ open: false, apt: null }); setFormModal({ open: true, apt, prefillProf: '', prefillHora: '', prefill: null }); };
  const openDetail = apt => setDetailModal({ open: true, apt });
  const openComanda = apt => {
    setDetailModal({ open: false, apt: null });
    setComandaModal({ open: true, apt });
  };
  const openBloqueio = (prof = '', hora = '', blq = null) => setBloqueioModal({ open: true, bloqueio: blq, prefillProf: prof, prefillHora: hora });

  const handleSave = async (payload) => {
    const list = Array.isArray(payload) ? payload : [payload];
    const updatedApts = [];
    let falhas = 0;
    let firstError = null;
    for (const item of list) {
      const sbItem = mapToSupabase(item, false);
      let res;
      if (item.id && !item.id.startsWith('apt_') && !item.id.startsWith('id_')) {
        res = await updateAppointment(item.id, sbItem);
      } else {
        res = await insertAppointment(sbItem);
      }
      if (res.data) {
        updatedApts.push(mapFromSupabase(res.data));
        if (item.waitlist_id) {
          await updateAppointmentWaitlist(item.waitlist_id, {
            status: 'agendada',
            scheduled_appointment_id: res.data.id,
          });
          setWaitlistRefreshKey((current) => current + 1);
          setWaitlistVacancy(null);
        }
      } else {
        falhas++;
        firstError ||= res.error;
      }
    }
    if (falhas > 0) {
      const technicalMessage = [firstError?.message, firstError?.details, firstError?.hint]
        .filter(Boolean)
        .filter((value, index, values) => values.indexOf(value) === index)
        .join(' · ');
      const errorCode = firstError?.code ? ` (código ${firstError.code})` : '';
      alert(
        `Não foi possível salvar ${falhas > 1 ? falhas + ' agendamentos' : 'o agendamento'} no banco de dados.`
        + (technicalMessage ? `\n\nMotivo: ${technicalMessage}${errorCode}` : '')
        + '\n\nOs dados preenchidos não foram adicionados à agenda.',
      );
    }
    setAgendamentos(prev => {
      const ids = new Set(updatedApts.map(a => a.id));
      return [...prev.filter(a => !ids.has(a.id)), ...updatedApts];
    });
    return { success: falhas === 0, error: firstError };
  };

  const handleDelete = async (id) => {
    await deleteAppointment(id);
    setAgendamentos(prev => prev.filter(a => a.id !== id));
    setDetailModal({ open: false, apt: null });
  };

  const handleDeleteAllFixo = async (apt) => {
    const toDelete = agendamentos.filter(a => 
      a.fixo && 
      a.paciente === apt.paciente && 
      a.profissional === apt.profissional && 
      a.servico === apt.servico && 
      a.hora === apt.hora
    );
    for (const d of toDelete) {
      await deleteAppointment(d.id);
    }
    const ids = new Set(toDelete.map(a => a.id));
    setAgendamentos(prev => prev.filter(a => !ids.has(a.id)));
    setDetailModal({ open: false, apt: null });
  };

  const handleStatusChange = async (aptOrId, newStatus) => {
    const apt = typeof aptOrId === 'object' ? aptOrId : agendamentos.find(a => a.id === aptOrId);
    const id = typeof aptOrId === 'object' ? aptOrId.id : aptOrId;
    if (!apt || !id) return;

    // Se a transição for para "Em Atendimento", validação obrigatória da ficha
    if (newStatus === 'em_atendimento') {
      const targetService = (todosServicos || []).find(s => s.nome === apt.servico);
      const requiredFichas = targetService?.fichasObrigatorias || (targetService?.fichaObrigatoria ? [targetService.fichaObrigatoria] : []);

      if (requiredFichas.length > 0) {
        try {
          const { data: anamnesesData } = await fetchAnamneses();
          const { data: clientsData } = await fetchClients();

          const pacienteNameNorm = (apt.paciente || '').trim().toLowerCase();
          const clientObj = (clientsData || []).find(c =>
            (c.name && c.name.trim().toLowerCase() === pacienteNameNorm) ||
            (c.nome && c.nome.trim().toLowerCase() === pacienteNameNorm)
          );

          const clientIdStr = clientObj ? String(clientObj.id) : (apt.client_id ? String(apt.client_id) : null);

          const clientAnamneses = (anamnesesData || []).filter(a => {
            const matchId = clientIdStr && String(a.client_id) === clientIdStr;
            const matchName = a.form_data?.paciente && a.form_data.paciente.trim().toLowerCase() === pacienteNameNorm;
            const matchClientName = a.client_name && a.client_name.trim().toLowerCase() === pacienteNameNorm;
            return matchId || matchName || matchClientName;
          });

          const filledTypes = clientAnamneses.map(a => a.form_data?.tipoFicha || a.tipo_ficha || a.tipoFicha).filter(Boolean);

          const missingFichas = requiredFichas.filter(rf => {
            if (rf === 'Qualquer Ficha') return clientAnamneses.length === 0;
            return !filledTypes.includes(rf);
          });

          if (missingFichas.length > 0) {
            // Exibe o pop-up de bloqueio e impede a alteração de status
            setAtendimentoBlockedInfo({
              apt,
              paciente: apt.paciente,
              servico: apt.servico,
              fichaExigida: missingFichas.join(', '),
              missingFichas,
              clientObj: clientObj || { id: apt.client_id, nome: apt.paciente, telefone: apt.telefone },
            });
            return; // Bloqueio total sem alteração de status
          }
        } catch (err) {
          console.warn('[Anamnese Status Check Warning]', err);
        }
      }
    }

    // Para outros status ou se a ficha já estiver preenchida, atualiza diretamente
    const { data } = await updateAppointment(id, { status: newStatus });
    if (data) {
      const mapped = mapFromSupabase(data);
      setAgendamentos(prev => prev.map(a => a.id === id ? mapped : a));
      setDetailModal(prev => prev.apt?.id === id ? { ...prev, apt: mapped } : prev);
      if (newStatus === 'cancelado' && apt.data >= fmtDate(new Date())) {
        setSelectedDate(new Date(`${apt.data}T12:00:00`));
        setViewMode('day');
        setWaitlistVacancy({
          date: apt.data,
          time: apt.hora,
          professional: apt.profissional,
          service: apt.servico,
        });
        setWaitlistOpen(true);
        setDetailModal({ open: false, apt: null });
      }
    }
  };

  const handleComandaFinalized = (appointmentId) => {
    setAgendamentos(prev => prev.map(item => item.id === appointmentId ? { ...item, status: 'finalizado' } : item));
    setDetailModal(prev => prev.apt?.id === appointmentId ? { ...prev, apt: { ...prev.apt, status: 'finalizado' } } : prev);
  };

  const handleScheduleWaitlist = (entry, slot = null) => {
    const client = entry.clients || {};
    const defaultTime = {
      manha: '09:00',
      tarde: '14:00',
      noite: '18:00',
      qualquer: '09:00',
    }[entry.preferred_period || 'qualquer'];
    const date = slot?.date || fmtDate(selectedDate);
    const time = slot?.time || String(entry.preferred_time || '').slice(0, 5) || defaultTime;
    const professional = slot?.professional || entry.preferred_professional || '';

    setSelectedDate(new Date(`${date}T12:00:00`));
    setViewMode('day');
    setDetailModal({ open: false, apt: null });
    openNew(professional, time, {
      patientName: client.name || '',
      phone: client.phone || '',
      clientId: client.id || entry.client_id,
      service: entry.service,
      professional,
      date,
      time,
      waitlistId: entry.id,
    });
  };

  const handleOpenTabletMode = (info) => {
    setAtendimentoBlockedInfo(null);
    setTabletModal({
      open: true,
      paciente: info.clientObj || { id: info.apt?.client_id, nome: info.paciente, telefone: info.apt?.telefone },
      tipoFicha: info.missingFichas?.[0] || 'Ficha Facial',
      apt: info.apt,
    });
  };

  const handleTabletSuccess = async ({ anamnese, clientId, pacienteNome, tipoFicha, apt: aptTarget }) => {
    const aptId = aptTarget?.id;
    if (!aptId) {
      setTabletModal({ open: false, paciente: null, tipoFicha: '', apt: null });
      return;
    }

    // Atualiza automaticamente o agendamento para "Em Atendimento" no Supabase
    const { data } = await updateAppointment(aptId, {
      status: 'em_atendimento',
      client_id: clientId || aptTarget.client_id || null,
    });

    if (data) {
      const mapped = mapFromSupabase(data);
      mapped.ficha_pendente = false;
      setAgendamentos(prev => prev.map(a => a.id === aptId ? mapped : a));
      setDetailModal(prev => prev.apt?.id === aptId ? { ...prev, apt: mapped } : prev);
    } else {
      setAgendamentos(prev => prev.map(a => a.id === aptId ? { ...a, status: 'em_atendimento', ficha_pendente: false } : a));
      setDetailModal(prev => prev.apt?.id === aptId ? { ...prev, apt: { ...prev.apt, status: 'em_atendimento', ficha_pendente: false } } : prev);
    }

    setTabletModal({ open: false, paciente: null, tipoFicha: '', apt: null });
    setAtendimentoBlockedInfo(null);
  };

  const handleSaveBloqueio = async (payload) => {
    const sbItem = mapToSupabase(payload, true);
    let res;
    if (payload.id && !payload.id.startsWith('blq_') && !payload.id.startsWith('id_')) {
      res = await updateAppointment(payload.id, sbItem);
    } else {
      res = await insertAppointment(sbItem);
    }
    if (res.data) {
      const mapped = mapFromSupabase(res.data);
      setBloqueios(prev => [...prev.filter(b => b.id !== mapped.id), mapped]);
    }
  };

  const handleDeleteBloqueio = async (id) => {
    await deleteAppointment(id);
    setBloqueios(prev => prev.filter(b => b.id !== id));
  };

  const dateLabel = useMemo(() => {
    if (viewMode === 'week') {
      const f = weekDays[0], l = weekDays[weekDays.length - 1];
      return `${f.getDate()}/${f.getMonth() + 1} – ${l.getDate()}/${l.getMonth() + 1}/${l.getFullYear()}`;
    }
    return selectedDate.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }, [selectedDate, viewMode, weekDays]);

  const selectedKey = fmtDate(selectedDate);
  const visibleAppointments = useMemo(() => professionalFilter
    ? agendamentos.filter((apt) => apt.profissional === professionalFilter)
    : agendamentos, [agendamentos, professionalFilter]);
  const visibleBlocks = useMemo(() => professionalFilter
    ? bloqueios.filter((block) => block.profissional === professionalFilter)
    : bloqueios, [bloqueios, professionalFilter]);
  const aptsDodia = useMemo(() => visibleAppointments.filter(a => a.data === selectedKey), [visibleAppointments, selectedKey]);
  const blqDodia = useMemo(() => visibleBlocks.filter(b => b.data === selectedKey), [visibleBlocks, selectedKey]);

  // Colunas do modo dia: equipe atual + profissionais fora da equipe que têm itens no dia
  // (garante que agendamentos antigos nunca fiquem invisíveis)
  const dayColumns = useMemo(() => {
    if (viewMode !== 'day') return weekDays;
    if (professionalFilter) return profissionais.filter((p) => p.nome === professionalFilter);
    const known = new Set(profissionais.map(p => p.nome));
    const extras = [...new Set([
      ...aptsDodia.map(a => a.profissional),
      ...blqDodia.map(b => b.profissional),
    ])].filter(n => n && !known.has(n));
    return [
      ...profissionais,
      ...extras.map(n => ({ id: 'ext_' + n, nome: n, cargo: 'Fora da equipe', cor: '#9CA3AF' })),
    ];
  }, [viewMode, profissionais, professionalFilter, weekDays, aptsDodia, blqDodia]);

  const columns = useMemo(() => dayColumns.map((item) => {
    const daily = viewMode === 'day';
    const key = daily ? item.nome : fmtDate(item);
    const appointments = daily
      ? aptsDodia.filter((apt) => apt.profissional === key)
      : visibleAppointments.filter((apt) => apt.data === key);
    const blocks = daily
      ? blqDodia.filter((block) => block.profissional === key)
      : visibleBlocks.filter((block) => block.data === key);
    const items = [...appointments, ...blocks].sort((a, b) => timeToMinutes(a.hora) - timeToMinutes(b.hora));
    const layout = computeColLayout(items);
    return { item, key, appointments, blocks, items, layout };
  }), [dayColumns, viewMode, aptsDodia, blqDodia, visibleAppointments, visibleBlocks]);

  const gridItems = columns.flatMap((column) => column.items);
  const firstHour = Math.min(HOUR_START, ...gridItems.map((entry) => Math.floor(timeToMinutes(entry.hora) / 60)));
  const lastHour = Math.max(HOUR_END, ...gridItems.map((entry) => Math.ceil(timeToMinutes(entry.horaFim) / 60)));
  const gridHeight = (lastHour - firstHour) * SLOT_HEIGHT;
  // A quantidade de encaixes altera apenas as faixas dentro da coluna.
  const gridTemplateColumns = columns.length ? `64px repeat(${columns.length}, minmax(0, 1fr))` : '64px';
  const gridWidth = viewMode === 'day' ? 64 + columns.length * 180 : 0;
  const slotGutter = viewMode === 'day' ? 24 : 16;
  const today = new Date();

  function showDay(date) {
    setSelectedDate(date);
    setViewMode('day');
  }

  function itemPos(item) {
    const start = timeToMinutes(item.hora);
    const end = timeToMinutes(item.horaFim);
    return { top: (start - firstHour * 60) * PX_PER_MIN, height: Math.max(18, (end - start) * PX_PER_MIN) };
  }

  // Para cada coluna, calcula layout side-by-side
  function computeColLayout(colItems) {
    if (!colItems.length) return {};
    const forCompute = colItems.map(it => ({
      id: it.id,
      startMin: timeToMinutes(it.hora),
      endMin: timeToMinutes(it.horaFim || calcEndTime(it.hora, it.duracao || 60)),
    }));
    return computeColumns(forCompute);
  }

  return (
    <div className="agenda-page">

      {/* Modals */}
      {formModal.open && (
        <AgendamentoModal onClose={() => setFormModal({ open: false, apt: null, prefillProf: '', prefillHora: '', prefill: null })}
          date={selectedDate} profissional={formModal.prefillProf} hora={formModal.prefillHora}
          profissionais={profissionais} servicosCatalogo={todosServicos} apt={formModal.apt} prefill={formModal.prefill}
          appointments={agendamentos} blocks={bloqueios}
          onSave={handleSave} onOpenTablet={handleOpenTabletMode} />
      )}
      {detailModal.open && detailModal.apt && (
        <AppointmentDetailModal apt={detailModal.apt} profissionais={profissionais}
          onClose={() => setDetailModal({ open: false, apt: null })}
          onEdit={openEdit} onDelete={handleDelete} onDeleteAll={handleDeleteAllFixo} onStatusChange={handleStatusChange}
          onOpenComanda={openComanda} canEdit={canEdit('agenda')} />
      )}
      {comandaModal.open && comandaModal.apt && (
        <DigitalComandaModal
          appointment={comandaModal.apt}
          services={todosServicos}
          professionals={profissionais}
          canEdit={canEdit('agenda')}
          onFinalized={handleComandaFinalized}
          onClose={() => setComandaModal({ open: false, apt: null })}
        />
      )}
      {bloqueioModal.open && (
        <BloqueioModal onClose={() => setBloqueioModal({ open: false, bloqueio: null, prefillProf: '', prefillHora: '' })}
          date={selectedDate} profissional={bloqueioModal.prefillProf} hora={bloqueioModal.prefillHora}
          profissionais={profissionais} bloqueio={bloqueioModal.bloqueio}
          onSave={handleSaveBloqueio} onDelete={handleDeleteBloqueio} />
      )}
      {atendimentoBlockedInfo && (
        <AtendimentoBlockedModal
          info={atendimentoBlockedInfo}
          onClose={() => setAtendimentoBlockedInfo(null)}
          onPreencherFicha={handleOpenTabletMode}
        />
      )}
      {tabletModal.open && (
        <TabletAnamneseModal
          paciente={tabletModal.paciente}
          tipoFicha={tabletModal.tipoFicha}
          apt={tabletModal.apt}
          onClose={() => setTabletModal({ open: false, paciente: null, tipoFicha: '', apt: null })}
          onSuccess={handleTabletSuccess}
        />
      )}

      {/* Top Nav */}
      <div className="agenda-toolbar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 34, height: 34, borderRadius: 10, background: 'linear-gradient(135deg,#C73B6D,#9B2C50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CalendarCheck style={{ width: 16, height: 16, color: '#fff' }} />
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: '#C73B6D', textTransform: 'uppercase' }}>Agenda</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#1F2937', textTransform: 'capitalize' }}>{dateLabel}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="agenda-calendar-toggle" type="button" aria-expanded={calendarOpen} onClick={() => setCalendarOpen(!calendarOpen)}>Calendário</button>
          <select className="agenda-filter" aria-label="Filtrar por profissional" value={professionalFilter} onChange={(event) => setProfessionalFilter(event.target.value)}>
            <option value="">Toda a equipe</option>
            {profissionais.map((person) => <option key={person.id || person.nome} value={person.nome}>{person.nome}</option>)}
          </select>
          <button aria-label="Período anterior" onClick={() => navigateDate(-1)} style={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: 8, cursor: 'pointer', padding: '6px 10px', display: 'flex' }}>
            <ChevronLeft style={{ width: 16, height: 16, color: '#6B7280' }} />
          </button>
          <button onClick={() => setSelectedDate(new Date())} style={{ background: sameDay(selectedDate, today) ? '#C73B6D' : '#fff', color: sameDay(selectedDate, today) ? '#fff' : '#374151', border: '1px solid #E5E7EB', borderRadius: 8, padding: '6px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Hoje</button>
          <button aria-label="Próximo período" onClick={() => navigateDate(1)} style={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: 8, cursor: 'pointer', padding: '6px 10px', display: 'flex' }}>
            <ChevronRight style={{ width: 16, height: 16, color: '#6B7280' }} />
          </button>
          {/* View toggle */}
          <div style={{ display: 'flex', background: '#F3F4F6', borderRadius: 8, padding: 3 }}>
            {[{ k: 'day', icon: List, label: 'Dia' }, { k: 'week', icon: Grid, label: 'Semana' }].map(({ k, icon: Icon, label }) => (
              <button key={k} aria-pressed={viewMode === k} onClick={() => setViewMode(k)} style={{ padding: '5px 12px', borderRadius: 6, border: 'none', background: viewMode === k ? '#9B2C50' : 'transparent', color: viewMode === k ? '#fff' : '#4B5563', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, boxShadow: viewMode === k ? '0 1px 4px rgba(0,0,0,0.1)' : 'none', transition: 'all 0.12s' }}>
                <Icon style={{ width: 13, height: 13 }} />{label}
              </button>
            ))}
          </div>
          {/* Bloquear Horário */}
          {canEdit('agenda') && (
          <button onClick={() => openBloqueio(professionalFilter)} style={{ background: '#F3F4F6', color: '#374151', border: '1px solid #E5E7EB', borderRadius: 10, padding: '8px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, transition: 'all 0.12s' }}
            onMouseEnter={e => { e.currentTarget.style.background = '#E5E7EB'; }}
            onMouseLeave={e => { e.currentTarget.style.background = '#F3F4F6'; }}>
            <Ban style={{ width: 14, height: 14 }} />Ausência
          </button>
          )}
          {/* Novo Agendamento */}
          {canEdit('agenda') && (
          <button onClick={() => openNew(professionalFilter)} style={{ background: 'linear-gradient(135deg,#C73B6D,#9B2C50)', color: '#fff', border: 'none', borderRadius: 10, padding: '8px 16px', fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, boxShadow: '0 3px 10px rgba(199,59,109,0.35)', transition: 'transform 0.12s,box-shadow 0.12s' }}
            onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 6px 18px rgba(199,59,109,0.45)'; }}
            onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 3px 10px rgba(199,59,109,0.35)'; }}>
            <Plus style={{ width: 15, height: 15 }} />Novo Agendamento
          </button>
          )}
        </div>
      </div>

      {/* Main Layout */}
      <div style={{ display: 'flex', gap: 12, flex: 1, minHeight: 0 }}>

        {/* Sidebar */}
        <div className="agenda-side" data-open={calendarOpen} style={{ width: 220, display: 'flex', flexDirection: 'column', gap: 10, flexShrink: 0, overflowY: 'auto' }}>
          <MiniCalendar selectedDate={selectedDate} onSelect={(day) => { setSelectedDate(day); setCalendarOpen(false); }} agendamentos={visibleAppointments} />
          
          {/* Stats */}
          <DayStats apts={columns.flatMap((column) => column.appointments)} weekly={viewMode === 'week'} />



          {/* Legenda Status */}
          <div style={{ background: '#fff', borderRadius: 16, padding: 14, border: '1px solid #F0EBE6', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1, color: '#9CA3AF', marginBottom: 8, textTransform: 'uppercase' }}>Status</div>
            {Object.entries(STATUS_CONFIG).map(([k, v]) => (
              <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 5 }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: v.dot, flexShrink: 0 }} />
                <span style={{ fontSize: 11, color: '#6B7280', fontWeight: 500 }}>{v.label}</span>
              </div>
            ))}
          </div>

        </div>

        {/* Grid */}
        <div className="agenda-grid" data-view={viewMode} key={viewMode + professionalFilter}>
          <div className="agenda-timeline" style={{ minWidth: gridWidth }}>

          {/* Header colunas */}
          <div className="agenda-head" style={{ display: 'grid', gridTemplateColumns, borderBottom: '2px solid #F0EBE6', background: '#FAFAFA', flexShrink: 0 }}>
            <div style={{ width: 64, flexShrink: 0 }} />
            {columns.map(({ item, appointments }, i) => {
              if (viewMode === 'day') {
                const p = item;
                return (
                  <div key={p.nome} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '10px 6px', borderLeft: i > 0 ? '1px solid #F0EBE6' : 'none', cursor: 'pointer', transition: 'background 0.12s' }}
                    onClick={() => openNew(p.nome, '')}
                    onMouseEnter={e => e.currentTarget.style.background = '#FDF8F5'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <div style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, fontWeight: 700, marginBottom: 6, position: 'relative' }}>
                      <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9CA3AF', zIndex: 0 }}>{p.nome.charAt(0)}</span>
                      <img 
                        src={p.fotoBase64 || `/${p.nome.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()}.png`} 
                        alt={p.nome} 
                        style={{ width: '100%', height: '100%', objectFit: 'contain', position: 'relative', zIndex: 1, backgroundColor: 'transparent' }} 
                        onError={(e) => { e.target.style.display = 'none'; e.target.previousSibling.style.color = p.cor; e.target.previousSibling.style.background = p.cor + '22'; e.target.previousSibling.style.borderRadius = '50%'; }} 
                      />
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#1F2937' }}>{p.nome}</div>
                    <div style={{ fontSize: 10, color: '#9CA3AF' }}>{p.cargo}</div>
                  </div>
                );
              } else {
                const d = item;
                const isT = sameDay(d, today);
                const isSel = sameDay(d, selectedDate);
                const cnt = appointments.length;
                return (
                  <button key={fmtDate(d)} type="button" aria-label={`Abrir dia ${d.toLocaleDateString('pt-BR')}, ${cnt} horários`}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '6px 2px', border: 0, borderLeft: i > 0 ? '1px solid #F0EBE6' : 'none', cursor: 'pointer', background: isSel ? '#FDF4F7' : 'transparent', transition: 'background 0.12s' }}
                    onClick={() => showDay(d)}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: '#6B7280', textTransform: 'uppercase' }}>{d.toLocaleDateString('pt-BR', { weekday: 'short' })}</span>
                    <span style={{ width: 28, height: 28, borderRadius: '50%', marginTop: 3, background: isT ? '#C73B6D' : isSel ? '#FDF4F7' : 'transparent', border: isSel && !isT ? '2px solid #C73B6D' : 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: isT ? '#fff' : isSel ? '#C73B6D' : '#374151' }}>
                      {d.getDate()}
                    </span>
                    <span style={{ fontSize: 11, color: '#704B42' }}>{cnt} {cnt === 1 ? 'horário' : 'horários'}</span>
                  </button>
                );
              }
            })}
          </div>

          {/* Time Grid */}
          <div style={{ paddingTop: 10 }}>
            <div style={{ position: 'relative', height: gridHeight + 30, display: 'grid', gridTemplateColumns }}>

              {/* Coluna de horas */}
              <div style={{ width: 64, flexShrink: 0, position: 'sticky', left: 0, zIndex: 12, background: '#FAFAFA', borderRight: '1px solid #F0EBE6' }}>
                {Array.from({ length: lastHour - firstHour + 1 }, (_, i) => {
                  const h = firstHour + i;
                  const top = i * SLOT_HEIGHT;
                  return (
                    <div key={h} style={{ position: 'absolute', top: top - 7, left: 0, width: 64, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 10 }}>
                      <span style={{ fontSize: 11, color: '#374151', fontWeight: 600 }}>{String(h).padStart(2, '0')}:00</span>
                    </div>
                  );
                })}
              </div>

              {/* Colunas das profissionais */}
              {columns.map(({ item, key, appointments: colApts, blocks: colBlqs, layout }, colIdx) => {
                return (
                  <div key={key} className="agenda-column" style={{ position: 'relative', borderLeft: colIdx > 0 ? '1px solid #F0EBE6' : 'none' }}>
                    {/* Linhas de hora — sem gap entre elas */}
                    {Array.from({ length: lastHour - firstHour + 1 }, (_, i) => (
                      <div key={i} style={{ position: 'absolute', top: i * SLOT_HEIGHT, left: 0, right: 0, height: i === lastHour - firstHour ? 30 : SLOT_HEIGHT, borderTop: `1px solid ${i === 0 ? 'transparent' : '#F0EBE6'}`, zIndex: 0 }}>
                        <div style={{ position: 'absolute', display: i === lastHour - firstHour ? 'none' : 'block', top: SLOT_HEIGHT / 2, left: 0, right: 0, borderTop: '1px dashed #F3F4F6' }} />
                      </div>
                    ))}

                    <div className="agenda-slots">
                      {Array.from({ length: (lastHour - firstHour) * 4 + 1 }, (_, index) => {
                        const time = minutesToTime(firstHour * 60 + index * 15);
                        const daily = viewMode === 'day';
                        const professional = daily ? item.nome : professionalFilter;
                        const date = daily ? selectedKey : key;
                        const label = ['Agendar', professional, date.split('-').reverse().join('/'), time].filter(Boolean).join(' ');
                        return (
                          <button key={time} type="button" title={label} aria-label={label}
                            style={{ height: SLOT_HEIGHT / 4 }}
                            onClick={() => openNew(professional, time, { date })}>
                            <span>{time}</span>+
                          </button>
                        );
                      })}
                    </div>

                    {/* Bloqueios */}
                    {colBlqs.map(blq => {
                      const { top, height } = itemPos(blq);
                      const lay = layout[blq.id] || { col: 0, totalCols: 1 };
                      return (
                        <div key={blq.id} style={{ position: 'absolute', top, left: 0, right: slotGutter, height, zIndex: 4, pointerEvents: 'none' }}>
                          <BlockCard blq={blq} onClick={() => openBloqueio(blq.profissional, blq.hora, blq)} col={lay.col} totalCols={lay.totalCols} />
                        </div>
                      );
                    })}

                    {/* Agendamentos */}
                    {colApts.map(apt => {
                      const { top, height } = itemPos(apt);
                      const lay = layout[apt.id] || { col: 0, totalCols: 1 };
                      return (
                        <div key={apt.id} style={{ position: 'absolute', top, left: 0, right: slotGutter, height, zIndex: 5, pointerEvents: 'none' }}>
                          <AppointmentCard apt={apt} weekly={viewMode === 'week'} onClick={openDetail} col={lay.col} totalCols={lay.totalCols} />
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
          </div>
          {viewMode === 'week' && (
            <div className="agenda-week-list">
              {columns.map(({ key, item: date, items }) => (
                <section key={key}>
                  <div className="agenda-week-list-header">
                    <button type="button" onClick={() => showDay(date)}>
                      {date.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}
                      <ChevronRight size={15} />
                    </button>
                    {canEdit('agenda') && (
                      <button type="button" aria-label={'Agendar em ' + date.toLocaleDateString('pt-BR')}
                        onClick={() => openNew(professionalFilter, '', { date: key })}>
                        <Plus size={17} />
                      </button>
                    )}
                  </div>
                  {!items.length && <p>Sem horários marcados</p>}
                  {items.map((entry) => {
                    const isBlock = entry.tipo != null;
                    const status = isBlock ? 'Ausência' : STATUS_CONFIG[entry.status]?.label;
                    return (
                      <button className="agenda-week-entry" type="button" key={entry.id}
                        onClick={() => isBlock ? openBloqueio(entry.profissional, entry.hora, entry) : openDetail(entry)}>
                        <strong>{entry.hora}–{entry.horaFim} · {isBlock ? entry.tipo : entry.paciente}</strong>
                        <span>{[entry.servico, entry.profissional, status].filter(Boolean).join(' · ')}</span>
                      </button>
                    );
                  })}
                </section>
              ))}
            </div>
          )}
        </div>

        <WaitlistPanel
          open={waitlistOpen}
          onToggle={() => setWaitlistOpen((current) => !current)}
          professionals={profissionais}
          selectedDate={fmtDate(selectedDate)}
          vacancy={waitlistVacancy}
          onClearVacancy={() => setWaitlistVacancy(null)}
          onSchedule={handleScheduleWaitlist}
          canEdit={canEdit('agenda')}
          refreshKey={waitlistRefreshKey}
        />
      </div>
    </div>
  );
}
