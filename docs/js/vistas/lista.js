// Lo que ve quien abre el enlace: tocar un regalo lo tacha. Sin registrarse.
import { h, avisar, avisarError, confirmar, verFoto, enlaceTienda, sinEnlaces, esFoto } from '../util.js';
import { icono } from '../iconos.js';
import { colorDeFoto } from '../color.js';
import { datos } from '../datos/index.js';
import * as disp from '../dispositivo.js';
import { cabecera, filas, texto, aspa } from './componentes.js';
import { fotoParaTachar } from './trazos.js';

function preguntar(pagina, nombre, alSalir) {
  return new Promise((resolver) => {
    alSalir(() => resolver(null));
    const responder = (papel) => () => resolver(papel);
    pagina.append(h('main', { class: 'hoja pregunta' },
      h('h1', {}, `Regalos para ${nombre}`),
      h('p', {}, '¿Son para ti?'),
      h('div', { class: 'botonera' },
        h('button', { class: 'boton', type: 'button', onclick: responder('regalo') }, 'No, vengo a regalar'),
        h('button', { class: 'boton suave', type: 'button', onclick: responder('mia') }, 'Sí'))));
  });
}

// admin: { llave, volver, pie } cuando se abre desde la administración.
export async function vista(pagina, [id], { alSalir, vivo, admin }) {
  if (!id) { location.replace('#/'); return; }
  const llave = admin?.llave ?? disp.llaveDe(id);

  const inicial = await new Promise((resolver) => {
    const cortar = datos.observarLista(id, resolver);
    alSalir(() => { cortar(); resolver(null); });
  });
  if (!vivo()) return;

  // Quien ha creado su propia lista vuelve a ella: aquí se vería lo tachado.
  if (!admin && llave && inicial && inicial.sorpresa !== false) {
    location.replace(`#/editar/${id}`);
    avisar('Esta lista es tuya: lo que ya está tachado es sorpresa.');
    return;
  }
  // A los demás se les pregunta una sola vez en cada dispositivo.
  if (!llave && inicial && !disp.papelEn(id)) {
    const papel = await preguntar(pagina, inicial.nombre, alSalir);
    if (!vivo()) return;
    disp.recordarLista(id, { nombre: inicial.nombre, papel });
    pagina.replaceChildren();
  }
  const esMia = !llave && disp.papelEn(id) === 'mia';

  const titulo = h('h1', {}, '…');
  const vacia = h('p', { class: 'nota', hidden: true }, 'Todavía no hay nada.');
  const ul = h('ul');
  const quitados = h('section', { class: 'quitados', hidden: true });
  const cambiarVista = h('button', { type: 'button', class: 'boton-icono', onclick: () => { disp.recordarModo(disp.modoVista() === 'lista' ? 'cuadricula' : 'lista'); ponerModo(disp.modoVista()); } });
  const main = h('main', { class: 'hoja' }, cabecera(titulo, { volver: admin?.volver, accion: cambiarVista }), vacia, ul, quitados, admin?.pie,
    esMia && h('button', { class: 'enlace', type: 'button', onclick: corregir }, 'No son para mí'));
  pagina.append(main);

  async function corregir() {
    if (!await confirmar('¿Vienes a regalar?', 'Verás lo que ya está comprado. Si los regalos son para ti, te estropearás la sorpresa.', 'Vengo a regalar', false)) return;
    disp.recordarLista(id, { papel: 'regalo' });
    dispatchEvent(new HashChangeEvent('hashchange')); // vuelve a abrir la vista
  }

  function ponerModo(modo) {
    ul.className = `fichas ${modo}${esMia ? ' sin-tachar' : ''}`;
    pagina.classList.toggle('ancha', modo === 'cuadricula');
    // El botón enseña la otra manera de verlo.
    const otro = modo === 'lista' ? 'cuadricula' : 'lista';
    cambiarVista.title = otro === 'lista' ? 'Ver en lista' : 'Ver en cuadrícula';
    cambiarVista.setAttribute('aria-label', cambiarVista.title);
    cambiarVista.replaceChildren(icono(otro));
  }
  ponerModo(disp.modoVista());

  let lista, regalos, marcas;
  const enCurso = new Map(); // ficha → cómo va a quedar, para que responda al instante

  // Una foto con varios regalos se enseña entera; lo demás, una ficha por regalo.
  const fichaDe = (r) => (r.varios ? { id: r.id, conjunto: true, r } : { id: r.id, nombre: r.texto, enlace: r.enlace, foto: r.foto, r });
  // La foto de un conjunto no puede cambiar sin que cambie el id: no hace falta compararla.
  const huella = (f) => JSON.stringify(f.conjunto ? [f.r.texto, f.r.enlace, f.r.objetos] : f);

  const pintarFichas = filas(ul, (f) => (f.conjunto ? fichaConjunto(f) : ficha(f)), huella);

  function ficha(f) {
    const { limpio, enlaces } = sinEnlaces(f.nombre);
    const conFoto = esFoto(f.foto);
    const nombre = limpio || (conFoto ? '' : 'Regalo');
    const lupa = conFoto && h('button', { type: 'button', class: 'lupa', 'aria-label': `Ver foto${nombre ? `: ${nombre}` : ''}`, title: 'Ver foto', onclick: () => verFoto(f.foto, limpio) }, icono('ver'));
    const img = conFoto && h('img', { alt: '' });
    const li = h('li', { class: conFoto ? 'ficha con-foto' : 'ficha' },
      h('button', { type: 'button', class: 'tachar', onclick: () => tocar(f) },
        conFoto && h('span', { class: 'imagen' }, img, aspa()),
        h('span', { class: 'cuerpo' }, nombre ? h('span', { class: 'texto' }, h('span', {}, nombre)) : h('span', { class: 'leido' }, 'Regalo de la foto'), h('span', { class: 'leido estado' })),
        h('span', { class: 'marca' })),
      lupa,
      h('div', { class: 'enlaces' }, [f.enlace, ...enlaces].map(enlaceTienda)));
    if (img) {
      img.addEventListener('load', () => colorDeFoto(img, li, { apagada: true }));
      img.src = f.foto;
    }
    return li;
  }

  // La foto entera: se toca encima lo que se compra. Debajo solo sale lo que quien
  // hizo la lista haya querido explicar, con su nombre o su enlace.
  let conPista;
  function fichaConjunto({ r }) {
    let numero = 0;
    const objetos = (r.objetos ?? []).map((o) => ({ id: `${r.id}_${o.id}`, x: o.x, y: o.y, nombre: o.texto, enlace: o.enlace, objeto: o, r, numero: o.texto || o.enlace ? ++numero : 0 }));
    const explicados = h('ul', { class: 'explicados' }, objetos.filter((o) => o.numero).map((o) => h('li', {},
      h('span', { class: 'numero' }, String(o.numero)), o.nombre && h('span', {}, o.nombre), enlaceTienda(o.enlace))));
    const pista = h('p', { class: 'nota' }, 'Toca en la foto lo que vayas a comprar.');
    const f = !esMia && fotoParaTachar(r, objetos, {
      tachar: (trazo) => tacharTrazo(r, trazo), tocarObjeto: tocar, tocarMarca: (m) => tocarTrazo(r, m),
    });
    const li = h('li', { class: 'conjunto' }, r.texto && texto(r), enlaceTienda(r.enlace), !esMia && pista,
      f ? f.nodo : h('img', { class: 'papel', src: r.foto, alt: r.texto || 'Foto con los regalos' }), numero > 0 && explicados);
    li.pintarConjunto = (mios) => {
      if (!f) return;
      const libres = [...marcas.values()].filter((m) => m.trazo && m.id.startsWith(`${r.id}_`));
      const estados = new Map(objetos.filter((o) => estaTachada(o.id)).map((o) => [o.id, mios[o.id] || enCurso.has(o.id) ? 'mio' : 'otro']));
      f.pintar(libres.map((m) => ({ ...m, mia: !!mios[m.id] })), estados);
      // La pista sobra si ya habías tachado algo. Se decide una sola vez: quitarla
      // con la página abierta movería la foto bajo el dedo.
      conPista ??= !admin && !Object.keys(mios).length;
      pista.hidden = !conPista || ul.querySelector('.conjunto') !== li; // con una vez basta
    };
    return li;
  }

  const estaTachada = (mid) => enCurso.get(mid) ?? marcas.has(mid);

  function pintar() {
    if (lista === undefined || !regalos || !marcas) return;
    if (lista === null) {
      document.title = 'Lista no encontrada';
      titulo.textContent = 'Esta lista no existe';
      main.replaceChildren(titulo, h('p', {}, 'Puede que la hayan borrado o que el enlace esté incompleto. Pide que te lo envíen otra vez.'),
        h('a', { class: 'boton', href: '#/' }, 'Ir al inicio'));
      return;
    }
    document.title = titulo.textContent = `Regalos para ${lista.nombre}`;
    const fichas = regalos.map(fichaDe);
    vacia.hidden = fichas.length > 0;
    cambiarVista.hidden = !fichas.some((f) => !f.conjunto && esFoto(f.foto)); // sin fotos no aporta nada
    ponerModo(cambiarVista.hidden ? 'lista' : disp.modoVista());
    if (fichas.length && fichas.every((f) => f.conjunto)) pagina.classList.add('ancha'); // solo fotos: a lo ancho

    const mios = disp.misTachados(id);
    for (const [mid, { nodo }] of pintarFichas(fichas)) {
      if (nodo.pintarConjunto) { nodo.pintarConjunto(mios); continue; }
      if (esMia) continue;
      const tachada = estaTachada(mid);
      nodo.classList.toggle('tachado', tachada);
      nodo.querySelector('.tachar').setAttribute('aria-pressed', String(tachada));
      const mia = tachada && (!!mios[mid] || enCurso.has(mid));
      nodo.querySelector('.marca').textContent = mia ? 'Tú' : '';
      nodo.querySelector('.estado').textContent = tachada && !mia ? ' Ya lo compra alguien' : '';
    }

    // Avisa si han quitado de la lista algo que tú ya habías tachado.
    const perdidos = Object.entries(mios).filter(([mid, m]) => {
      const r = regalos.find((x) => x.id === mid.split('_')[0]);
      return !r || (m.objeto && !r.objetos?.some((o) => o.id === mid.split('_')[1]));
    });
    quitados.hidden = !perdidos.length;
    quitados.replaceChildren(h('h2', {}, 'Lo tachaste y lo han quitado'), h('ul', {}, perdidos.map(([mid, m]) => h('li', {}, m.texto || (mid.includes('_') ? 'Algo que tachaste en una foto' : 'Un regalo con foto'), ' ',
      h('button', { class: 'enlace', type: 'button', onclick: () => { disp.olvidarTachado(id, mid); pintar(); } }, 'Entendido')))));
  }

  // Un toque tacha; otro, si lo tachaste tú, lo deshace.
  async function tocar(f) {
    if (esMia) { avisar('Son tus regalos: los tachan quienes te los compran.'); return; }
    if (enCurso.has(f.id)) return;
    const mio = disp.misTachados(id)[f.id];
    if (!marcas.has(f.id)) return tachar(f);
    if (mio) return destachar(f, mio);
    if (!llave) { avisar('Ya lo compra alguien.'); return; }
    if (await confirmarLiberar()) cambiarFicha(f, false, () => datos.liberar(id, llave, f.id));
  }
  const confirmarLiberar = () => confirmar('¿Quitar este tachado?', 'Puede que alguien ya lo haya comprado. Hazlo solo si sabes que fue un error.', 'Quitar tachado');

  async function cambiarFicha(f, quedara, fn) {
    enCurso.set(f.id, quedara);
    pintar();
    try {
      await fn();
      if (quedara) marcas.set(f.id, { id: f.id }); else marcas.delete(f.id);
    } catch (e) { avisarError(e); } finally { enCurso.delete(f.id); pintar(); }
  }
  const tachar = (f) => cambiarFicha(f, true, async () => {
    const { secreto } = await datos.tachar(id, f.r.id, { objeto: f.objeto?.id });
    disp.recordarTachado(id, f.id, { secreto, texto: f.nombre, objeto: !!f.objeto });
    avisar(disp.primeraVez('tachar') ? 'Tachado. Nadie sabrá que has sido tú.' : 'Tachado.', { texto: 'Deshacer', hacer: () => { const mio = disp.misTachados(id)[f.id]; if (mio) destachar(f, mio); } });
  });
  const destachar = (f, mio) => cambiarFicha(f, false, async () => {
    await datos.destachar(id, f.id, mio.secreto);
    disp.olvidarTachado(id, f.id);
    avisar('Vuelve a estar libre.');
  });

  async function tacharTrazo(r, trazo) {
    try {
      const { mid, secreto } = await datos.tachar(id, r.id, { trazo });
      disp.recordarTachado(id, mid, { secreto, texto: r.texto });
      marcas.set(mid, { id: mid, trazo });
      avisar(disp.primeraVez('tachar') ? 'Tachado. Nadie sabrá que has sido tú.' : 'Tachado.', { texto: 'Deshacer', hacer: () => quitarTrazo(r, mid) });
    } catch (e) { avisarError(e); }
    pintar();
  }
  function tocarTrazo(r, m) {
    if (!m.mia && !llave) { avisar('Ya lo compra alguien.'); return; }
    quitarTrazo(r, m.id);
  }
  async function quitarTrazo(r, mid) {
    const mio = disp.misTachados(id)[mid];
    if (!mio && !await confirmarLiberar()) return;
    try {
      if (mio) await datos.destachar(id, mid, mio.secreto);
      else await datos.liberar(id, llave, mid);
      disp.olvidarTachado(id, mid);
      marcas.delete(mid);
      avisar('Vuelve a estar libre.');
    } catch (e) { avisarError(e); }
    pintar();
  }

  alSalir(datos.observarLista(id, (l) => {
    lista = l;
    if (l && !admin) disp.recordarLista(id, { nombre: l.nombre });
    pintar();
  }));
  alSalir(datos.observarRegalos(id, (r) => { regalos = r; pintar(); }));
  if (esMia) { marcas = new Map(); return; } // ni siquiera se descarga lo tachado
  alSalir(datos.observarMarcas(id, (m) => { marcas = new Map(m.map((x) => [x.id, x])); pintar(); }));
}
