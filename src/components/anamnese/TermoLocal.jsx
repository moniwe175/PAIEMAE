/* eslint-disable react/prop-types */
import AssinaturaLocal from './AssinaturaLocal';
import { useState } from 'react';
import { termoInjetaveis } from './termoInjetaveis';
import './TermoLocal.css';

export default function TermoLocal({ patient: paciente, registros: iniciais, salvarRegistro, registroId, onClose }) {
  const [registros, setRegistros] = useState(iniciais);
  const [registro, setRegistro] = useState(() => registros.find(item => item.id === registroId));
  const [nome, setNome] = useState(paciente.nome || '');
  const [erro, setErro] = useState('');
  const [assinaturas, setAssinaturas] = useState({});
  const termo = registro?.termo || termoInjetaveis;

  function abrir(item) {
    setRegistro(item);
    setNome(item?.nome || paciente.nome || '');
    setAssinaturas(item?.assinaturas || {});
    setErro('');
    document.querySelector('.toxina')?.scrollTo(0, 0);
  }

  async function salvar(event) {
    event.preventDefault();
    if (!nome.trim() || !assinaturas.paciente || !assinaturas.biomedica) {
      setErro('Preencha o nome e as duas assinaturas.');
      return;
    }
    const item = { id: crypto.randomUUID(), patientId: paciente.id, pacienteNome: paciente.nome, data: new Date().toISOString(), nome: nome.trim(), termo, assinaturas };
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
      <nav><button onClick={onClose}>Fechar</button>
        {registro && <button onClick={() => abrir(null)}>Novo termo</button>}
        {registro && <button onClick={() => window.print()}>Imprimir / Salvar PDF</button>}
        {registros.length > 0 && <select aria-label="Histórico" value={registro?.id || ''}
          onChange={event => abrir(registros.find(item => item.id === event.target.value))}>
          <option value="" disabled>Histórico ({registros.length})</option>
          {registros.map(item => <option key={item.id} value={item.id}>{item.nome} · {new Date(item.data).toLocaleString('pt-BR')}</option>)}
        </select>}
      </nav>
    </header>
    <form onSubmit={salvar}>
      {termo.paginas.map((pagina, index) => <article key={index}>
        <small>Evelyn Esthetic Center · Página {index + 1} de 3</small>
        {index === 0 && paciente.nome && <p>Paciente · {registro?.pacienteNome || paciente.nome}</p>}
        {pagina.split('\n\n').map((texto, i) => texto.startsWith('TERMO DE') || texto.startsWith('SOLICITO')
          ? <h2 key={i}>{texto}</h2> : <p key={i}>{texto}</p>)}
        {index === 2 && <>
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
    </form>
  </main></div></div>;
}
