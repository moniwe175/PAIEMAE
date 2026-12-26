/* eslint-disable react/prop-types */
import AssinaturaLocal from './AssinaturaLocal';
import { useState } from 'react';
import { termoInjetaveis } from './termoInjetaveis';
import { carregarMapaPlano } from '../../services/registrosClinicos';
import { gerarAnexoToxina } from './mapaFacial';
import './TermoLocal.css';

function ImagensPlano({ anexo, paciente }) {
  return <section className="toxina-mapas" aria-label="Áreas planejadas">
    <small>Toxina botulínica · {paciente}</small>
    <h2>Áreas planejadas para aplicação</h2>
    <p>As marcas em rosa mostram as áreas indicadas pela profissional no plano
      {anexo.dataPlano && ' de ' + anexo.dataPlano.split('-').reverse().join('/')}.</p>
    <div className="toxina-galeria">
      {anexo.imagens.map(({ titulo, src }) => <figure key={titulo}>
        <img src={src} alt={'Marcações do plano · ' + titulo} />
        <figcaption>{titulo}</figcaption>
      </figure>)}
    </div>
  </section>;
}

export default function TermoLocal({ patient: paciente, registros: iniciais, salvarRegistro, registroId, onClose,
  planos = [], previa, anexoInicial }) {
  const [registros, setRegistros] = useState(iniciais);
  const [registro, setRegistro] = useState(() => registros.find(item => item.id === registroId));
  const [nome, setNome] = useState(paciente.nome || '');
  const [erro, setErro] = useState('');
  const [assinaturas, setAssinaturas] = useState({});
  const [anexo, setAnexo] = useState(registro?.anexo || previa || anexoInicial);
  const [planoId, setPlanoId] = useState(anexoInicial?.planoId || '');
  const [carregando, setCarregando] = useState(false);
  const termo = registro?.termo || termoInjetaveis;
  const assinado = Object.values(assinaturas).some(Boolean);
  const pendente = !!planoId && anexo?.planoId !== planoId;

  async function vincular(id) {
    if (assinado || registro || previa || carregando) return;
    setPlanoId(id);
    setAnexo(null);
    if (!id) return;
    setCarregando(true);
    try {
      const plano = await carregarMapaPlano(paciente.id, id);
      setAnexo(await gerarAnexoToxina(plano));
    } catch {
      setAnexo(null);
    } finally {
      setCarregando(false);
    }
  }

  function abrir(item) {
    setRegistro(item);
    setAnexo(item?.anexo);
    setPlanoId('');
    setNome(item?.nome || paciente.nome || '');
    setAssinaturas(item?.assinaturas || {});
    setErro('');
    document.querySelector('.toxina')?.scrollTo(0, 0);
  }

  async function salvar(event) {
    event.preventDefault();
    if (previa || registro || carregando || pendente) return;
    if (!nome.trim() || !assinaturas.paciente || !assinaturas.biomedica) {
      setErro('Preencha o nome e as duas assinaturas.');
      return;
    }
    const item = { id: crypto.randomUUID(), patientId: paciente.id, pacienteNome: paciente.nome, data: new Date().toISOString(), nome: nome.trim(), termo, assinaturas };
    if (anexo) item.anexo = anexo;
    try {
      await salvarRegistro(item);
    } catch {
      setErro('Falha ao salvar. Verifique a conexão e as permissões da conta.');
      return;
    }
    setRegistros([item, ...registros]);
    abrir(item);
  }

  return <div className="plan-overlay"><div className="plan-paper toxina" role="dialog" aria-label="Toxina botulínica"><main>
    <header>
      <div>Evelyn Esthetic Center</div>
      <h1>Consentimento informado - TOXINA BOTULÍNICA</h1>
      <nav><button onClick={onClose}>{previa ? 'Voltar ao plano' : 'Fechar'}</button>
        {registro && <button onClick={() => abrir(null)}>Novo termo</button>}
        {registro && <button onClick={() => window.print()}>Imprimir / Salvar PDF</button>}
        {registros.length > 0 && <select aria-label="Histórico" disabled={carregando} value={registro?.id || ''}
          onChange={event => abrir(registros.find(item => item.id === event.target.value))}>
          <option value="" disabled>Histórico ({registros.length})</option>
          {registros.map(item => <option key={item.id} value={item.id}>{item.nome} · {new Date(item.data).toLocaleString('pt-BR')}</option>)}
        </select>}
      </nav>
    </header>
    <form onSubmit={salvar} key={registro?.id || 'novo'}>
      {previa && <p className="toxina-previa">Prévia de {paciente.nome} · Nenhum dado foi salvo.</p>}
      {!registro && !previa && planos.length > 0 && <div className="toxina-vinculo">
        <label>Plano de tratamento de {paciente.nome}
          <select value={planoId} disabled={carregando || assinado} onChange={e => vincular(e.target.value)}>
            <option value="">Sem plano vinculado</option>
            {planos.map(p => <option key={p.id} value={p.id}>Plano salvo em {new Date(p.created_at).toLocaleString('pt-BR')}</option>)}
          </select>
        </label>
        {assinado && <small>Para trocar o plano, limpe as assinaturas.</small>}
        {carregando && <p role="status">Preparando as imagens…</p>}
        {pendente && !carregando && <p role="alert">Não foi possível obter marcações 3D de toxina deste plano.
          Confira o plano, escolha outro ou selecione “Sem plano vinculado”.</p>}
      </div>}
      {anexo && <ImagensPlano anexo={anexo} paciente={registro?.pacienteNome || paciente.nome} />}
      {termo.paginas.map((pagina, index) => <article key={index}>
        <small>Evelyn Esthetic Center · Página {index + 1} de 3</small>
        {index === 0 && paciente.nome && <p>Paciente · {registro?.pacienteNome || paciente.nome}</p>}
        {pagina.split('\n\n').map((texto, i) => texto.startsWith('TERMO DE') || texto.startsWith('SOLICITO')
          ? <h2 key={i}>{texto}</h2> : <p key={i}>{texto}</p>)}
        {index === 2 && !previa && !pendente && !carregando && <>
          <label>Nome do paciente/responsável (se o paciente for menor)
            {registro ? <strong>{registro.nome}</strong> : <input value={nome} required onChange={event => setNome(event.target.value)} />}
          </label>
          <AssinaturaLocal campo="paciente" titulo="Assinatura do paciente/responsável (se o paciente for menor)" registro={registro} setAssinaturas={setAssinaturas} />
          <p>{termo.declaracao}</p>
          <AssinaturaLocal campo="biomedica" titulo="Assinatura da biomédica" registro={registro} setAssinaturas={setAssinaturas} />
          {erro && <p role="alert">{erro}</p>}
          {registro ? <p>Salvo em {new Date(registro.data).toLocaleString('pt-BR')}</p>
            : <button type="submit">Salvar termo</button>}
        </>}
      </article>)}
      {previa && <button type="button" onClick={onClose}>Voltar ao plano</button>}
    </form>
  </main></div></div>;
}
