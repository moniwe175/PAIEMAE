import AssinaturaLocal from './AssinaturaLocal';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { termoInjetaveis } from './termoInjetaveis';
import './TermoLocal.css';

import { prefix, historico } from './historicoTermos';

function TermoLocal({ paciente = {} }) {
  const [registros, setRegistros] = useState(() => historico(paciente.id));
  const [registro, setRegistro] = useState(() => registros.find(item => item.id === paciente.registroId));
  const [nome, setNome] = useState(paciente.nome || '');
  const [erro, setErro] = useState('');
  const [assinaturas, setAssinaturas] = useState({});
  const termo = registro?.termo || termoInjetaveis;

  function abrir(item) {
    setRegistro(item);
    setNome(item?.nome || paciente.nome || '');
    setAssinaturas(item?.assinaturas || {});
    setErro('');
    window.scrollTo(0, 0);
  }

  function salvar(event) {
    event.preventDefault();
    if (!nome.trim() || !assinaturas.paciente || !assinaturas.biomedica) {
      setErro('Preencha o nome e as duas assinaturas.');
      return;
    }
    const item = { id: crypto.randomUUID(), patientId: paciente.id, pacienteNome: paciente.nome, data: new Date().toISOString(), nome: nome.trim(), termo, assinaturas };
    try {
      localStorage.setItem(prefix + item.id, JSON.stringify(item));
    } catch {
      setErro('O navegador não conseguiu salvar. Confira o espaço e as permissões de armazenamento.');
      return;
    }
    setRegistros(historico(paciente.id));
    abrir(item);
  }

  return <main>
    <header>
      <div>Evelyn Esthetic Center</div>
      <h1>Consentimento informado - TOXINA BOTULÍNICA</h1>
      <nav>
        {registro && <button onClick={() => abrir(null)}>Novo termo</button>}
        {registro && <button onClick={() => window.print()}>Imprimir / Salvar PDF</button>}
        {registros.length > 0 && <select aria-label="Histórico local" value={registro?.id || ''}
          onChange={event => abrir(registros.find(item => item.id === event.target.value))}>
          <option value="" disabled>Histórico local ({registros.length})</option>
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
          {registro ? <p>Salvo localmente em {new Date(registro.data).toLocaleString('pt-BR')}</p>
            : <button type="submit">Salvar termo neste navegador</button>}
        </>}
      </article>)}
    </form>
  </main>;
}

const root = createRoot(document.getElementById('root'));
if (location.hash === '#paciente' && window.parent !== window) {
  const receberPaciente = event => {
    if (event.origin !== location.origin || event.source !== window.parent || !event.data?.id) return;
    window.removeEventListener('message', receberPaciente);
    root.render(<TermoLocal paciente={event.data} />);
  };
  window.addEventListener('message', receberPaciente);
} else {
  root.render(<TermoLocal />);
}
