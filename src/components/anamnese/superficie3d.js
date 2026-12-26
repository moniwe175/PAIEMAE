import url from './modelo-v1.bin?url';

// Malha local v1. Unidades do modelo, não medidas clínicas.
// 10 bytes por vértice: posição (3 x int16), normal (3 x int8), oclusão (uint8).
let carregando;
export function carregarModelo() {
  if (!carregando) carregando = fetch(url).then(async r => {
    if (!r.ok) throw Error('Modelo indisponível');
    const dados = await r.arrayBuffer();
    const v = new DataView(dados);
    const n = v.getUint32(0, true);
    if (n !== 54078 || dados.byteLength !== 4 + 10*n + 6*108144) throw Error('Malha inválida');
    const pontos = new Float32Array(n*7);
    for (let i=0; i<n; i++) {
      const k=4+10*i;
      for (let j=0; j<3; j++) {
        pontos[7*i+j]=v.getInt16(k+2*j,true)/3800;
        pontos[7*i+3+j]=v.getInt8(k+6+j)/127;
      }
      pontos[7*i+6]=v.getUint8(k+9)/255;
    }
    return { pontos, indices:new Uint16Array(dados,4+10*n) };
  }).catch(e=>{carregando=null;throw e});
  return carregando;
}

// Projeção ortográfica com profundidade por pixel. Funciona também sem WebGL.
export function projetar(canvas, malha, angulo, quadro) {
  const w=canvas.width, h=canvas.height;
  const { pontos, indices }=malha;
  const escala=h/quadro.altura;
  const c=Math.cos(angulo*Math.PI/180), s=Math.sin(angulo*Math.PI/180);
  const cy=h/2+quadro.y*escala, cx=w/2, z0=quadro.z;
  const ctx=canvas.getContext('2d');
  const imagem=ctx.createImageData(w,h);
  const pixels=imagem.data;
  const profundidade=new Float32Array(w*h).fill(-Infinity);
  const verts=new Float32Array(pontos.length);
  for (let i=0;i<pontos.length;i+=7) {
    const x=pontos[i],y=pontos[i+1],z=pontos[i+2]-z0;
    const nx=c*pontos[i+3]+s*pontos[i+5],ny=pontos[i+4],nz=c*pontos[i+5]-s*pontos[i+3];
    verts[i]=cx+(c*x+s*z)*escala;
    verts[i+1]=cy-y*escala;
    verts[i+2]=c*z-s*x;
    const luz=Math.max(0,-.46*nx+.62*ny+.63*nz);
    const borda=Math.pow(Math.max(0,1-Math.abs(nz)),3);
    const reflexo=Math.pow(Math.max(0,-.24*nx+.38*ny+.89*nz),18);
    const tom=(.61+.44*luz+.09*ny+.12*reflexo+.18*borda)*(.4+.65*pontos[i+6]);
    verts[i+3]=tom;
    verts[i+4]=8*borda;
  }
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*7,b=indices[i+1]*7,d=indices[i+2]*7;
    const ax=verts[a],ay=verts[a+1],bx=verts[b],by=verts[b+1],dx=verts[d],dy=verts[d+1];
    const det=(by-dy)*(ax-dx)+(dx-bx)*(ay-dy);
    if(det>=0)continue;
    const xMin=Math.max(0,Math.ceil(Math.min(ax,bx,dx))),xMax=Math.min(w-1,Math.floor(Math.max(ax,bx,dx)));
    const yMin=Math.max(0,Math.ceil(Math.min(ay,by,dy))),yMax=Math.min(h-1,Math.floor(Math.max(ay,by,dy)));
    for(let y=yMin;y<=yMax;y++)for(let x=xMin;x<=xMax;x++){
      const u=((by-dy)*(x-dx)+(dx-bx)*(y-dy))/det;
      if(u<0)continue;
      const v=((dy-ay)*(x-dx)+(ax-dx)*(y-dy))/det;
      const t=1-u-v;
      if(v<0||t<0)continue;
      const z=u*verts[a+2]+v*verts[b+2]+t*verts[d+2];
      const p=y*w+x;
      if(z<=profundidade[p])continue;
      profundidade[p]=z;
      const px=Math.abs(c*(x-cx)/escala-s*z), py=(cy-y)/escala;
      // Regata e short do manequim em coordenadas da malha.
      const tecido=(py>2.95 && py<5.24 && py<3.93+1.55*px*px &&
        px<1.44-.49*Math.max(0,Math.min(1,(py-3.65)/.82))) ||
        (py<.42+.09*px*px && py>-.83+.09*px && px<2);
      const luz=u*verts[a+3]+v*verts[b+3]+t*verts[d+3];
      const borda=u*verts[a+4]+v*verts[b+4]+t*verts[d+4];
      pixels[4*p]=(tecido?137:235)*luz+borda;
      pixels[4*p+1]=(tecido?96:195)*luz+borda;
      pixels[4*p+2]=(tecido?111:174)*luz+borda;
      // Os últimos 140 quadriláteros do modelo original são os olhos.
      if(i>=indices.length-140*24){
        const raio=Math.hypot(px-.287,py-6.687);
        const brilho=Math.hypot(px-.287+.017*Math.sign(c*(x-cx)/escala-s*z),py-6.707)<.009;
        const cor=brilho?255:raio<.023?46:raio<.054?101:raio<.061?68:247;
        pixels[4*p]=cor*luz;
        pixels[4*p+1]=cor*luz*.94;
        pixels[4*p+2]=cor*luz*.9;
      } else if(py>5.95 && py<7 && s*(x-cx)/escala+c*z+z0>1.06) {
        const sobrancelha=6.83+.053*Math.sin((px-.15)*9);
        if(px>.13 && px<.5 && Math.abs(py-sobrancelha)<.022*(.5-px)/.37+.004){
          pixels[4*p]*=.63;
          pixels[4*p+1]*=.61;
          pixels[4*p+2]*=.61;
        }
        const labio=Math.max(0,1-Math.pow(Math.hypot(px/.216,(py-6.065)/.078),3));
        pixels[4*p+1]*=1-.165*labio;
        pixels[4*p+2]*=1-.075*labio;
      }
      pixels[4*p+3]=255;
    }
  }
  ctx.putImageData(imagem,0,0);
  return {
    diametroPonto: quadro.diametroPonto,
    ponto(x,y) {
      const z=profundidade[Math.round(y)*w+Math.round(x)];
      if(!Number.isFinite(z))return null;
      const u=(x-cx)/escala;
      return [c*u-s*z,(cy-y)/escala,s*u+c*z+z0].map(v=>Math.round(v*10000)/10000);
    },
    tela([x,y,z]){
      const u=Math.round(cx+escala*(c*x+s*(z-z0))),v=Math.round(cy-escala*y);
      if(u<0||v<0||u>=w||v>=h)return null;
      const delta=profundidade[v*w+u]-(c*(z-z0)-s*x);
      return Math.abs(delta)<Math.max(.022,2.5/escala)?[u,v]:null;
    }
  };
}

export function desenharMarcas(canvas,vista,linhas){
  const ctx=canvas.getContext('2d');
  const largura=canvas.height*.011;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.lineCap='round';
  ctx.lineJoin='round';
  for(const {pontos} of linhas){
    ctx.beginPath();
    let anterior;
    for(const ponto of pontos){
      const p=ponto&&vista.tela(ponto);
      if(p){
        if(!anterior||Math.hypot(anterior[0]-p[0],anterior[1]-p[1])>largura*5)ctx.moveTo(p[0]+.01,p[1]);
        ctx.lineTo(...p);
      }
      anterior=p;
    }
    const espessura = pontos.length === 1 ? vista.diametroPonto ?? largura : largura;
    ctx.strokeStyle='rgba(255,255,255,.85)';
    ctx.lineWidth=espessura*1.4;
    ctx.stroke();
    ctx.strokeStyle='#bb164c';
    ctx.lineWidth=espessura;
    ctx.stroke();
  }
}
