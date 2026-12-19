/* eslint-disable react/prop-types */
import { useState } from 'react';
import { clinicDateKey } from '../../lib/clinicDate';
import AssinaturaLocal from './AssinaturaLocal';
import './PlanoTratamento.css';
import './Massoterapia.css';
import './FacialEvelyn.css';

const origens = ['Site de ofertas', 'Google', 'Panfletos', 'Indicação', 'Redes sociais', 'Voucher'];
const saude = [
  'Sensibilidade nos olhos?', 'Alergias?', 'Problemas cardíacos?', 'Alterações de pressão?',
  'Alterações vasculares?', 'Diabetes?', 'Hérnia?', 'Doença autoimune?', 'HIV ou hepatite?',
  'Doença crônica?', 'Problemas com colesterol?', 'Problema renal?', 'Problemas neurológicos?',
  'Tumor?', 'Problema de pele?', 'Procedimentos definitivos?', 'Fios de ouro ou PMMA?',
  'Fuma?', 'Alergia a picada de abelhas?', 'Queloide?', 'Prótese metálica?', 'Alterações hormonais?',
  'Problemas na tireoide?', 'Ovário policístico?', 'Mioma?', 'Endometriose?', 'Gestante?',
  'Amamentando?', 'Depressão?', 'Síndrome do pânico?', 'Cirurgias anteriores?',
  'Está em tratamento médico?', 'Plano de saúde?', 'Algum problema de saúde?',
];
const rotina = [
  'Usou isotretinoína nos últimos 6 meses?', 'Já teve reação alérgica à anestesia?',
  'Tomou vacina há menos de 6 meses?', 'Histórico familiar de doenças?',
  'Quais são os medicamentos que estão sendo utilizados atualmente?',
  'Já fez tratamento estético? Qual? Como foram os resultados?', 'Usa ou já usou ácidos na pele?',
  'Faz uso de método anticoncepcional? Qual?', 'O intestino é regulado?',
  'Cosméticos de uso diário?', 'Faz uso de suplementos?',
];
const estilo = [
  'Pratica atividades físicas? Quais?', 'Costuma tomar sol?', 'Quantos copos de água consome por dia?',
  'Medicamentos em uso e suplementação?', 'Como é sua alimentação diária?', 'Como é seu sono?',
  'Nível de estresse diário?',
];

export default function FacialEvelyn({ patient, onClose }) {
  const prefixo = 'evelyn:facial:' + patient.id + ':';
  const [lista, setLista] = useState(() => Object.keys(localStorage)
    .filter(k => k.startsWith(prefixo)).map(k => JSON.parse(localStorage.getItem(k)))
    .sort((a,b) => b.data.localeCompare(a.data)));
  const [registro, setRegistro] = useState(null);
  const [assinaturas, setAssinaturas] = useState({});
  const [erro, setErro] = useState('');
  const [alterado, setAlterado] = useState(false);
  const dados = registro?.dados || {};

  function podeSair() {
    return registro || (!alterado && !Object.values(assinaturas).some(Boolean))
      || window.confirm('Descartar o preenchimento atual?');
  }

  function abrir(item) {
    setRegistro(item);
    setAssinaturas({});
    setAlterado(false);
    setErro('');
  }

  function salvar(event) {
    event.preventDefault();
    if (registro) return;
    const valores = Object.fromEntries(new FormData(event.currentTarget));
    if (!valores.Nome.trim()) return setErro('Informe o nome do paciente.');
    if (!assinaturas.folha1 || !assinaturas.folha2) return setErro('Assine as duas folhas antes de salvar.');
    const item = { id: crypto.randomUUID(), data: new Date().toISOString(), dados: valores, assinaturas };
    try {
      localStorage.setItem(prefixo + item.id, JSON.stringify(item));
      setLista([item, ...lista]);
      abrir(item);
    } catch {
      setErro('Não foi possível salvar. Confira o espaço disponível no navegador.');
    }
  }

  function campo(nome, inicial = '', tipo = 'text') {
    return <label key={nome}>{nome}<input name={nome} type={tipo} required={nome === 'Nome' || nome.startsWith('Data da assinatura')}
      defaultValue={registro ? dados[nome] : inicial} /></label>;
  }

  function assinar(numero) {
    return <div className="facial-assinar">
      {campo('Data da assinatura · folha ' + numero, clinicDateKey(), 'date')}
      <AssinaturaLocal campo={'folha' + numero} titulo={'Assinatura do paciente · folha ' + numero}
        registro={registro} setAssinaturas={setAssinaturas} />
    </div>;
  }

  return <div className="plan-overlay">
    <section className="plan-paper massoterapia facial-evelyn" role="dialog" aria-modal="true" aria-label="Anamnese facial · Evelyn">
      <header>
        <strong>Anamnese facial · Evelyn</strong>
        <select aria-label="Histórico" value={registro?.id || ''} onChange={e => {
          if (podeSair()) abrir(lista.find(r => r.id === e.target.value));
        }}>
          <option value="">Nova anamnese</option>
          {lista.map(r => <option key={r.id} value={r.id}>{new Date(r.data).toLocaleString('pt-BR')}</option>)}
        </select>
        <button onClick={() => { if (podeSair()) onClose(); }}>Fechar</button>
      </header>
      <form key={registro?.id || 'nova'} onSubmit={salvar} onChange={() => setAlterado(true)}>
        <fieldset disabled={!!registro}>
          <h3>Folha 1 · Dados do paciente</h3>
          <div className="facial-grid">
            {campo('Nome', patient.nome)}{campo('Nascimento', patient.nascimento, 'date')}
            {campo('Endereço')}{campo('Cidade')}{campo('Telefone', patient.telefone, 'tel')}
            {campo('RG')}{campo('CPF')}{campo('E-mail', patient.email, 'email')}{campo('Profissão')}
          </div>
          <h3>Como nos conheceu?</h3>
          <div className="plan-fields">{origens.map(o => <label key={o}>
            <input type="checkbox" name={o} defaultChecked={!!dados[o]} /> {o}
          </label>)}</div>
          <h3>Histórico de saúde · Assinale Sim ou Não</h3>
          <div className="facial-saude">
            {saude.map(q => <div className="mass-question" key={q} role="group" aria-label={q}>
              <span>{q}</span>
              {['Sim','Não'].map(v => <label key={v}>
                <input type="radio" name={q} value={v} required defaultChecked={dados[q] === v} /> {v}
              </label>)}
            </div>)}
          </div>
          <h3>Hábitos e rotina</h3>
          {campo('Usou antibiótico ou anti-inflamatório nos últimos 7 dias?')}
          {assinar(1)}
          <h3>Folha 2 · Hábitos e rotina</h3>
          <div className="facial-grid">{rotina.map(q => campo(q))}</div>
          <h3>Estilo de vida</h3>
          <div className="facial-grid">{estilo.map(q => campo(q))}</div>
          <label>Observações<textarea name="Observações" rows={5} defaultValue={dados.Observações} /></label>
          {assinar(2)}
        </fieldset>
        {erro && <p role="alert">{erro}</p>}
        {registro ? <p>Salvo neste navegador em {new Date(registro.data).toLocaleString('pt-BR')}</p>
          : <button type="submit">Salvar anamnese neste navegador</button>}
      </form>
    </section>
  </div>;
}
