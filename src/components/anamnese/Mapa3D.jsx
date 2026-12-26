/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from 'react';
import { Box, PenLine, Rotate3D, RotateCcw, Undo2, Trash2 } from 'lucide-react';
import { carregarModelo, projetar, desenharMarcas } from './superficie3d';
import { quadrosFaciais, nomeAngulo, vistas } from './mapaFacial';
import './Mapa3D.css';

const quadros = {
  Corpo: { altura: 17, y: -.2, z: .42 },
  Tronco: { altura: 10, y: 1.65, z: .42 },
  Abdômen: { altura: 6.8, y: 1.05, z: .42 },
  Pernas: { altura: 10.1, y: -3.65, z: .42 },
  ...quadrosFaciais,
};
const normalizar = graus => ((Math.round(graus) + 539) % 360) - 179;

function Superficie({ malha, linhas, angulo, quadro, mover, aoGirar, aoMarcar }) {
  const base=useRef(null), overlay=useRef(null), atual=useRef(null), gesto=useRef(null);
  const [traco, setTraco]=useState(null);
  useEffect(()=>{
    atual.current=projetar(base.current,malha,angulo,quadros[quadro]);
  },[malha,angulo,quadro]);
  useEffect(()=>{
    desenharMarcas(overlay.current,atual.current,traco?[...linhas,traco]:linhas);
  },[linhas,angulo,quadro,traco,malha]);

  function moverPonteiro(e){
    const g=gesto.current;
    if(!g || e.pointerId!==g.id)return;
    const c=e.currentTarget, box=c.getBoundingClientRect();
    if(g.girar){
      aoGirar(normalizar(g.angulo+180*(e.clientX-g.inicio)/box.width));
      return;
    }
    const x=(e.clientX-box.left)*c.width/box.width;
    const y=(e.clientY-box.top)*c.height/box.height;
    const dx=x-(g.x??x), dy=y-(g.y??y);
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/3));
    for(let i=1;i<=n;i++){
      const u=x-dx*(1-i/n),v=y-dy*(1-i/n);
      const ponto=u>=0&&v>=0&&u<c.width-1&&v<c.height-1?atual.current.ponto(u,v):null;
      if(ponto||g.pontos.at(-1))g.pontos.push(ponto);
    }
    g.x=x;g.y=y;
    setTraco({pontos:g.pontos});
  }
  function encerrar(e){
    const g=gesto.current;
    if(!g||g.id!==e.pointerId)return;
    gesto.current=null;
    setTraco(null);
    if(e.type!=='pointercancel' && !g.girar && g.pontos.some(Boolean)){
      aoMarcar({angulo:g.angulo,quadro,pontos:g.pontos});
    }
  }
  const { larguraPx: largura=490, alturaPx: altura=800 }=quadros[quadro];
  return <div className="mapa-palco" style={{aspectRatio:largura+'/'+altura}}>
    <canvas ref={base} width={largura} height={altura} aria-hidden="true"/>
    <canvas ref={overlay} width={largura} height={altura} aria-label={quadro+' · '+nomeAngulo(angulo)}
      style={{cursor:mover?'grab':'crosshair'}}
      onPointerDown={e=>{
        if(gesto.current||e.button!==0||!atual.current)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        gesto.current={id:e.pointerId,inicio:e.clientX,angulo,girar:mover,pontos:[]};
        moverPonteiro(e);
      }}
      onPointerMove={moverPonteiro} onLostPointerCapture={encerrar} onPointerCancel={encerrar}
      onPointerUp={encerrar}/>
  </div>;
}

export default function Mapa3D({ rosto=false, linhas=[], onChange }) {
  const [modelo,setModelo]=useState(null);
  const [erro,setErro]=useState(false);
  const [tentativa,repetir]=useState(0);
  const [girar,setGirar]=useState(false);
  const [quadro,setQuadro]=useState(rosto?'Rosto':'Corpo');
  const iniciais=rosto?[0]:[0,180,90];
  const [angulos,setAngulos]=useState(iniciais);
  const [ativo,selecionar]=useState(0);
  useEffect(()=>{
    let ok=true;
    carregarModelo().then(m=>{if(ok)setModelo(m)}).catch(()=>{if(ok)setErro(true)});
    return ()=>{ok=false};
  },[tentativa]);
  function ajustar(i,angulo){
    selecionar(i);
    setAngulos(ant=>ant.map((a,k)=>i===k?angulo:a));
  }
  const mostrar=(t)=>{
    setQuadro(t.quadro);
    const i=angulos.indexOf(t.angulo);
    ajustar(i<0?ativo:i,t.angulo);
  };
  return <section className={'mapa3d '+(rosto?'mapa-rosto':'mapa-corpo')} aria-label={rosto?'Mapa facial 3D':'Áreas trabalhadas'}>
    <div className="mapa-topo">
      <strong><Box size={17}/>{rosto?'Rosto em 3D':'Áreas trabalhadas'}</strong>
      {!rosto&&<select aria-label="Enquadramento" value={quadro} onChange={e=>setQuadro(e.target.value)}>
        {Object.keys(quadros).filter(k=>!quadrosFaciais[k]).map(k=><option key={k} value={k}>{k==='Corpo'?'Corpo inteiro':k}</option>)}
      </select>}
    </div>
    {rosto && <div className="mapa-focos" role="group" aria-label="Ampliar região">
      {Object.keys(quadrosFaciais).map(nome=><button type="button" key={nome} aria-pressed={nome===quadro}
        onClick={()=>{setQuadro(nome);ajustar(0,0)}}>{nome}</button>)}
    </div>}
    <div className="mapa-acoes">
      {onChange&&<>
        <button type="button" aria-pressed={!girar} onClick={()=>setGirar(false)}><PenLine/>Marcar</button>
        <button type="button" aria-pressed={girar} onClick={()=>setGirar(true)}><Rotate3D/>Girar</button>
        <button type="button" disabled={!linhas.length} title="Desfazer última marcação" onClick={()=>onChange(linhas.slice(0,-1))}><Undo2/>Desfazer</button>
        <button type="button" disabled={!linhas.length} title="Limpar marcações" aria-label="Limpar marcações" onClick={()=>{if(confirm('Apagar todas as marcações deste mapa?'))onChange([])}}><Trash2/></button>
      </>}
      <button type="button" aria-label="Restaurar vista" title="Restaurar vista" onClick={()=>{setAngulos(iniciais);selecionar(0);setQuadro(rosto?'Rosto':'Corpo')}}><RotateCcw/></button>
    </div>
    <small>{!onChange||girar?'Arraste na horizontal para girar o modelo.':'Toque para marcar um ponto ou arraste para desenhar.'}</small>
    {erro?<div role="alert">Não foi possível carregar o modelo. <button type="button" onClick={()=>{setErro(false);repetir(tentativa+1)}}>Tentar de novo</button></div>:
      !modelo?<div role="status">Carregando modelo 3D…</div>:<>
      {!rosto&&<div className="mapa-vistas">
        {Object.entries(vistas).map(([nome,graus])=><button type="button" key={nome} aria-pressed={graus===angulos[ativo]}
          onClick={()=>ajustar(graus===0?0:graus===180?1:2,graus)}>{nome}</button>)}
      </div>}
      <div className="mapa-paineis">
        {angulos.map((angulo,i)=><div key={i} className={ativo===i?'mapa-ativo':''} onPointerDown={()=>selecionar(i)}>
          <Superficie malha={modelo} angulo={angulo} quadro={quadro} linhas={linhas}
            mover={!onChange||girar} aoGirar={graus=>ajustar(i,graus)} aoMarcar={traco=>onChange([...linhas,traco])}/>
          <div className="mapa-rotacao">
            {rosto?<b>{nomeAngulo(angulo)}</b>:<select aria-label={'Vista '+(i+1)} value={angulo} onChange={e=>ajustar(i,Number(e.target.value))}>
              {Object.entries(vistas).map(([nome,graus])=><option value={graus} key={nome}>{nome}</option>)}
              {!Object.values(vistas).includes(angulo)&&<option value={angulo}>{angulo}°</option>}
            </select>}
            <input type="range" min="-179" max="180" aria-label={'Girar vista '+(i+1)} value={angulo} onChange={e=>ajustar(i,Number(e.target.value))}/>
          </div>
        </div>)}
      </div>
      {!!linhas.length&&<div className="mapa-marcacoes">
        <small>Rever marcações</small>
        {linhas.map((t,i)=><button key={i} type="button" onClick={()=>mostrar(t)}>{i+1} · {rosto && t.quadro!=='Rosto' ? t.quadro+' · ' : ''}{nomeAngulo(t.angulo)}</button>)}
      </div>}
    </>}
  </section>;
}
