/* eslint-disable react/prop-types */
import { useRef } from 'react';

export default function AssinaturaLocal({ campo, titulo, registro, setAssinaturas, mapa }) {
  const traco = useRef(null);
  const style = mapa ? { background: `url(${mapa}) center 57% / 100% auto no-repeat`, aspectRatio: '1000/320' } : undefined;
  if (registro) return <div className="assinatura"><strong>{titulo}</strong>
    {registro.assinaturas[campo] ? <img style={style} alt={titulo} src={registro.assinaturas[campo]} /> : <p>Sem marcações</p>}</div>;

  function desenhar(event) {
    const tela = event.currentTarget;
    const rect = tela.getBoundingClientRect();
    const x = (event.clientX - rect.left) * tela.width / rect.width;
    const y = (event.clientY - rect.top) * tela.height / rect.height;
    const ctx = tela.getContext('2d');
    if (event.type === 'pointerdown') {
      if (traco.current) return;
      tela.setPointerCapture(event.pointerId);
      traco.current = event.pointerId;
      ctx.beginPath();
      ctx.moveTo(x, y);
    } else if (event.pointerId === traco.current) {
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.strokeStyle = mapa ? '#be123c' : '#192e54';
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  }

  return <div className="assinatura">
    <strong>{titulo}</strong>
    <canvas width="1000" height={mapa ? 320 : 220} style={style} aria-label={titulo}
      onPointerDown={desenhar} onPointerMove={desenhar}
      onLostPointerCapture={event => {
        if (traco.current !== event.pointerId) return;
        traco.current = null;
        const tela = event.currentTarget;
        const pixels = tela.getContext('2d').getImageData(0, 0, tela.width, tela.height);
        const imagem = pixels.data.some(value => value > 0) ? tela.toDataURL() : null;
        setAssinaturas(prev => ({ ...prev, [campo]: imagem }));
      }} />
    <button type="button" onClick={event => {
      const tela = event.currentTarget.previousElementSibling;
      tela.getContext('2d').clearRect(0, 0, tela.width, tela.height);
      setAssinaturas(prev => ({ ...prev, [campo]: null }));
    }}>{mapa ? 'Limpar marcações' : 'Limpar assinatura'}</button>
  </div>;
}
