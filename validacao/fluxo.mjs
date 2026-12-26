import { clinicDateKey } from '../src/lib/clinicDate.js'

export const hoje = () => clinicDateKey()
export const uid = () => crypto.randomUUID()
export const nomes = {
  facial:'Anamnese facial', laser:'Anamnese de laser', massoterapia:'Anamnese de massoterapia',
  toxina:'Consentimento de toxina', contrato:'Contrato de massoterapia', crio:'Consentimento de criolipólise',
  plano:'Plano de tratamento'
}
export const anamneses = ['facial','massoterapia','laser']
export const equipe = ['Evelyn','Bárbara','Bira']
export const dataBR = dia => dia.split('-').reverse().join('/')
export function somar(dia, dias) {
  const d = new Date(dia+'T12:00:00Z')
  d.setUTCDate(d.getUTCDate()+dias)
  return d.toISOString().slice(0,10)
}
export const resumo = r => r.dados || r.campos || r.fields || {}
export const hora = () => new Date().toISOString()
export const grupo = a => a.pid+'_'+a.dia
export const pacientesDia = (s, a) => s.agenda.filter(b=>grupo(a)===grupo(b) && b.estado!=='Finalizado')
export const eventos = (s,pid) => s.hist.filter(e=>e.pid===pid)
export const saldo = (s,pack) => pack.total-pack.usadas-s.hist.filter(e=>e.tipo==='sessao' && e.pack===pack.id).length

export function iniciar() {
  const serv = (nome,docs,dias,pergunta,extra={}) => ({nome,docs,dias,pergunta,presenca:true,...extra})
  const atendimento = (pid,sid,hora,prof,pack) => ({id:uid(),pid,sid,hora,prof,pack,dia:hoje(),estado:'Agendado'})
  return {
    rev:0, pacientes: ['Clara Lima','Lívia Rocha','Rita Melo','Joana Reis'].map((nome,i)=>({
      id:String(i), nome, telefone:'(00) 00000-000'+i, nascimento:'1992-06-1'+i, avisos:true
    })),
    servicos:{
      mass:serv('Massagem modeladora',['massoterapia','contrato'],365,'Quais áreas deseja tratar?'),
      laser:serv('Depilação a laser',['laser'],180,'Quais regiões serão tratadas?',{laser:true}),
      tox:serv('Toxina botulínica',['facial','toxina','plano'],180,'Quais regiões gostaria de avaliar?'),
      facial:serv('Limpeza de pele',['facial'],180,'Como está sua pele hoje?'),
      crio:serv('Criolipólise',['crio'],0,'Quais áreas deseja avaliar?')
    },
    agenda:[atendimento('0','laser','09:00','Evelyn'),atendimento('0','mass','10:00','Bárbara','p1'),
      atendimento('1','mass','11:30','Bira','p2'),atendimento('2','tox','14:00','Evelyn'),atendimento('3','crio','16:00','Evelyn')],
    pacotes:[{id:'p1',pid:'0',sid:'mass',usadas:2,total:10},{id:'p2',pid:'1',sid:'mass',usadas:6,total:10}],
    hist:[['1','contrato','mass','p2',-35],['1','massoterapia','mass','p2',-35],['2','facial','tox',null,-190]].map(([pid,tipo,sid,pack,d])=>({
      id:uid(),pid,tipo,sid,pack,dia:somar(hoje(),d),autor:'Exemplo',demo:true,quando:somar(hoje(),d)+'T13:00:00Z'
    })),
    links:[], auto:true, antecedencia:24, lembrar:4, excecao:true
  }
}

export function requisitos(s,a) {
  const serv=s.servicos[a.sid]
  const hist=eventos(s,a.pid)
  const referencia=a.dia>hoje()?a.dia:hoje()
  return serv.docs.map(tipo=>{
    const clinica=anamneses.includes(tipo)
    const pacote=tipo==='contrato' && a.pack
    const registro=hist.find(r=>r.tipo===tipo && (clinica || (pacote ? r.pack===a.pack : r.aid===a.id)))
    const fim=registro && clinica && serv.dias ? somar(registro.dia,serv.dias) : null
    const mudou=registro && clinica && hist.slice(0,hist.indexOf(registro)).some(e=>e.tipo==='mudanca'||(e.tipo==='pre' && e.mudou))
    const parcial=hist.find(e=>e.tipo==='assinatura' && e.documento===tipo && (pacote?e.pack===a.pack:e.aid===a.id))
    const status=!registro?(parcial?'Aguardando profissional':'Pendente'):mudou?'Revisar saúde':fim && fim<=referencia?'Vencida':
      clinica && !serv.dias && registro.aid!==a.id?'Renovar':'Em dia'
    return {tipo,registro,fim,status,parcial}
  })
}
export function situacao(s,a) {
  if(a.estado==='Finalizado')return a.estado
  if(!impedimento(s,a))return a.estado==='Agendado'?'Pronto':a.estado
  const docs=requisitos(s,a)
  if(docs.some(d=>d.status!=='Em dia' && d.registro))return 'Revisão'
  if(docs.some(d=>d.status==='Aguardando profissional'))return 'Assinatura'
  return 'Pendente'
}
export function impedimento(s,a) {
  if(a.estado==='Finalizado')return 'Atendimento encerrado.'
  if(a.pack && saldo(s,s.pacotes.find(p=>p.id===a.pack))<=0)return 'Pacote sem saldo.'
  const falta=requisitos(s,a).filter(d=>d.status!=='Em dia')
  if(!falta.length)return ''
  const liberacao=eventos(s,a.pid).find(e=>e.aid===a.id && e.tipo==='excecao')
  if(!a.pack && s.excecao && liberacao && liberacao.motivo &&
    liberacao.pendencias===resumoPendencias(falta) && !eventos(s,a.pid).slice(0,eventos(s,a.pid).indexOf(liberacao)).some(e=>e.tipo==='mudanca'||e.mudou))return ''
  return 'Regularize a documentação antes de prosseguir.'
}

export function registrar(s,a,tipo,autor,dados={}) {
  const e={id:uid(),pid:a.pid,sid:a.sid,aid:a.id,pack:a.pack,prof:a.prof,tipo,autor,dia:hoje(),quando:hora(),...dados}
  s.hist.unshift(e)
  return e
}
export function encerrar(s,a,autor,dados) {
  const erro=impedimento(s,a)
  if(erro)throw Error(erro)
  if(a.estado!=='Em atendimento'||!dados.nota.trim())throw Error('Inicie o atendimento e registre a evolução.')
  if(s.servicos[a.sid].presenca && !dados.assinatura)throw Error('Falta a assinatura de comparecimento.')
  if(s.servicos[a.sid].laser && !s.hist.some(e=>e.tipo==='parametros' && e.aid===a.id))throw Error('Preencha o controle de laser desta sessão.')
  registrar(s,a,'sessao',autor,{...dados,documentos:requisitos(s,a).map(d=>({tipo:d.tipo,id:d.registro?.id,status:d.status}))})
  a.estado='Finalizado'
}
export function resumoPendencias(docs){
  return JSON.stringify(docs.map(d=>[d.tipo,d.status,d.registro?.id,d.parcial?.id]))
}
export function faltantes(s,a) {
  return pacientesDia(s,a).filter(b=>requisitos(s,b).some(d=>d.status!=='Em dia' && !d.parcial && d.tipo!=='plano'))
}
export function convite(s,a) {
  return s.links.find(l=>l.grupo===grupo(a) && !l.cancelado)
}
export function gerar(s,a,manual=false) {
  const pendentes=faltantes(s,a)
  const antigo=convite(s,a)
  if(!pendentes.length || !s.pacientes.find(p=>p.id===a.pid).avisos)return
  const ids=pendentes.map(b=>b.id)
  if(antigo && !manual && ids.every(id=>antigo.ids.includes(id)) && (antigo.fim>Date.now() || antigo.respondido))return
  if(antigo)antigo.cancelado=true
  s.links.unshift({id:uid(),grupo:grupo(a),pid:a.pid,ids,dia:a.dia,quando:hora(),
    codigo:String(crypto.getRandomValues(new Uint32Array(1))[0]%900000+100000),fim:Date.now()+86400000})
}
export function automatizar(s) {
  if(!s.auto)return
  for(const a of [...s.agenda].sort((a,b)=>a.hora.localeCompare(b.hora))){
    if(a.estado!=='Agendado'||a.dia<hoje())continue
    const horas=(Date.parse(a.dia+'T'+a.hora+':00-03:00')-Date.now())/3600000
    if(horas>s.antecedencia)continue
    gerar(s,a)
    const l=convite(s,a)
    if(l && !l.respondido && !l.lembrete && faltantes(s,a).length && Date.now()-Date.parse(l.quando)>=s.lembrar*3600000)l.lembrete=hora()
  }
}
export async function selo(evento) {
  const copia={...evento}
  delete copia.hash
  const bytes=new TextEncoder().encode(JSON.stringify(copia))
  const dig=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(dig),x=>x.toString(16).padStart(2,'0')).join('')
}
