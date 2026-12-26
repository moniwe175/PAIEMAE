/* eslint-disable react/prop-types */
import { useState } from 'react';
import AssinaturaLocal from './AssinaturaLocal';
import mapa from './crioOriginal.jpeg';
import Mapa3D from './Mapa3D';

const modelo = {
  texto: `1. Pelo presente momento declaro estar ciente e autorizo a realizar o procedimento conhecido como “CRIOLIPÓLISE”.

2. O procedimento mencionado foi totalmente explicado e compreendido as consequências do mesmo. Os seguintes pontos foram especialmente esclarecidos:

• Apesar da segurança e longa experiência do uso da Técnica CRIOLIPÓLISE, alguns efeitos adversos ou secundários podem ocorrer durante e após o procedimento;
• Desconforto nos primeiros 10 minutos de tratamento;
• No início, o paciente sente um frio intenso, mas suportável, na região tratada;
• Podem ocorrer pequenos hematomas/equimoses na região aplicada;
• Em raros casos podem ocorrer lesões na derme e epiderme;
• Sensação de crepitação (formigamento) e parestesia no local;
• Vermelhidão e inchaço na região tratada e pode durar até duas semanas após o procedimento;
• A CRIOLIPÓLISE reduz de 20 a 30% da gordura localizada e entendo que preciso seguir as orientações corretamente;
• A recuperação da CRIOLIPÓLISE é imediata e os resultados poderão ser percebidos em até 4 meses após o procedimento.`,
  fotos: '3. Autorizo (a) ser fotografada (o) antes, durante e depois do tratamento com fins a documentação no prontuário e divulgação da imagem interna e em redes sociais sem ser identificado.',
  fim: '4. Afirmo não haver omitido ou alterado dados ao expor meus antecedentes clínicos. Li detalhadamente este consentimento e entendi totalmente, autorizo o profissional nomeado a realizar o procedimento previamente explicado. Em prova da conformidade com todo o exposto, assino o presente termo.',
};

export { modelo as termoCrio };
export default function Criolipolise({ registros, salvarRegistro, patient, registroId, onClose }) {
  const [registro, setRegistro] = useState(() => registroId && registros.find(r => r.id === registroId));
  const [assinaturas, setAssinaturas] = useState({});
  const [erro, setErro] = useState('');
  const [editado, setEditado] = useState(false);
  const [tracos, setTracos] = useState([]);
  const termo = registro?.modelo || modelo;
  const dados = registro?.campos || {};

  async function salvar(event) {
    event.preventDefault();
    if (registro) return;
    const campos = Object.fromEntries(new FormData(event.currentTarget));
    if (!campos.Paciente.trim()) return setErro('Informe o nome do paciente.');
    if (!assinaturas.cliente) return setErro('Assine o termo antes de salvar.');
    const item = { id: crypto.randomUUID(), data: new Date().toISOString(), modelo, campos, assinaturas,
      mapa3d: { versao: 1, tracos } };
    try {
      await salvarRegistro(item);
      setRegistro(item);
      setErro('');
    } catch {
      setErro('Falha ao salvar. Verifique a conexão e as permissões da conta.');
    }
  }

  function campo(nome, inicial = '', tipo = 'text') {
    return <label>{nome}<input name={nome} type={tipo} required={nome === 'Paciente'}
      defaultValue={registro ? dados[nome] : inicial} /></label>;
  }

  return <div className="plan-overlay">
    <section className="plan-paper massoterapia" role="dialog" aria-modal="true" aria-label="Criolipólise">
      <header>
        <strong>Consentimento informado - CRIOLIPÓLISE</strong>
        <button onClick={() => {
          if (registro || (!editado && !Object.values(assinaturas).some(Boolean)) || window.confirm('Descartar o preenchimento atual?')) onClose();
        }}>Fechar</button>
      </header>
      <form onSubmit={salvar} onChange={e => { if (e.target.name) setEditado(true); }}>
        <fieldset disabled={!!registro}>
          <p style={{ whiteSpace: 'pre-line' }}>{termo.texto}</p>
          <div role="group" aria-label="Autorização de imagem" className="mass-question">
            <span>{termo.fotos}</span>
            {['Sim', 'Não'].map(valor => <label key={valor}>
              <input type="radio" name="Fotos" value={valor} required defaultChecked={dados.Fotos === valor} /> {valor}
            </label>)}
          </div>
          <p>{termo.fim}</p>
          {campo('Paciente', patient.nome)}
          <div className="plan-fields">
            {campo('CPF')}{campo('Data de nascimento', patient.nascimento, 'date')}{campo('Telefone', patient.telefone, 'tel')}
          </div>
          <h3>Observações</h3>
          <div className="plan-fields">{campo('Peso')}{campo('Medidas')}</div>
          {['Acima da cicatriz 1', 'Acima da cicatriz 2', 'Cicatriz umbilical', 'Abaixo da cicatriz', 'Quadril'].map(local =>
            <div className="plan-fields" key={local}>
              {campo(local + ' · referência (cm)')}{campo(local + ' · medida (cm)')}
            </div>)}
        </fieldset>
        {registro && !registro.mapa3d
          ? <AssinaturaLocal campo="areas" titulo="Áreas trabalhadas" mapa={mapa} registro={registro} />
          : <Mapa3D linhas={registro?.mapa3d?.tracos ?? tracos} onChange={registro ? null : novas => { setTracos(novas); setEditado(true); }} />}
        <fieldset disabled={!!registro}>
          <label>Anotações<textarea name="notas" rows={4} style={{width:'100%', border:'1px solid #e1d6cf', borderRadius:8}}
            defaultValue={dados.notas} /></label>
          <AssinaturaLocal campo="cliente" titulo="Assinatura do paciente" registro={registro} setAssinaturas={setAssinaturas} />
          {registro?.assinaturas?.profissional && <AssinaturaLocal campo="profissional" titulo="Assinatura profissional" registro={registro} />}
        </fieldset>
        {erro && <p role="alert">{erro}</p>}
        {registro ? <p>Salvo em {new Date(registro.data).toLocaleString('pt-BR')}</p>
          : <button type="submit">Salvar termo</button>}
      </form>
    </section>
  </div>;
}
