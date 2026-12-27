// Foto con varios regalos: se tocan encima los que se compran y quedan tachados
// ahí mismo. También se puede pasar el dedo de lado a lado, como en una lista
// escrita a mano. Las posiciones van de 0 a 1, así caen en el mismo sitio en
// cualquier pantalla. De cada marca solo se guardan dos puntos (el mismo dos
// veces si es un aspa): el dibujo es siempre igual y no delata a nadie.
import { h, avisar } from '../util.js';
import { colorDeFoto } from '../color.js';

const NS = 'http://www.w3.org/2000/svg';
const ANCHO = 1000; // unidades del dibujo; el alto depende de la foto
const RAYA_MIN = 0.05;
const DEDO = 26; // píxeles alrededor de una marca que cuentan como tocarla
const esAspa = (t) => t.x1 === t.x2 && t.y1 === t.y2;
const acotar = (n, min, max) => Math.min(max, Math.max(min, n));

function grupo(caminos, clase = '') {
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('class', clase);
  for (const borde of ['borde', 'rotulador']) {
    for (const d of caminos) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', borde);
      p.setAttribute('pathLength', '1');
      g.append(p);
    }
  }
  return g;
}

// objetos: los que ha señalado quien hizo la lista, con su id completo. Los
// demás sitios de la foto también se pueden tachar.
export function fotoParaTachar(r, objetos, { tachar, tocarObjeto, tocarMarca }) {
  const conNumero = objetos.filter((o) => o.numero);
  const img = h('img', { src: r.foto, alt: r.texto || 'Foto con los regalos', draggable: 'false' });
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'trazos');
  svg.setAttribute('aria-hidden', 'true');
  // Para teclado y lectores de pantalla: un botón invisible en cada objeto señalado.
  const teclas = new Map(objetos.map((o, i) => [o.id, h('button', {
    type: 'button', class: 'objeto', 'aria-label': o.nombre || `Regalo ${i + 1} de la foto`, 'aria-pressed': 'false',
    style: `left:${o.x * 100}%;top:${o.y * 100}%`, onclick: (e) => { e.stopPropagation(); tocarObjeto(o); },
  })]));
  const mias = h('div');
  const nodo = h('div', { class: 'lienzo' }, img, svg,
    conNumero.map((o) => h('span', { class: 'chincheta', 'aria-hidden': 'true', style: `left:${o.x * 100}%;top:${o.y * 100}%` }, String(o.numero))),
    [...teclas.values()], mias);

  let alto = 0, libres = [], tachados = new Map();
  let inicio = null, raya = null, guardando = null, acabaDeRayar = false;
  const dibujadas = new Map();

  // Cuánto ocupa cada objeto, según lo cerca que tenga al de al lado.
  const mitadDe = (o) => {
    const vecino = Math.min(...objetos.filter((q) => q !== o).map((q) => Math.hypot((q.x - o.x) * ANCHO, (q.y - o.y) * alto)));
    return acotar(vecino * 0.33, 36, 160);
  };
  const MITAD_LIBRE = 60;

  function aspaEn(x, y, m) {
    const [cx, cy] = [x * ANCHO, y * alto];
    const p = (dx, dy) => `${(cx + dx * m).toFixed(1)} ${(cy + dy * m).toFixed(1)}`;
    return [`M${p(-0.95, -0.92)}C${p(-0.4, -0.45)} ${p(0.2, 0.3)} ${p(0.98, 0.9)}`, `M${p(0.92, -0.96)}C${p(0.4, -0.35)} ${p(-0.3, 0.3)} ${p(-0.94, 0.95)}`];
  }
  const caminosDe = (t) => (esAspa(t) ? aspaEn(t.x1, t.y1, MITAD_LIBRE) : [`M${t.x1 * ANCHO} ${t.y1 * alto}L${t.x2 * ANCHO} ${t.y2 * alto}`]);

  function dibujar() {
    if (!alto) return; // aún no se sabe la forma de la foto
    const quedan = new Set();
    const poner = (id, caminos) => {
      quedan.add(id);
      if (dibujadas.has(id)) return;
      const g = grupo(caminos(), nodo.classList.contains('listo') ? 'nueva' : '');
      dibujadas.set(id, g);
      svg.append(g);
    };
    for (const m of libres) poner(m.id, () => caminosDe(m.trazo));
    for (const o of objetos) if (tachados.has(o.id)) poner(o.id, () => aspaEn(o.x, o.y, mitadDe(o)));
    for (const [id, g] of dibujadas) if (!quedan.has(id)) { g.remove(); dibujadas.delete(id); }
    svg.querySelector('.provisional')?.remove();
    const provisional = raya ?? guardando;
    if (provisional) svg.append(grupo(caminosDe(provisional), 'provisional'));

    // «Tú» en lo que has tachado, como en la lista.
    const tu = (x, y, etiqueta, hacer) => h('button', { type: 'button', class: 'tu', 'aria-label': etiqueta, style: `left:${acotar(x, 0.03, 0.97) * 100}%;top:${acotar(y, 0.02, 0.98) * 100}%`, onclick: (e) => { e.stopPropagation(); hacer(); } }, 'Tú');
    mias.replaceChildren(
      ...objetos.filter((o) => tachados.get(o.id) === 'mio').map((o) => tu(o.x, o.y, `Deshacer: ${o.nombre || 'tu tachado'}`, () => tocarObjeto(o))),
      ...libres.filter((m) => m.mia).map((m) => tu((m.trazo.x1 + m.trazo.x2) / 2 + (esAspa(m.trazo) ? 0 : Math.abs(m.trazo.x2 - m.trazo.x1) / 2), esAspa(m.trazo) ? m.trazo.y1 : m.trazo.x2 >= m.trazo.x1 ? m.trazo.y2 : m.trazo.y1, 'Deshacer tu tachado', () => tocarMarca(m))));
  }
  function medir() {
    if (!img.naturalWidth) return;
    alto = ANCHO * (img.naturalHeight / img.naturalWidth);
    svg.setAttribute('viewBox', `0 0 ${ANCHO} ${alto}`);
    colorDeFoto(img, nodo);
    dibujar();
  }
  img.addEventListener('load', medir);
  medir();

  const punto = (e) => {
    const c = nodo.getBoundingClientRect();
    const dentro = (n) => Math.round(acotar(n, 0, 1) * 1000) / 1000;
    return { x: dentro((e.clientX - c.left) / c.width), y: dentro((e.clientY - c.top) / c.height) };
  };
  // Distancia en píxeles de un punto a una raya (o a otro punto).
  function distancia(p, t) {
    const [w, a] = [nodo.clientWidth, nodo.clientHeight];
    const [dx, dy, px, py] = [(t.x2 - t.x1) * w, (t.y2 - t.y1) * a, (p.x - t.x1) * w, (p.y - t.y1) * a];
    const largo = dx * dx + dy * dy;
    const k = largo ? acotar((px * dx + py * dy) / largo, 0, 1) : 0;
    return Math.hypot(px - k * dx, py - k * dy);
  }
  const masCerca = (lista, d, alcance) => lista.map((q) => ({ q, d: d(q) })).filter((c) => c.d <= alcance(c.q)).sort((a, b) => a.d - b.d)[0]?.q;
  const enPixeles = (unidades) => (unidades * nodo.clientWidth) / ANCHO;
  const marcaEn = (p) => masCerca(libres, (m) => distancia(p, m.trazo), (m) => (esAspa(m.trazo) ? Math.max(DEDO, enPixeles(MITAD_LIBRE)) : DEDO * 0.6));
  const objetoEn = (p) => masCerca(objetos, (o) => distancia(p, { x1: o.x, y1: o.y, x2: o.x, y2: o.y }), (o) => Math.max(DEDO, enPixeles(mitadDe(o) * 1.6)));

  async function guardar(t) {
    if (guardando) return;
    guardando = t;
    dibujar();
    try { await tachar(t); } finally { guardando = null; dibujar(); }
  }

  // Un toque: tacha lo que hay debajo o, si ya está tachado, lo deshace.
  nodo.addEventListener('click', (e) => {
    if (acabaDeRayar) { acabaDeRayar = false; return; }
    if (!alto) return;
    const p = punto(e);
    const marca = marcaEn(p);
    if (marca) { tocarMarca(marca); return; }
    const objeto = objetoEn(p);
    if (objeto) { tocarObjeto(objeto); return; }
    guardar({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
  });

  // Pasar el dedo de lado a lado. Con la foto ampliada, el dedo sirve para moverse por ella.
  const ventana = globalThis.visualViewport;
  const ampliada = () => (ventana?.scale ?? 1) > 1.05;
  const alAmpliar = () => {
    if (!nodo.isConnected) { ventana.removeEventListener('resize', alAmpliar); return; }
    nodo.style.touchAction = ampliada() ? 'auto' : '';
  };
  ventana?.addEventListener('resize', alAmpliar);
  nodo.addEventListener('pointerdown', (e) => {
    acabaDeRayar = false;
    if (!e.isPrimary) { inicio = raya = null; dibujar(); return; }
    if (e.button > 0 || guardando || ampliada() || e.target.closest('button')) return;
    inicio = punto(e);
  });
  nodo.addEventListener('pointermove', (e) => {
    if (!inicio || !e.isPrimary) return;
    const p = punto(e);
    if (!raya && Math.hypot(p.x - inicio.x, ((p.y - inicio.y) * nodo.clientHeight) / nodo.clientWidth) < RAYA_MIN) return;
    if (!raya) nodo.setPointerCapture(e.pointerId);
    raya = { x1: inicio.x, y1: inicio.y, x2: p.x, y2: p.y };
    dibujar();
  });
  nodo.addEventListener('pointercancel', () => { inicio = raya = null; dibujar(); }); // era para desplazar la página
  nodo.addEventListener('pointerup', (e) => {
    if (!inicio || !e.isPrimary) return;
    const t = raya;
    inicio = raya = null;
    if (!t) return;
    acabaDeRayar = true;
    const centro = { x: (t.x1 + t.x2) / 2, y: (t.y1 + t.y2) / 2 };
    const objeto = masCerca(objetos, (o) => distancia({ x: o.x, y: o.y }, t), () => DEDO);
    dibujar();
    if (objeto) { if (tachados.has(objeto.id)) avisar('Eso ya está tachado.'); else tocarObjeto(objeto); return; }
    if (libres.some((m) => !esAspa(m.trazo) && distancia(centro, m.trazo) < 7)) { avisar('Eso ya está tachado.'); return; }
    guardar(t);
  });

  return {
    nodo,
    // marcas: [{ id, trazo, mia }]; estados: Map de objeto a 'mio' u 'otro'
    pintar(marcas, estados) {
      libres = marcas;
      tachados = estados;
      teclas.forEach((b, id) => b.setAttribute('aria-pressed', String(estados.has(id))));
      dibujar();
      nodo.classList.add('listo'); // a partir de aquí, lo que se tache se dibuja con movimiento
    },
  };
}
