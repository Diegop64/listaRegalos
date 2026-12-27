import { h, conEnlaces, sinEnlaces, esFoto, comprimirFoto, avisar, avisarError, leerEnlace, tienda } from '../util.js';
import { icono } from '../iconos.js';
import { editorObjetos } from './objetos.js';

// Lo primero de cada pantalla: volver si hace falta, el título y, a su derecha, una acción.
export const cabecera = (titulo, { volver, accion } = {}) => h('header', { class: 'cabecera' },
  volver && h('a', { class: 'boton-icono volver', href: volver, 'aria-label': 'Volver', title: 'Volver' }, icono('volver')), titulo, accion);

// Aspa de rotulador que cruza la foto de un regalo tachado.
export function aspa() {
  const caja = h('span', { class: 'aspa', 'aria-hidden': 'true' });
  const lineas = '<path d="M9 13C31 32 60 63 92 87"/><path d="M90 9C68 34 34 62 10 91"/>'; // trazo a pulso
  caja.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><g class="borde">${lineas}</g><g>${lineas}</g></svg>`; // dibujo fijo de la app
  return caja;
}

export const texto = (r) => h('p', { class: 'texto' }, h('span', {}, r.texto ? conEnlaces(r.texto) : r.foto ? 'Lo de la foto' : 'Lo del enlace'));

// Mantiene una lista en pantalla rehaciendo solo las filas que cambian.
export function filas(ul, crear, huellaDe = JSON.stringify) {
  const vivas = new Map();
  return (lista) => {
    const ids = new Set(lista.map((r) => r.id));
    for (const [id, f] of vivas) if (!ids.has(id)) { f.nodo.remove(); vivas.delete(id); }
    lista.forEach((r, i) => {
      const huella = huellaDe(r);
      let f = vivas.get(r.id);
      if (!f || f.huella !== huella) {
        const nodo = crear(r);
        f?.nodo.replaceWith(nodo);
        f = { nodo, huella };
        vivas.set(r.id, f);
      }
      if (ul.children[i] !== f.nodo) ul.insertBefore(f.nodo, ul.children[i] ?? null);
    });
    return vivas;
  };
}

// Caja para apuntar un regalo: texto, foto, enlace o todo junto.
// guardar({ texto, foto, enlace, varios, objetos }) devuelve una promesa; si da false, no se cierra.
// conVarios permite marcar que en una foto hay más de un regalo.
export function compositor({ etiqueta, ejemplo, boton, inicial, guardar, cancelar, quitar, conVarios }) {
  let fotoActual = inicial?.foto ?? '';
  let archivoActual = null;
  let ocupado = false;

  const area = h('textarea', { class: 'campo', rows: '1', maxlength: '1000', placeholder: ejemplo, 'aria-label': etiqueta });
  area.value = inicial?.texto ?? '';
  const enlace = h('input', { class: 'campo', inputmode: 'url', maxlength: '4000', placeholder: 'Pega aquí el enlace', 'aria-label': 'Enlace de la tienda', autocomplete: 'off' });
  enlace.value = inicial?.enlace ?? '';
  // El enlace es opcional: el campo solo aparece si se pide.
  const pedirEnlace = h('button', { class: 'boton-icono', type: 'button', 'aria-label': 'Poner enlace', title: 'Poner enlace', onclick: () => { mostrarEnlace(true); enlace.focus(); } }, icono('enlace'));
  const mostrarEnlace = (si) => { enlace.hidden = !si; pedirEnlace.hidden = si; };
  mostrarEnlace(!!enlace.value);
  const objetos = editorObjetos(inicial?.objetos);
  const archivo = h('input', { type: 'file', accept: 'image/*', multiple: !inicial, class: 'oculto', tabindex: '-1', 'aria-hidden': 'true' });
  const varias = h('input', { type: 'checkbox', checked: !!inicial?.varios });
  const casilla = h('label', { class: 'casilla' }, varias, h('span', {}, 'Hay varios regalos en la foto'));
  const previa = h('div', { class: 'previa' });
  const enviar = h('button', { class: 'boton', type: 'submit' }, boton);
  const pedirFoto = h('button', { class: 'boton-icono', type: 'button', onclick: () => archivo.click() }, icono('foto'));

  const crecer = () => { area.style.height = 'auto'; area.style.height = `${area.scrollHeight + 4}px`; };
  const ponerFoto = (foto, fichero = null) => {
    fotoActual = foto; archivoActual = fichero;
    objetos.vaciar(); // los números señalaban sitios de la foto anterior
    if (!foto) varias.checked = false;
    pintarFoto();
  };
  const pintarFoto = () => {
    const numerar = conVarios && fotoActual;
    previa.replaceChildren(...(fotoActual ? [
      !numerar && h('img', { src: fotoActual, alt: 'Foto elegida' }),
      h('button', { type: 'button', class: 'enlace', onclick: () => ponerFoto('') }, 'Quitar foto'),
    ].filter(Boolean) : []));
    objetos.nodo.hidden = !numerar;
    if (numerar) objetos.ponerFoto(fotoActual, varias.checked);
    casilla.hidden = !numerar; // no se esconde al señalar objetos: movería la foto bajo el dedo
    pedirFoto.title = fotoActual ? 'Cambiar foto' : 'Poner foto';
    pedirFoto.setAttribute('aria-label', pedirFoto.title);
  };

  function rellenar(que, numerados) {
    area.value = que.texto; enlace.value = que.enlace;
    mostrarEnlace(!!que.enlace);
    ponerFoto(que.foto, que.fichero);
    varias.checked = que.varias;
    objetos.poner(numerados);
    pintarFoto(); crecer();
  }

  async function trabajar(fn) {
    if (ocupado) return;
    ocupado = true;
    enviar.disabled = pedirFoto.disabled = true;
    try { await fn(); } catch (e) { avisarError(e); } finally {
      ocupado = false;
      enviar.disabled = pedirFoto.disabled = false;
    }
  }

  const usarFotos = (lista) => trabajar(async () => {
    const fotos = [...lista].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
    if (fotos.length === 1 || inicial) {
      if (fotos[0]) { ponerFoto(await comprimirFoto(fotos[0]), fotos[0]); area.focus(); }
      return;
    }
    // Varias fotos de golpe: cada una es un regalo.
    let hechas = 0;
    for (const f of fotos) {
      avisar(`Añadiendo foto ${hechas + 1} de ${fotos.length}…`);
      await guardar({ texto: '', foto: await comprimirFoto(f), enlace: '', varios: false, objetos: [] });
      hechas++;
    }
    if (hechas) avisar(`${hechas} fotos añadidas.`);
  });

  archivo.addEventListener('change', async () => { await usarFotos(archivo.files); archivo.value = ''; });
  varias.addEventListener('change', pintarFoto);
  area.addEventListener('input', crecer);
  area.addEventListener('paste', (e) => {
    if (e.clipboardData.files.length) { e.preventDefault(); usarFotos(e.clipboardData.files); }
  });
  area.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); forma.requestSubmit(); }
    if (e.key === 'Escape') cancelar?.();
  });

  const forma = h('form', {
    class: 'compositor',
    onsubmit: (e) => {
      e.preventDefault();
      let t = area.value.trim();
      let url = leerEnlace(enlace.value);
      if (url === null) { avisar('Ese enlace no parece correcto. Cópialo otra vez desde la tienda.'); enlace.focus(); return; }
      // Si arriba solo se ha pegado una dirección, es el enlace.
      if (!url && /^https?:\/\/\S+$/i.test(t) && leerEnlace(t)) { url = leerEnlace(t); t = ''; }
      if (!t && !fotoActual && !url) { avisar('Escribe algo, pon una foto o pega un enlace.'); area.focus(); return; }
      const hayVarios = !!conVarios && !!fotoActual && varias.checked;
      const lista = hayVarios ? objetos.leer() : [];
      if (!lista) return; // el editor ya ha dicho qué enlace está mal
      if (ocupado) return; // aún se está preparando la foto
      const envio = { foto: fotoActual, fichero: archivoActual, varias: varias.checked, texto: area.value, enlace: enlace.value };
      const enviarlo = async () => guardar({
        texto: t, enlace: url, varios: hayVarios, objetos: lista,
        // Con varios regalos la foto se guarda más grande, para que se lea bien.
        foto: hayVarios && envio.fichero ? await comprimirFoto(envio.fichero, true) : envio.foto,
      });
      if (inicial) { trabajar(enviarlo); return; }
      // El hueco queda libre ya, para poder apuntar otro mientras este se guarda.
      rellenar({ texto: '', enlace: '', foto: '', fichero: null, varias: false }, []);
      area.focus();
      enviarlo().catch((e) => {
        avisarError(e);
        if (!area.value && !fotoActual) rellenar(envio, lista); // no se pierde lo escrito
      });
    },
  }, area, enlace, casilla, objetos.nodo, previa, h('div', { class: 'herramientas' }, pedirFoto, pedirEnlace,
    cancelar && h('button', { class: 'enlace', type: 'button', onclick: cancelar }, 'Cancelar'), enviar),
  quitar && h('button', { class: 'enlace rojo', type: 'button', onclick: quitar }, 'Quitar de la lista'), archivo);

  pintarFoto();
  if (inicial) requestAnimationFrame(() => { crecer(); area.focus(); });
  return forma;
}

// Fila de una lista propia o de las ideas privadas: tocarla abre la edición.
export function filaEditable(r, { guardar, quitar, conVarios }) {
  const li = h('li');
  const { limpio, enlaces } = sinEnlaces(r.texto);
  const detalle = [
    r.enlace || enlaces[0] ? tienda(r.enlace || enlaces[0]) : '',
    r.objetos?.map((o) => o.texto).filter(Boolean).join(', '),
  ].filter(Boolean).join(', ');
  const nombre = limpio || (r.varios ? 'Varios regalos' : r.foto ? 'Foto' : 'Regalo');
  const ver = () => {
    li.className = r.foto ? 'fila con-foto' : 'fila';
    li.replaceChildren(h('button', { type: 'button', class: 'abrir', onclick: editar },
      esFoto(r.foto) && h('span', { class: 'imagen' }, h('img', { src: r.foto, alt: '' })),
      h('span', { class: 'cuerpo' }, h('span', { class: 'leido' }, 'Editar: '), h('span', { class: 'texto' }, nombre), detalle && h('span', { class: 'detalle' }, detalle)),
      icono('editar')));
  };
  const editar = () => {
    li.className = 'fila editando';
    li.replaceChildren(compositor({
      etiqueta: 'Editar regalo', boton: 'Guardar', inicial: r, cancelar: ver, conVarios, quitar: () => quitar(r),
      guardar: async (cambios) => { if (await guardar({ ...r, ...cambios }) !== false) ver(); },
    }));
  };
  ver();
  return li;
}
