/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from 'react';
import { clinicDateKey } from '../../lib/clinicDate';
import original from './planoOriginal.jpeg';
import './PlanoTratamento.css';

const areas = ['Frontal', 'Corrugador', 'Prócero', 'Orbicular dos olhos', 'Orbicular subpalpebral', 'Nariz', 'Orbicular da boca', 'Mentoniano', 'Outras'];

export function planosLocais(patientId, plan) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('evelyn-planos-locais', 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('planos', { keyPath: 'id' });
      store.createIndex('paciente', 'patientId');
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('planos', plan ? 'readwrite' : 'readonly');
      const store = tx.objectStore('planos');
      if (plan) store.add(plan);
      const index = store.index('paciente');
      if (patientId === undefined) {
        const ids = [];
        index.openKeyCursor(null, 'nextunique').onsuccess = ({ target }) => {
          if (!target.result) return;
          ids.push(target.result.key);
          target.result.continue();
        };
        tx.oncomplete = () => resolve(ids);
      } else {
        const list = index.getAll(patientId);
        tx.oncomplete = () => resolve(list.result.sort((a, b) => b.created - a.created));
      }
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}

function Face({ second, lines, onChange }) {
  const pointer = useRef(null);
  const [stroke, setStroke] = useState('');
  function point(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - bounds.left) * 400 / bounds.width, (event.clientY - bounds.top) * 460 / bounds.height].join(',');
  }
  function finish() {
    if (stroke) onChange([...lines, stroke]);
    pointer.current = null;
    setStroke('');
  }
  return <div>
    <svg className="plan-face" viewBox="0 0 400 460" aria-label={second ? 'Mapa facial' : 'Mapa muscular'}
      onPointerDown={event => {
        if (!onChange || pointer.current !== null) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pointer.current = event.pointerId;
        setStroke('M' + point(event) + ' l0.1,0');
      }}
      onPointerMove={event => {
        if (pointer.current !== event.pointerId) return;
        const next = point(event);
        setStroke(previous => previous + ' L' + next);
      }}
      onLostPointerCapture={event => { if (event.pointerId === pointer.current) finish(); }}>
      <svg width="400" height="460" viewBox={second ? '90 936 418 556' : '118 438 390 463'} preserveAspectRatio="xMidYMid meet">
        <image href={original} width="1113" height="1600" />
      </svg>
      {[...lines, stroke].map((line, i) => line && <path key={i} d={line} fill="none" stroke="#be123c" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />)}
    </svg>
    {onChange && <button type="button" disabled={!lines.length} onClick={() => onChange(lines.slice(0, -1))}>Desfazer marcação</button>}
  </div>;
}

export default function PlanoTratamento({ patient, onClose }) {
  const [history, setHistory] = useState([]);
  const [saved, setSaved] = useState(null);
  const [maps, setMaps] = useState([[], []]);
  const [labels, setLabels] = useState([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const form = useRef(null);
  const patientId = String(patient.id);
  useEffect(() => {
    planosLocais(patientId).then(setHistory).catch(() => setError('Não foi possível abrir o histórico local.')).finally(() => setBusy(false));
  }, [patientId]);

  function open(plan) {
    if (!saved && form.current?.dataset.dirty && !window.confirm('Descartar o plano ainda não salvo?')) return;
    setSaved(plan);
    setMaps(plan?.maps || [[], []]);
    setLabels(plan?.labels || []);
    setError('');
    form.current.parentElement.scrollTop = 0;
  }

  async function save(event) {
    event.preventDefault();
    if (busy || saved) return;
    const fields = Object.fromEntries(new FormData(form.current));
    const plan = { id: crypto.randomUUID(), patientId, created: Date.now(), fields, maps, labels };
    setBusy(true);
    try {
      setHistory(await planosLocais(patientId, plan));
      setSaved(plan);
      setError('');
      form.current.parentElement.scrollTop = 0;
    } catch {
      setError('Falha ao salvar neste navegador. Confira o espaço disponível.');
    } finally {
      setBusy(false);
    }
  }

  function input(name, type = 'text', initial = '') {
    return <input name={name} type={type} aria-label={name} required={name === 'Data' || name === 'Nome da paciente'}
      defaultValue={saved?.fields[name] ?? initial} min={type === 'number' ? 0 : undefined} step={type === 'number' ? 'any' : undefined} />;
  }
  function face(index) {
    return <Face second={index === 1} lines={maps[index]} onChange={saved ? null : lines => {
      form.current.dataset.dirty = 'true';
      setMaps(prev => prev.map((old, i) => index === i ? lines : old));
    }} />;
  }
  return <div className="plan-overlay">
    <section className="plan-paper" role="dialog" aria-modal="true" aria-label="Plano de tratamento">
      <header>
        <strong>Plano de tratamento</strong>
        <select aria-label="Histórico de planos" disabled={busy} value={saved?.id || ''} onChange={event => open(history.find(p => p.id === event.target.value) || null)}>
          <option value="">Novo plano</option>
          {history.map(plan => <option key={plan.id} value={plan.id}>{plan.fields.Data.split('-').reverse().join('/')} · {new Date(plan.created).toLocaleTimeString('pt-BR')}</option>)}
        </select>
        <button disabled={busy} onClick={() => {
          if (saved || !form.current.dataset.dirty || window.confirm('Descartar o plano ainda não salvo?')) onClose();
        }}>Fechar</button>
      </header>
      <form key={saved?.id || 'new'} ref={form} onSubmit={save} onChange={() => { form.current.dataset.dirty = 'true'; }}>
        <fieldset disabled={!!saved || busy}>
          <label>Nome da paciente{input('Nome da paciente', 'text', patient.nome)}</label>
          <div className="plan-fields">
            <label>Idade{input('Idade', 'number')}</label>
            <label>Telefone{input('Telefone', 'tel', patient.telefone)}</label>
            <label>Data{input('Data', 'date', clinicDateKey())}</label>
          </div>
          <h3>Assinale aqui as áreas de tratamento</h3>
          <div className="plan-pair">
            {face(0)}
            <div>
              {areas.map(area => <label key={area} className="plan-row">{area}{input(area, 'number')} s.U.</label>)}
              <label className="plan-row">Total de unidades injetadas{input('Total de unidades injetadas', 'number')} s.U.</label>
            </div>
          </div>
          <h3>Dados do produto</h3>
          <div className="plan-fields">
            {['Data da aplicação', 'Data da validade', 'Nº do lote', 'Volume de diluição'].map(name =>
              <label key={name}>{name}{input(name, name.startsWith('Data') ? 'date' : 'text')}</label>)}
          </div>
          <h3>Plano de tratamento · Restylane® / Restylane® Skinboosters</h3>
          <div className="plan-pair">
            {face(1)}
            <div>
              {['Restylane®', 'Restylane® Skinboosters'].map(name => <label key={name}>
                <input type="checkbox" name={name} defaultChecked={!!saved?.fields[name]} /> {name}
              </label>)}
              <div className="plan-table">
                {['Região tratada', 'Volume injetado', 'Profundidade da injeção'].map(name =>
                  <div key={name}><strong>{name}</strong>{Array.from({length: 8}, (_, i) => <div key={i}>{input(name + ' ' + (i + 1))}</div>)}</div>)}
              </div>
            </div>
          </div>
          <h3>Etiquetas</h3>
          <div className="plan-fields">
            {[0,1,2,3].map(index => <label key={index}>Etiqueta {index + 1}
              {labels[index] && <img alt={'Etiqueta ' + (index + 1)} src={labels[index]} />}
              {!saved && <input type="file" accept="image/*" onChange={event => {
                const file = event.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                setBusy(true);
                reader.onload = () => setLabels(prev => {
                  const next = [...prev];
                  next[index] = reader.result;
                  return next;
                });
                reader.onerror = () => setError('Erro ao abrir etiqueta.');
                reader.onloadend = () => setBusy(false);
                reader.readAsDataURL(file);
              }} />}
            </label>)}
          </div>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        {saved ? <p>Plano salvo neste navegador. Selecione Novo plano para registrar outro atendimento.</p>
          : <button type="submit" disabled={busy}>Salvar plano neste navegador</button>}
      </form>
    </section>
  </div>;
}
