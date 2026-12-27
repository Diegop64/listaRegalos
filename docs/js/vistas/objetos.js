// Editor para explicar objetos de una foto: se toca uno y se le pone nombre o
// enlace. Es opcional: quien compra puede tachar cualquier sitio de la foto. Las posiciones van de 0 a 1 respecto a la foto.
import { h, idAleatorio, leerEnlace, avisar } from '../util.js';

const MAXIMO = 40;

export function editorObjetos(iniciales = []) {
  let objetos = []; // { id, x, y, nombre: <input>, enlace: <input> }

  const img = h('img', { alt: 'Foto elegida' });
  const capa = h('div');
  const cuadro = h('div', { class: 'editor-foto' }, img, capa);
  const lista = h('ol');
  const pista = h('p', { class: 'nota' }, 'Si quieres ponerle nombre o enlace a alguno, tócalo.');
  const nodo = h('div', { class: 'editor-objetos', hidden: true }, pista, cuadro, lista);

  // Intro pasa al campo siguiente en vez de guardar a medias.
  const alSiguiente = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const campos = [...lista.querySelectorAll('input:not([hidden])')];
    campos[campos.indexOf(e.target) + 1]?.focus();
  };

  function crear({ id, x, y, texto = '', enlace = '' }) {
    const nombre = h('input', { class: 'campo', maxlength: '200', placeholder: 'Qué es (opcional)', autocomplete: 'off', onkeydown: alSiguiente });
    const url = h('input', { class: 'campo', inputmode: 'url', maxlength: '4000', placeholder: 'Pega aquí el enlace', autocomplete: 'off', onkeydown: alSiguiente });
    nombre.value = texto;
    url.value = enlace;
    return { id, x, y, nombre, enlace: url, conEnlace: !!enlace };
  }

  function pintar() {
    capa.replaceChildren(...objetos.map((o, i) => h('span', { class: 'chincheta', 'aria-hidden': 'true', style: `left:${o.x * 100}%;top:${o.y * 100}%` }, String(i + 1))));
    lista.replaceChildren(...objetos.map((o, i) => {
      o.nombre.setAttribute('aria-label', `Nombre del regalo ${i + 1}`);
      o.enlace.setAttribute('aria-label', `Enlace del regalo ${i + 1}`);
      const poner = h('button', { type: 'button', class: 'enlace', 'aria-label': `Poner enlace al regalo ${i + 1}`, onclick: () => { o.conEnlace = true; mostrar(); o.enlace.focus(); } }, 'Poner enlace');
      const mostrar = () => { o.enlace.hidden = !o.conEnlace; poner.hidden = o.conEnlace; };
      mostrar();
      return h('li', {}, h('span', { class: 'numero', 'aria-hidden': 'true' }, String(i + 1)), o.nombre, o.enlace,
        h('div', { class: 'opciones' }, poner, h('button', { type: 'button', class: 'enlace', 'aria-label': `Quitar el número ${i + 1}`, onclick: () => { objetos = objetos.filter((q) => q !== o); pintar(); } }, 'Quitar número')));
    }));
  }

  img.addEventListener('click', (e) => {
    if (!cuadro.classList.contains('tocable')) return;
    if (objetos.length >= MAXIMO) { avisar(`Caben ${MAXIMO} regalos por foto. Sube otra para seguir.`); return; }
    const c = img.getBoundingClientRect();
    const dentro = (n) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;
    const o = crear({ id: idAleatorio(6), x: dentro((e.clientX - c.left) / c.width), y: dentro((e.clientY - c.top) / c.height) });
    objetos.push(o);
    pintar();
    // Sin llevar el cursor al nombre nuevo: la pantalla se queda donde está para seguir tocando.
  });

  objetos = iniciales.map(crear);
  pintar();

  return {
    nodo,
    ponerFoto(foto, varias) {
      if (img.getAttribute('src') !== foto) img.src = foto;
      cuadro.classList.toggle('tocable', varias);
      pista.hidden = lista.hidden = !varias;
      capa.hidden = !varias;
    },
    vaciar() { objetos = []; pintar(); },
    poner(lista) { objetos = lista.map(crear); pintar(); },
    // Devuelve los objetos listos para guardar, o null si hay un enlace mal escrito.
    leer() {
      const listos = [];
      for (const [i, o] of objetos.entries()) {
        const enlace = leerEnlace(o.enlace.value);
        if (enlace === null) {
          avisar(`El enlace del regalo ${i + 1} no parece correcto. Cópialo otra vez desde la tienda.`);
          o.enlace.focus();
          return null;
        }
        listos.push({ id: o.id, x: o.x, y: o.y, texto: o.nombre.value.trim(), enlace });
      }
      return listos;
    },
  };
}
