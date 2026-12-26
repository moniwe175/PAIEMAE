/* eslint-disable react/prop-types */
import { useState } from 'react';
import { clinicDateKey } from '../../lib/clinicDate';
import AssinaturaLocal from './AssinaturaLocal';
import './PlanoTratamento.css';
import './Massoterapia.css';
import './Laser.css';

const consentimento = 'Declaro que as informações acima são verdadeiras e completas. Fui informada sobre o procedimento de depilação a laser, seus benefícios, possíveis reações e riscos, e tive todas as minhas dúvidas esclarecidas. Autorizo a realização do tratamento e me comprometo a seguir todas as orientações fornecidas pela profissional responsável.';
const tipos = [
  ['I', 'Sempre queima, nunca bronzeia.', '0% 0%'],
  ['II', 'Quase sempre queima, pouco bronzeia.', '50% 0%'],
  ['III', 'Às vezes queima, bronzeia gradualmente.', '100% 0%'],
  ['IV', 'Raramente queima, bronzeia facilmente.', '0% 100%'],
  ['V', 'Muito raramente queima, bronzeia intensamente.', '50% 100%'],
  ['VI', 'Nunca queima, bronzeia intensamente.', '100% 100%'],
];
const cores = ['Loiros', 'Castanhos claros', 'Castanhos escuros', 'Pretos', 'Ruivos', 'Brancos/Grisalhos'];
const areas = ['Axilas', 'Virilha (cavada)', 'Virilha (intermediária)', 'Virilha (completa)', 'Buço', 'Rosto',
  'Queixo', 'Costas', 'Peito', 'Abdômen', 'Glúteos', 'Pernas (inteiras)', 'Meia perna', 'Coxas', 'Braços', 'Antebraços', 'Mãos', 'Pés'];
const saude = ['Gravidez ou amamentação?', 'Câncer ou histórico de câncer?', 'Diabetes?', 'Doenças autoimunes?',
  'Epilepsia?', 'Problemas de coagulação?', 'Varizes na área a ser tratada?', 'Herpes recorrente?', 'Quelóide?',
  'Doenças de pele (psoríase, vitiligo, dermatite, etc.)?', 'Infecções ou feridas na área a ser tratada?', 'Uso de marcapasso ou dispositivos eletrônicos?'];
const medicamentos = ['Isotretinoína (Roacutan®)', 'Antibióticos (Tetraciclina, Doxiciclina, Minociclina, Sulfa, etc.)',
  'Anticoncepcionais', 'Corticoides', 'Antidepressivos', 'Anticoagulantes', 'Fitoterápicos (Erva de São João, etc.)', 'Outros'];
const parametros = ['Data', 'Área tratada', 'Frequência (Hz)', 'Largura de pulso (ms)', 'Intensidade / Fluência (J/cm²)', 'Resposta do pelo', 'Reações / Observações', 'Profissional'];

export default function Laser({ registros, registroId, salvarRegistro, patient, onClose }) {
  const [lista, setLista] = useState(registros);
  const [sessao, setSessao] = useState(() => registroId ? !!registros.find(r => r.id === registroId)?.sessao : !!patient.abrirSessao);
  const [registro, setRegistro] = useState(() => registros.find(r => r.id === registroId));
  const [assinaturas, setAssinaturas] = useState({});
  const [erro, setErro] = useState('');
  const [alterado, setAlterado] = useState(false);
  const fichas = lista.filter(r => !r.sessao);
  const sessoes = lista.filter(r => r.sessao).sort((a,b) => b.dados.Data.localeCompare(a.dados.Data));
  const dados = registro?.dados || (!sessao && patient.rascunho) || {};
  const perfil = registro?.dados || (sessao ? lista[0]?.dados : patient.rascunho) || {};

  function abrir(proxima, item = null) {
    if (!registro && (alterado || Object.values(assinaturas).some(Boolean)) &&
      !window.confirm('Descartar o preenchimento atual?')) return;
    if (proxima === null) return onClose();
    setSessao(proxima);
    setRegistro(item);
    setAssinaturas({});
    setAlterado(false);
    setErro('');
  }

  async function salvar(event) {
    event.preventDefault();
    if (registro) return;
    const valores = Object.fromEntries(new FormData(event.currentTarget));
    if (!valores.Nome.trim() || (sessao && (!valores['Área tratada'].trim() || !valores.Profissional.trim())))
      return setErro('Confira o nome e os campos obrigatórios.');
    if (!sessao && (!assinaturas.cliente || !assinaturas.profissional))
      return setErro('São necessárias as assinaturas do paciente e do profissional.');
    const item = { id: crypto.randomUUID(), criado: new Date().toISOString(), sessao, dados: valores,
      ...(!sessao && { consentimento, assinaturas }) };
    try {
      await salvarRegistro(item);
      setLista([item, ...lista]);
      abrirSalvo(item);
    } catch {
      setErro('Falha ao salvar. Verifique a conexão e as permissões da conta.');
    }
  }

  function abrirSalvo(item) {
    setRegistro(item);
    setErro('');
    setAlterado(false);
  }

  function campo(nome, inicial = '', tipo = 'text', obrigatorio = false) {
    return <label key={nome}>{nome}<input type={tipo} name={nome} required={obrigatorio}
      defaultValue={dados[nome] ?? inicial} /></label>;
  }
  function pergunta(nome, obrigatorio = true) {
    return <div className="mass-question" key={nome} role="group" aria-label={nome}>
      <span>{nome}</span>
      {['Sim','Não'].map(v => <label key={v}><input type="radio" name={nome} value={v}
        defaultChecked={dados[nome] === v} required={obrigatorio} /> {v}</label>)}
    </div>;
  }
  function escolhas(opcoes, fonte = dados) {
    return <div className="plan-fields">{opcoes.map(v => <label key={v}>
      <input type="checkbox" name={v} defaultChecked={!!fonte[v]} /> {v}
    </label>)}</div>;
  }

  return <div className="plan-overlay">
    <section className="plan-paper massoterapia laser" role="dialog" aria-modal="true" aria-label="Depilação a laser">
      <header>
        <strong>Depilação a laser · {patient.nome}</strong>
        <button onClick={() => abrir(null)}>Fechar</button>
        <nav>
          <button aria-pressed={!sessao} onClick={() => sessao && abrir(false)}>Anamnese</button>
          <button aria-pressed={sessao} onClick={() => !sessao && abrir(true)}>Controle de sessões ({sessoes.length})</button>
        </nav>
        <select aria-label="Histórico" value={registro?.id || ''} onChange={e => abrir(sessao, lista.find(r => r.id === e.target.value))}>
          <option value="">{sessao ? 'Nova sessão' : 'Nova anamnese'}</option>
          {(sessao ? sessoes : fichas).map(r => <option key={r.id} value={r.id}>
            {r.dados.Data.split('-').reverse().join('/')}{sessao ? ' · ' + r.dados['Área tratada'] : ' · Assinada'}
          </option>)}
        </select>
      </header>
      <form key={registro?.id || String(sessao)} onSubmit={salvar} onChange={() => setAlterado(true)}>
        {sessao && sessoes.length > 0 && <div style={{overflowX:'auto'}}>
          <table><caption>Parâmetros do laser e evolução</caption>
            <thead><tr>{parametros.map(p => <th key={p}>{p}</th>)}</tr></thead>
            <tbody>{sessoes.map(r => <tr key={r.id}>
              <td><button type="button" onClick={() => abrir(true,r)}>{r.dados.Data.split('-').reverse().join('/')}</button></td>
              {parametros.slice(1).map(p => <td key={p}>{r.dados[p]}</td>)}
            </tr>)}</tbody>
          </table>
        </div>}
        <fieldset disabled={!!registro}>
          <h3>1. Dados do paciente</h3>
          {campo('Nome', perfil.Nome || patient.nome, 'text', true)}
          {!sessao && <div className="plan-fields">
            {campo('Data de nascimento', patient.nascimento, 'date')}{campo('Idade')}{campo('CPF')}{campo('RG')}
            <label>Sexo<select name="Sexo" defaultValue={dados.Sexo || ''}>
              <option value="">Selecione</option><option>F</option><option>M</option><option>Outro</option>
            </select></label>
            {['Endereço','Nº','Complemento','Bairro','Cidade','Estado','CEP'].map(n => campo(n))}
            {campo('Telefone/WhatsApp', patient.telefone, 'tel')}{campo('E-mail', patient.email, 'email')}
            {campo('Profissão')}{campo('Como nos conheceu?')}
          </div>}
          <h3 id="laser-fototipo">2. Fototipo de Fitzpatrick</h3>
          <p id="laser-orientacao">Imagens ilustrativas. Considere como a pele do paciente costuma reagir ao sol.</p>
          <div className="laser-tipos" role="radiogroup" aria-labelledby="laser-fototipo" aria-describedby="laser-orientacao">
            {tipos.map(([v, descricao, posicao]) => <label key={v}>
              <span className="laser-retrato" aria-hidden="true" style={{ backgroundPosition: posicao }} />
              <b>
                <input type="radio" name="Fototipo" required value={v} defaultChecked={perfil.Fototipo === v} />
                {v}
              </b>
              {descricao}
            </label>)}
          </div>
          <h3>Cor dos pelos</h3>{escolhas(cores, perfil)}
          {sessao ? <>
            <h3>Parâmetros do laser e evolução</h3>
            <div className="plan-fields">{parametros.map(n => n === 'Data' ? campo(n, clinicDateKey(), 'date', true)
              : campo(n, '', 'text', n === 'Área tratada' || n === 'Profissional'))}</div>
          </> : <>
            <h3>3. Histórico de depilação a laser</h3>
            {pergunta('Já realizou depilação a laser antes?')}
            <div className="plan-fields">{campo('Se sim, qual tecnologia?')}{campo('Qual a região tratada?')}
              {campo('Quantas sessões realizou?')}{campo('Última sessão', '', 'date')}</div>
            {pergunta('Teve resultado satisfatório?', false)}{pergunta('Teve algum efeito adverso?', false)}
            {campo('Qual efeito adverso?')}
            <h3>4. Áreas a serem tratadas</h3>{escolhas(areas)}{campo('Outras áreas')}
            <h3>5. Dados clínicos e histórico de saúde</h3>
            {saude.map(n => pergunta(n))}{campo('Alguma condição que julgue importante informar?')}
            <h3>6. Medicamentos e alergias</h3>
            {pergunta('Você faz uso de algum medicamento?')}{campo('Quais medicamentos?')}
            <p>Uso de medicamentos fotossensibilizantes nos últimos 6 meses</p>
            {escolhas(medicamentos)}{campo('Outros medicamentos')}
            {pergunta('Alergias conhecidas?')}{campo('Quais alergias?')}
            <h3>7. Observações</h3>
            <textarea aria-label="Observações" name="Observações" rows={4} defaultValue={dados.Observações} />
            <h3>Termo de consentimento</h3>
            <p>{registro?.consentimento ?? consentimento}</p>
            {campo('Data', clinicDateKey(), 'date', true)}
            <AssinaturaLocal campo="cliente" titulo="Assinatura do paciente" registro={registro} setAssinaturas={setAssinaturas} />
            <AssinaturaLocal campo="profissional" titulo="Assinatura do profissional" registro={registro} setAssinaturas={setAssinaturas} />
          </>}
        </fieldset>
        {erro && <p role="alert">{erro}</p>}
        {registro ? <p>Salvo em {new Date(registro.criado).toLocaleString('pt-BR')}</p>
          : <button type="submit">Salvar {sessao ? 'sessão' : 'anamnese'}</button>}
      </form>
    </section>
  </div>;
}
