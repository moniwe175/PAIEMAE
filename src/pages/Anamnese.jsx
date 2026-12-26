/* eslint-disable react/prop-types */
import { useState, useMemo, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { ClipboardList, Search, Plus, ChevronRight, CheckCircle, Loader2, FileText } from 'lucide-react';
import { fetchClients } from '../services/supabaseService';
import { carregarIndice, carregarRegistros, inserirRegistro } from '../services/registrosClinicos';
import TermoLocal from '../components/anamnese/TermoLocal';
import Criolipolise from '../components/anamnese/Criolipolise';
import PlanoTratamento from '../components/anamnese/PlanoTratamento';
import Massoterapia from '../components/anamnese/Massoterapia';
import Laser from '../components/anamnese/Laser';
import FacialEvelyn from '../components/anamnese/FacialEvelyn';
function mapClientFromSupabase(client) {
  return {
    id: client.id,
    nome: client.name || '',
    telefone: client.phone || '',
    nascimento: client.birthdate || '',
    email: client.email || '',
    avatar: client.avatar || (client.name ? client.name.charAt(0).toUpperCase() : '?'),
  };
}
function AnamneseSectionHeader({ active, onChange }) {
  const tabs = [
    { id: 'clinical', label: 'Fichas clínicas', icon: ClipboardList },
    { id: 'documents', label: 'Documentos e consentimentos', icon: FileText },
  ];
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 38, height: 38, borderRadius: 12, background: 'linear-gradient(135deg,#C73B6D,#9B2C50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ClipboardList style={{ width: 18, height: 18, color: '#fff' }} />
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: '#C73B6D', textTransform: 'uppercase' }}>Pacientes e segurança</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#1F2937' }}>Anamnese e documentos</div>
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 11, background: '#F3EBE8', width: 'fit-content', marginBottom: 14 }}>
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => onChange(id)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6, border: 0, borderRadius: 8,
              padding: '8px 12px', cursor: 'pointer', fontSize: 11.5, fontWeight: 700,
              background: active === id ? '#fff' : 'transparent',
              color: active === id ? '#9B2C50' : '#816C65',
              boxShadow: active === id ? '0 1px 4px rgba(70,40,30,0.1)' : 'none',
            }}
          >
            <Icon style={{ width: 14, height: 14 }} />{label}
          </button>
        ))}
      </div>
    </>
  );
}

const modelos = {
  facial: { nome: 'Anamnese facial · Evelyn', Form: FacialEvelyn, tipo: 'Ficha Facial' },
  laser: { nome: 'Depilação a laser', Form: Laser },
  massoterapia: { nome: 'Anamnese de massoterapia', Form: Massoterapia },
  plano: { nome: 'Plano de tratamento', Form: PlanoTratamento },
  toxina: { nome: 'Toxina botulínica', Form: TermoLocal, documento: true },
  crio: { nome: 'Criolipólise', Form: Criolipolise, documento: true },
  contrato: { nome: 'Contrato de massoterapia', Form: Massoterapia, documento: true },
};

export default function Anamnese() {
  const { canEdit, user } = useAuth();
  const edicao = canEdit('anamnese');
  const [section, setSection] = useState('clinical');
  const [pacientes, setPacientes] = useState([]);
  const [indice, setIndice] = useState([]);
  const [busca, setBusca] = useState('');
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState('');
  const [paciente, setPaciente] = useState(null);
  const [aberto, setAberto] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const documentos = section === 'documents';

  useEffect(() => {
    let ativo = true;
    Promise.all([fetchClients(), carregarIndice()]).then(([clientes, itens]) => {
      if (!ativo) return;
      if (clientes.error) throw clientes.error;
      setPacientes(clientes.data.map(mapClientFromSupabase));
      setIndice(itens);
    }).catch(() => {
      if (ativo) setErro('Falha ao carregar pacientes ou fichas. Atualize a página para tentar novamente.');
    }).finally(() => { if (ativo) setLoading(false); });
    return () => { ativo = false; };
  }, [user?.id]);

  const porPaciente = useMemo(() => {
    const mapa = new Map();
    for (const item of indice) {
      const modelo = modelos[item.modelo];
      if (!modelo || !!modelo.documento !== documentos) continue;
      if (!mapa.has(item.client_id)) mapa.set(item.client_id, []);
      mapa.get(item.client_id).push(item);
    }
    return mapa;
  }, [indice, documentos]);
  const filtered = useMemo(() => pacientes.filter(p =>
    (p.nome + ' ' + p.telefone).toLowerCase().includes(busca.trim().toLowerCase())
  ), [pacientes, busca]);
  const total = pacientes.length;
  const comFicha = pacientes.filter(p => porPaciente.has(p.id)).length;
  const semFicha = total - comFicha;

  async function abrir(modelo, registroId, anexoInicial) {
    setOcupado(true);
    setErro('');
    try {
      const registros = await carregarRegistros(paciente.id, modelo);
      if (registroId && !registros.some(r => r.id === registroId)) throw new Error();
      setAberto({ modelo, registros, registroId, anexoInicial });
      if (anexoInicial) setSection('documents');
      return true;
    } catch {
      setErro('Não foi possível abrir o histórico. Confira a conexão e tente novamente.');
      return false;
    } finally {
      setOcupado(false);
    }
  }

  async function salvarRegistro(item) {
    if (!edicao || ocupado || !aberto) throw new Error();
    setOcupado(true);
    try {
      const meta = await inserirRegistro(paciente.id, aberto.modelo, modelos[aberto.modelo], item);
      setIndice(prev => [meta, ...prev]);
    } finally {
      setOcupado(false);
    }
  }

  const Form = aberto && modelos[aberto.modelo].Form;
  return (
    <div className={edicao ? "clinica" : "clinica leitura"} style={{ display:'flex', flexDirection:'column', height:'calc(100dvh - 48px)' }}>
      <AnamneseSectionHeader active={section} onChange={setSection} />
      {erro && !paciente && <p role="alert">{erro}</p>}
      {/* Stats */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        {[
          { label: 'Total de pacientes', value: total, color: '#C73B6D', bg: '#FDF4F7' },
          { label: documentos ? 'Com documentos' : 'Com ficha preenchida', value: comFicha, color: '#059669', bg: '#ECFDF5' },
          { label: documentos ? 'Sem documentos' : 'Sem ficha', value: semFicha, color: '#D97706', bg: '#FFFBEB' },
        ].map(({ label, value, color, bg }) => (
          <div key={label} style={{ flex: 1, flexWrap: 'wrap', minWidth: 0, background: '#fff', borderRadius: 14, padding: '12px 16px', border: '1px solid #F0EBE6', display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
            <div style={{ width: 38, height: 38, borderRadius: 10, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontSize: 16, fontWeight: 800, color }}>{value}</span>
            </div>
            <span style={{ fontSize: 12, color: '#6B7280', fontWeight: 600 }}>{label}</span>
          </div>
        ))}
      </div>

      {/* Search */}
      <div style={{ background: '#fff', borderRadius: 14, padding: '10px 14px', border: '1px solid #F0EBE6', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8, boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
        <Search style={{ width: 15, height: 15, color: '#9CA3AF', flexShrink: 0 }} />
        <input
          placeholder="Buscar paciente pelo nome ou telefone..."
          value={busca}
          onChange={e => setBusca(e.target.value)}
          style={{ border: 'none', outline: 'none', flex: 1, fontSize: 13, color: '#1F2937', background: 'transparent' }}
        />
      </div>

      {/* List */}
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: 40, color: '#9CA3AF', fontSize: 14 }}>
            <Loader2 style={{ width: 24, height: 24, animation: 'spin 1s linear infinite', margin: '0 auto 8px' }} />
            Carregando pacientes...
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 40, color: '#9CA3AF', fontSize: 14 }}>
            Nenhum paciente encontrado.
          </div>
        ) : filtered.map(p => {
          const itens = porPaciente.get(p.id) || [];
          const temAlgumaFicha = itens.length > 0;
          const tiposPreenchidos = [...new Set(itens.map(i => modelos[i.modelo].nome))];
          
          return (
            <div key={p.id} style={{
              display: 'flex', alignItems: 'flex-start', gap: 12,
              background: '#fff', borderRadius: 14, padding: '12px 16px',
              border: '1px solid #F0EBE6', boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
            }}>
              {/* Avatar */}
              <div style={{ width: 40, height: 40, borderRadius: '50%', background: temAlgumaFicha ? '#ECFDF5' : '#FDF4F7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 700, color: temAlgumaFicha ? '#059669' : '#C73B6D', flexShrink: 0 }}>
                {p.avatar}
              </div>

              {/* Info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#1F2937', marginBottom: 2 }}>{p.nome}</div>
                <div style={{ fontSize: 12, color: '#9CA3AF' }}>{p.telefone || '—'}</div>
                
                {/* Fichas preenchidas */}
                {tiposPreenchidos.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
                    {tiposPreenchidos.map(tipo => (
                      <div key={tipo} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 12, background: '#ECFDF5', border: '1px solid #A7F3D0' }}>
                        <CheckCircle style={{ width: 9, height: 9, color: '#059669' }} />
                        <span style={{ fontSize: 10, fontWeight: 600, color: '#059669' }}>{tipo}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {(edicao || temAlgumaFicha) && <button className="abrir-ficha" onClick={() => setPaciente(p)}>
                {edicao && <Plus size={12}/>}{edicao ? (documentos ? 'Novo documento' : 'Adicionar fichas') : 'Ver histórico'}
              </button>}
            </div>
          );
        })}
      </div>
      {paciente && !aberto && <div className="plan-overlay">
        <section className="plan-paper escolha" role="dialog" aria-modal="true">
          <h2>{documentos ? 'Selecione o tipo de documento' : 'Selecione o tipo de Ficha'}</h2>
          <p>{paciente.nome}</p>
          {erro && <p role="alert">{erro}</p>}
          {edicao && Object.entries(modelos).filter(([,m]) => !!m.documento === documentos).map(([id,m]) =>
            <button key={id} disabled={ocupado} onClick={() => abrir(id)}>{m.nome}<ChevronRight size={16}/></button>)}
          {(porPaciente.get(paciente.id) || []).length > 0 && <h3>Histórico</h3>}
          {(porPaciente.get(paciente.id) || []).map(item =>
            <button key={item.id} disabled={ocupado} onClick={() => abrir(item.modelo, item.id)}>
              {modelos[item.modelo].nome} · {new Date(item.created_at).toLocaleString('pt-BR')}
            </button>)}
          <button disabled={ocupado} onClick={() => { setPaciente(null); setErro(''); }}>Cancelar</button>
        </section>
      </div>}
      {aberto && <Form patient={paciente} contrato={aberto.modelo === 'contrato'} registros={aberto.registros}
        registroId={aberto.registroId} salvarRegistro={salvarRegistro}
        abrirTermo={edicao && aberto.modelo === 'plano' ? anexo => abrir('toxina', null, anexo) : undefined}
        anexoInicial={aberto.anexoInicial}
        planos={aberto.modelo === 'toxina' ? indice.filter(i => i.client_id === paciente.id && i.modelo === 'plano') : undefined}
        onClose={() => { if (!ocupado) { setAberto(null); setPaciente(null); } }} />}
      {ocupado && <div className="plan-overlay" style={{zIndex:2500}} role="status">
        <strong style={{background:'white',padding:16,borderRadius:12}}>{aberto ? 'Salvando…' : 'Abrindo…'}</strong>
      </div>}
    </div>
  );
}
