/* eslint-disable react/prop-types */
import { useState } from 'react';
import { clinicDateKey } from '../../lib/clinicDate';
import AssinaturaLocal from './AssinaturaLocal';
import './PlanoTratamento.css';
import './Massoterapia.css';

const texto = `Tanto nosso CLIENTE quanto nosso PROFISSIONAL, comprometem-se a seguir fielmente o agendamento previamente acordado por ambas as partes.

Estes horários são agendados por 12 (doze) ou mais sessões, de acordo com os protocolos contratados; o espaço entre uma sessão e outra é de no mínimo 01 (um) dia e se é orientado pelo PROFISSIONAL ao CLIENTE, que o ideal para um excelente efeito de resultado para o protocolo de MASSAGEM ESTÉTICA MODELADORA de 03 (três) vezes por semana, porém, se ambas as partes entenderem que existe a possibilidade única de duas vezes por semana, ou por agenda pessoal do CLIENTE, ou por agenda lotada por parte do PROFISSIONAL, assim será feito.

Fica acordado entre ambas as partes também que em caso de falta do PROFISSIONAL, o mesmo tem que repor a sessão que não foi utilizada, em caso de falta por parte do CLIENTE, caso o mesmo não avise 01 (um) dia antes de sua sessão, por 02 (duas) vezes na mesma semana, o mesmo perde esta sessão.

Fica a EVELYN ESTHETIC CENTER obrigada a gerar confirmação de agendamento até 01 (um) dia antes de cada sessão e caso isto não ocorra, o CLIENTE ficará isento daquela falta, caso ocorra.

Fica o CLIENTE livre para escolher tanto o PROFISSIONAL feminino, quanto masculino, entendendo-se que se trata de TERAPIA CORPORAL, por este motivo, fica aqui autorizado por parte do CLIENTE a execução dos protocolos contratados.

Os protocolos são executados em salas individuais climatizadas e não permitido a presença de acompanhante nos casos de DRENAGEM LINFÁTICA OU MASSAGEM RELAXANTE, sendo outros protocolos, o PROFISSIONAL pode liberar a presença do acompanhante, caso assim seja solicitado.

Sendo o CLIENTE menor de idade, o mesmo só poderá receber os protocolos acompanhado de seu responsável legal, mesmo em caso de DRENAGEM LINFÁTICA OU DE MASSAGEM RELAXANTE.

Por se tratar de massagem, podem ocorrer esbarrões em partes íntimas, dependendo dos protocolos; tais como DRENAGEM LINFÁTICA, MODELAGEM DE PERNAS E GLÚTEOS, entre outros.`;

const abertura = 'Este contrato aqui celebrado é de teor simples, apenas para entendimento de regras para protocolos em MASSOTERAPIA e atendimentos agendados com hora marcada.';
const declaracao = 'Declaro que tudo respondido acima é verdadeiro e de minha inteira responsabilidade!';
const protocolos = ['Modeladora', 'Desportiva', 'Drenagem linfática', 'Relaxante', 'Relaxante para idosos', 'Outros'];
const perguntas = [
  ['Gravidez?', 'Quantas semanas?'],
  ['Está tratando algum caso de metástase, ou já tratou?'],
  ['Tem ou já teve algum membro lesionado ou quebrado?'],
  ['Alguma cirurgia recente?', 'Qual foi a cirurgia?'],
  ['Usa DIU?'], ['Está com mioma?'], ['Algum tipo de cisto?'],
  ['Marca-passo?'], ['Alguma plaqueta ou parafuso?'],
  ['Diabetes?', 'Toma qual medicamento?'],
  ['Fuma?'], ['Bebe?'], ['Faz uso de algum medicamento controlado?'],
];
const medidas = ['Peso', 'Braço', 'Busto', 'Cintura', 'Umbigo', 'Cint. bx', 'Quadril', 'Coxa', 'Perna', 'Pant.'];

function chave(id, contrato) {
  return 'evelyn:massoterapia:' + (contrato ? 'contrato:' : 'anamnese:') + id + ':';
}

export function registrosMassoterapia(id, contrato) {
  const prefixo = chave(id, contrato);
  return Object.keys(localStorage).filter(key => key.startsWith(prefixo))
    .map(key => JSON.parse(localStorage.getItem(key)))
    .sort((a,b) => b.data.localeCompare(a.data));
}

export default function Massoterapia({ patient, contrato = false, registroId, onClose }) {
  const [lista, setLista] = useState(() => registrosMassoterapia(patient.id, contrato));
  const [registro, setRegistro] = useState(() => lista.find(item => item.id === registroId));
  const [assinaturas, setAssinaturas] = useState({});
  const [erro, setErro] = useState('');
  const [alterado, setAlterado] = useState(false);
  const titulo = contrato ? 'Contrato de massoterapia' : 'Anamnese de massoterapia';
  const campos = registro?.campos || {};
  const pendente = !registro && (alterado || Object.values(assinaturas).some(Boolean));

  function abrir(item) {
    if (pendente && !window.confirm('Descartar o preenchimento atual?')) return;
    setRegistro(item);
    setAlterado(false);
    setAssinaturas({});
    setErro('');
  }

  function salvar(event) {
    event.preventDefault();
    if (registro) return;
    const dados = Object.fromEntries(new FormData(event.currentTarget));
    if (!dados.Nome.trim() || (contrato && !dados.Profissional.trim())) {
      setErro('Confira os nomes preenchidos.');
      return;
    }
    if (!contrato && !protocolos.some(nome => dados[nome])) {
      setErro('Selecione pelo menos um protocolo.');
      return;
    }
    if (!assinaturas.cliente || (contrato && !assinaturas.profissional)) {
      setErro('Complete as assinaturas antes de salvar.');
      return;
    }
    const item = {
      id: crypto.randomUUID(), data: new Date().toISOString(), campos: dados, assinaturas,
      ...(contrato ? { abertura, texto } : { declaracao }),
    };
    try {
      localStorage.setItem(chave(patient.id, contrato) + item.id, JSON.stringify(item));
      setLista([item, ...lista]);
      setRegistro(item);
      setErro('');
    } catch {
      setErro('Não foi possível salvar neste navegador. Verifique o espaço disponível.');
    }
  }

  function campo(nome, tipo = 'text', inicial = '', obrigatorio = false) {
    return <input aria-label={nome} name={nome} type={tipo} required={obrigatorio}
      defaultValue={campos[nome] ?? inicial} />;
  }

  return <div className="plan-overlay">
    <section className="plan-paper massoterapia" role="dialog" aria-label={titulo} aria-modal="true">
      <header>
        <strong>{titulo}</strong>
        <select aria-label="Histórico" value={registro?.id || ''} onChange={e => abrir(lista.find(item => item.id === e.target.value))}>
          <option value="">{contrato ? 'Novo contrato' : 'Nova anamnese'}</option>
          {lista.map(item => <option key={item.id} value={item.id}>{new Date(item.data).toLocaleString('pt-BR')}</option>)}
        </select>
        <button onClick={() => { if (!pendente || window.confirm('Descartar o preenchimento atual?')) onClose(); }}>Fechar</button>
      </header>
      <form key={registro?.id || 'novo'} onSubmit={salvar} onChange={() => setAlterado(true)}>
        <fieldset disabled={!!registro}>
          {contrato && <p>{registro?.abertura ?? abertura}</p>}
          <label>{contrato ? 'De um lado denominado CLIENTE' : 'Nome'}{campo('Nome', 'text', patient.nome, true)}</label>
          {contrato ? <>
            <label>De outro lado denominado PROFISSIONAL{campo('Profissional', 'text', '', true)}</label>
            {(registro?.texto ?? texto).split('\n\n').map((parte, i) => <p key={i}>{parte}</p>)}
            <label>Assinam neste documento em {campo('Data', 'date', clinicDateKey(), true)}</label>
          </> : <>
            <div className="plan-fields">
              <label>Nascimento{campo('Nascimento', 'date', patient.nascimento)}</label>
              <label>Celular{campo('Celular', 'tel', patient.telefone)}</label>
              <label>Tel. emergência{campo('Emergência', 'tel')}</label>
              <label>Trabalho{campo('Trabalho')}</label>
              <label>E-mail{campo('E-mail', 'email', patient.email)}</label>
            </div>
            <h3>Protocolos selecionados</h3>
            <div className="plan-fields">
              {protocolos.map(nome => <label key={nome}><input type="checkbox" name={nome} defaultChecked={!!campos[nome]} /> {nome}</label>)}
            </div>
            <label>Especificar{campo('Especificar')}</label>
            <h3>Modeladora · até duas áreas</h3>
            <div className="plan-fields">
              <label>1ª área{campo('1ª área')}</label><label>2ª área{campo('2ª área')}</label>
            </div>
            <h3>Autoinformação de saúde</h3>
            {perguntas.map(([pergunta, detalhe]) => <div key={pergunta} className="mass-question" role="group" aria-label={pergunta}>
              <span>{pergunta}</span>
              {['Sim', 'Não'].map(opcao => <label key={opcao}>
                <input type="radio" name={pergunta} value={opcao} required defaultChecked={campos[pergunta] === opcao} /> {opcao}
              </label>)}
              {detalhe && <label className="mass-detail">{detalhe}{campo(detalhe)}</label>}
            </div>)}
            <p>{registro?.declaracao ?? declaracao}</p>
            <label>CPF{campo('CPF')}</label>
          </>}
          <AssinaturaLocal campo="cliente" titulo="Assinatura do cliente" registro={registro} setAssinaturas={setAssinaturas} />
          {contrato ? <AssinaturaLocal campo="profissional" titulo="Assinatura do profissional" registro={registro} setAssinaturas={setAssinaturas} /> : <>
            <h3>Perimetria</h3>
            <div style={{ overflowX: 'auto' }}>
              <table><thead><tr>{medidas.map(nome => <th key={nome}>{nome}</th>)}</tr></thead>
                <tbody>{[1,2,3].map(linha => <tr key={linha}>{medidas.map(nome =>
                  <td key={nome}>{campo(nome + ' ' + linha)}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </>}
        </fieldset>
        {erro && <p role="alert">{erro}</p>}
        {registro ? <p>Salvo neste navegador em {new Date(registro.data).toLocaleString('pt-BR')}</p>
          : <button type="submit">Salvar {contrato ? 'contrato' : 'anamnese'} neste navegador</button>}
      </form>
    </section>
  </div>;
}
