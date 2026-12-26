import { carregarModelo, projetar, desenharMarcas } from './superficie3d';

const detalhe = { larguraPx: 800, alturaPx: 480, diametroPonto: 18 };
export const quadrosFaciais = {
  Rosto: { altura: 2.78, y: 6.48, z: .5, larguraPx: 670, alturaPx: 760, diametroPonto: 16 },
  Testa: { ...detalhe, altura: .94, y: 7.12, z: 1.13 },
  Olhos: { ...detalhe, altura: .78, y: 6.69, z: 1.18 },
  Boca: { ...detalhe, altura: .49, y: 6.065, z: 1.32 },
};

export const vistas = { Frente: 0, Costas: 180, 'Lado direito': 90, 'Lado esquerdo': -90 };
export const nomeAngulo = graus => Object.keys(vistas).find(k => vistas[k] === graus) || graus + '°';

// Salva no termo apenas as vistas apresentadas, sem depender do plano ao reabrir ou imprimir.
export async function gerarAnexoToxina({ id, fields, mapa3d, maps }) {
  const linhas = maps?.[0];
  if (mapa3d !== 1 || !linhas?.length) throw new Error('Plano sem marcações 3D de toxina');
  const modelo = await carregarModelo();
  const vistasUnicas = new Map([['Rosto:0', { quadro: 'Rosto', angulo: 0 }]]);
  for (const { quadro, angulo } of linhas) {
    vistasUnicas.set(quadro + ':' + angulo, { quadro, angulo });
  }
  const base = document.createElement('canvas');
  const marcas = document.createElement('canvas');
  const imagens = [];
  for (const { quadro, angulo } of vistasUnicas.values()) {
    const foco = quadrosFaciais[quadro];
    base.width = marcas.width = foco.larguraPx;
    base.height = marcas.height = foco.alturaPx;
    const vista = projetar(base, modelo, angulo, foco);
    desenharMarcas(marcas, vista, linhas);
    const ctx = base.getContext('2d');
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#fcf8f6';
    ctx.fillRect(0, 0, base.width, base.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(marcas, 0, 0);
    imagens.push({ titulo: quadro + ' · ' + nomeAngulo(angulo), src: base.toDataURL('image/jpeg', .9) });
  }
  return { planoId: id, dataPlano: fields.Data, imagens };
}
