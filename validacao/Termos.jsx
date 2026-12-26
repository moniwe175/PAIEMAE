import React,{useState} from 'react'
import { createPortal } from 'react-dom'
import Assinatura from '../src/components/anamnese/AssinaturaLocal'
import { termosMassoterapia } from '../src/components/anamnese/Massoterapia'
import { termoCrio } from '../src/components/anamnese/Criolipolise'
import { termoInjetaveis } from '../src/components/anamnese/termoInjetaveis'
import { hora,hoje,uid,nomes,requisitos,registrar,eventos } from './fluxo.mjs'
import { Caixa } from './ui'

function gerarTermo(tipo,p,a,f,assinatura){
  const base={id:uid(),data:hora()}
  if(tipo==='toxina')return {...base,patientId:p.id,pacienteNome:p.nome,nome:p.nome,termo:termoInjetaveis,assinaturas:{paciente:assinatura}}
  if(tipo==='contrato')return {...base,...termosMassoterapia,campos:{Nome:p.nome,Profissional:a.prof,Data:hoje()},assinaturas:{cliente:assinatura}}
  return {...base,modelo:termoCrio,campos:{Paciente:p.nome,Fotos:f.fotos,CPF:f.cpf,'Data de nascimento':p.nascimento,Telefone:p.telefone},assinaturas:{cliente:assinatura}}
}
function Texto({tipo,item}){
  const m=item?.modelo||termoCrio
  const t=item?.termo||termoInjetaveis
  const c=item||termosMassoterapia
  return <div className="texto-termo">{tipo==='toxina'?[...t.paginas,t.declaracao].join('\n\n'):
    tipo==='contrato'?c.abertura+'\n\n'+c.texto:[m.texto,m.fotos,m.fim].join('\n\n')}</div>
}
export function Termos({s,p,visitas,assinados,definir}){
  const [atual,abrir]=useState(null)
  const [ass,assinar]=useState({})
  const [erro,avisar]=useState('')
  const docs=new Map()
  for(const a of visitas)for(const r of requisitos(s,a)){
    if(['toxina','contrato','crio'].includes(r.tipo)&&r.status==='Pendente'){
      const chave=r.tipo+'_'+(r.tipo==='contrato'&&a.pack||a.id)
      if(!docs.has(chave))docs.set(chave,{chave,a,tipo:r.tipo})
    }
  }
  if(!docs.size)return null
  function confirmar(e){
    e.preventDefault()
    if(!ass.cliente)return avisar('Inclua sua assinatura.')
    const {tipo,a,chave}=atual
    const item=gerarTermo(tipo,p,a,Object.fromEntries(new FormData(e.target)),ass.cliente)
    definir({...assinados,[chave]:{item,tipo,aid:a.id}})
    abrir(null)
  }
  return <div>
    <h3>Documentos da visita</h3>
    <p>Você pode assinar agora ou na clínica. Envie as respostas no final para concluir.</p>
    {[...docs.values()].map(doc=><div className="exigencia" key={doc.chave}>
      <b>{nomes[doc.tipo]}</b>
      {assinados[doc.chave]?<button type="button" onClick={()=>{const copia={...assinados};delete copia[doc.chave];definir(copia)}}>Remover assinatura</button>:
        <button type="button" onClick={()=>{assinar({});avisar('');abrir(doc)}}>Ler e assinar</button>}
    </div>)}
    {atual&&createPortal(<div className="validacao" onSubmit={e=>e.stopPropagation()}>
      <Caixa titulo={nomes[atual.tipo]} sair={()=>abrir(null)}>
        <p>{p.nome} · {atual.a.prof} · {atual.a.hora}</p>
        <Texto tipo={atual.tipo}/>
        <form className="vform" onSubmit={confirmar}>
          {atual.tipo==='crio'&&<><label>Autorização de imagem (item 3)<select name="fotos" required defaultValue=""><option value="">Selecione</option><option>Sim</option><option>Não</option></select></label><label>CPF fictício<input name="cpf"/></label></>}
          <label className="check"><input type="checkbox" required/>Li e concordo com o documento acima.</label>
          <Assinatura campo="cliente" titulo="Assinatura do paciente" setAssinaturas={assinar}/>
          {erro&&<p role="alert">{erro}</p>}
          <button className="principal">Incluir assinatura</button>
        </form>
      </Caixa>
    </div>,document.body)}
  </div>
}

export function Revisao({ctx,a,parcial,sair}){
  const {s,autor,gravar}=ctx
  const [ass,set]=useState({})
  const tipo=parcial.documento
  const {rascunho}=parcial
  const campo=tipo==='toxina'?'biomedica':'profissional'
  return <Caixa titulo={nomes[tipo]} sair={sair}>
    <p>{parcial.autor} · {new Date(rascunho.data).toLocaleString('pt-BR')}</p>
    <Texto tipo={tipo} item={rascunho}/>
    {rascunho.campos&&Object.entries(rascunho.campos).map(([k,v])=><p key={k}>{k} · {v}</p>)}
    <img className="assinada" src={rascunho.assinaturas.cliente||rascunho.assinaturas.paciente} alt="Assinatura do paciente"/>
    <div className="vform">
      <Assinatura campo={campo} titulo={'Assinatura profissional · '+autor} setAssinaturas={set}/>
      <button className="principal" disabled={!ass[campo]} onClick={()=>gravar(d=>{
        const item={...rascunho,assinaturas:{...rascunho.assinaturas,...ass}}
        registrar(d,a,tipo,autor,{item,origem:parcial.id,versao:eventos(s,a.pid).filter(r=>r.tipo===tipo).length+1})
      },sair,'Assinaturas registradas.')}>Concluir documento</button>
    </div>
  </Caixa>
}
