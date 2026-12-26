import React,{useState,useEffect,useRef} from 'react'
import { createRoot } from 'react-dom/client'
import { CalendarDays, Files, SlidersHorizontal, MessageCircle, RotateCcw, Flower2 } from 'lucide-react'
import { alterar,carregar,observar } from './banco.mjs'
import { hoje,equipe,nomes,eventos,registrar,iniciar,grupo,resumo,automatizar } from './fluxo.mjs'
import Agenda from './Agenda'
import Prontuario from './Prontuario'
import Paciente from './Paciente'
import {Servicos,Mensagens,Caixa} from './ui'
import Laser from '../src/components/anamnese/Laser'
import Facial from '../src/components/anamnese/FacialEvelyn'
import Termo from '../src/components/anamnese/TermoLocal'
import Plano from '../src/components/anamnese/PlanoTratamento'
import Crio from '../src/components/anamnese/Criolipolise'
import Massagem from '../src/components/anamnese/Massoterapia'
import './style.css'

const modelos={laser:Laser,facial:Facial,toxina:Termo,plano:Plano,crio:Crio,massoterapia:Massagem,contrato:Massagem}
const secoes=[['Agenda',CalendarDays,Agenda],['Prontuário',Files,Prontuario],['Serviços',SlidersHorizontal,Servicos],['WhatsApp',MessageCircle,Mensagens]]
const token=location.hash.startsWith('#pre/')?location.hash.slice(5):null

function Ficha({ctx,ficha,sair}){
  const {s,autor,gravar}=ctx
  const {a,tipo,registro,controle}=ficha
  const pessoa=s.pacientes.find(p=>p.id===a.pid)
  const historico=eventos(s,a.pid)
  const ultimo=historico.find(r=>r.tipo===tipo && r.item)
  const pre=historico.find(r=>r.tipo==='pre' && r.grupo===grupo(a))
  const base=['facial','massoterapia','laser'].includes(tipo)?{...resumo(ultimo?.item||{})}:{}
  delete base.Data
  delete base['Data da assinatura · folha 1']
  delete base['Data da assinatura · folha 2']
  if(pre){
    const r=pre.respostas
    base.Telefone=base.Celular=base['Telefone/WhatsApp']=r.Telefone
    base['Quais alergias?']=r.Alergias
    base['Quais medicamentos?']=r['Medicamentos em uso']
    base['Quais são os medicamentos que estão sendo utilizados atualmente?']=r['Medicamentos em uso']
    if(pre.mudou)for(const k of Object.keys(base))if(['Sim','Não'].includes(base[k]))delete base[k]
  }
  const Form=modelos[tipo]
  async function salvarRegistro(item){
    const t=item.sessao?'parametros':tipo
    const prev=historico.find(r=>r.tipo===t)
    const antes=resumo(prev?.item||{}),depois=resumo(item)
    const diferencas=[...new Set([...Object.keys(antes),...Object.keys(depois)])].filter(k=>antes[k]!==depois[k])
    if(!await gravar(d=>{
      if(registro||a.estado==='Finalizado')throw Error('Registro em modo de leitura.')
      if(item.sessao && a.estado!=='Em atendimento')throw Error('Inicie a sessão antes de registrar parâmetros.')
      registrar(d,a,t,autor,{item,versao:historico.filter(r=>r.tipo===t).length+1,anterior:prev?.id,diferencas,pre:pre?.id})
    },sair,'Registro incluído no prontuário.'))throw Error('Erro ao salvar')
  }
  const registros=registro?[registro.item]:controle&&ultimo?[ultimo.item]:[]
  return <div className={'formteste '+(registro?'leitura ':'')+(controle?'controle':'')}>
    <Form patient={{...pessoa,rascunho:base,abrirSessao:controle}} contrato={tipo==='contrato'} registros={registros} registroId={registro?.item?.id} salvarRegistro={salvarRegistro} onClose={sair}/>
  </div>
}

function App(){
  const [s,salvar]=useState(null)
  const [dia,data]=useState(hoje),[id,marcar]=useState(''),[pid,pessoa]=useState('0')
  const [autor,perfil]=useState('Evelyn'),[aba,ir]=useState('Agenda')
  const [ficha,abrirFicha]=useState(null),[aviso,mensagem]=useState(''),[demo,exemplo]=useState(null)
  const trava=useRef(false)
  const recepcao=autor==='Recepção'
  function selecionar(d,i){data(d);marcar(i||'')}
  async function gravar(fn,apos,msg){
    if(trava.current)return false
    trava.current=true
    try{
      const novo=await alterar(s,fn)
      salvar(novo)
      apos?.()
      mensagem(msg||'')
      return true
    }catch(e){mensagem(e.message);return false}finally{trava.current=false}
  }
  useEffect(()=>{
    carregar().then(salvar).catch(()=>mensagem('Não foi possível abrir o banco de teste. Permita o uso de IndexedDB.'))
    return observar(salvar)
  },[])
  useEffect(()=>{
    if(!s?.auto||token)return
    const timer=setInterval(()=>{
      const copia={...s,links:structuredClone(s.links)}
      automatizar(copia)
      if(JSON.stringify(copia.links)!==JSON.stringify(s.links))gravar(()=>{})
    },30000)
    return ()=>clearInterval(timer)
  },[s])
  useEffect(()=>{if(aviso){const t=setTimeout(()=>mensagem(''),5500);return ()=>clearTimeout(t)}},[aviso])
  if(!s)return <p>{aviso||'Abrindo ambiente de teste…'}</p>
  const ctx={s,dia,id,pid,autor,recepcao,selecionar,selecionarPessoa:pessoa,gravar,
    prontuario:p=>{pessoa(p);ir('Prontuário')},
    abrir:(a,tipo,registro,controle=false)=>registro?.demo?exemplo({a,tipo}):abrirFicha({a,tipo,registro,controle})}
  const [,,Tela]=secoes.find(([nome])=>nome===aba)
  return <>
    {aviso&&<button role="alert" className="toast" onClick={()=>mensagem('')}>{aviso}</button>}
    {token?<Paciente token={token} s={s} gravar={gravar}/>:<>
    <div className="validacao">
      <header className="cabeca"><div className="limite linha">
        <div className="acoes"><div className="simbolo"><Flower2/></div><div className="marca">Evelyn<small>ESTHETIC CENTER</small></div></div>
        <nav className="acoes">{secoes.filter(([n])=>n==='Serviços'?autor==='Evelyn':n!=='Prontuário'||!recepcao).map(([n,Icon])=>
          <button key={n} aria-pressed={n===aba} onClick={()=>ir(n)}><Icon/>{n}</button>)}</nav>
        <label className="acoes">Simular perfil<select value={autor} onChange={e=>{perfil(e.target.value);ir('Agenda')}}>{[...equipe,'Recepção'].map(n=><option key={n}>{n}</option>)}</select></label>
      </div></header>
      <main className="limite">
        <div className="linha ambiente"><span><b>TESTE LOCAL</b> Dados fictícios · Sem envios reais · Apenas neste navegador</span>
          {autor==='Evelyn'&&<button className="link" onClick={()=>{if(confirm('Apagar somente os testes deste simulador e restaurar os exemplos?'))gravar(d=>Object.assign(d,iniciar()),()=>location.reload())}}><RotateCcw/>Restaurar exemplos</button>}
        </div>
        <Tela ctx={ctx} key={autor}/>
      </main>
      {demo&&<Caixa titulo={nomes[demo.tipo]} sair={()=>exemplo(null)}><p>Exemplo de documento em dia. Não existe uma assinatura real.</p>
        <button className="principal" onClick={()=>{abrirFicha(demo);exemplo(null)}}>Preencher nova versão</button></Caixa>}
    </div>
    {ficha&&<Ficha ficha={ficha} ctx={ctx} sair={()=>abrirFicha(null)}/>}
    </>}
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
