import { h, avisarError } from '../util.js';
import { datos, modoLocal } from '../datos/index.js';
import { recordarLista } from '../dispositivo.js';

export function vista(pagina) {
  document.title = 'Listas de regalos';
  const nombre = h('input', { class: 'campo', id: 'nombre', maxlength: '60', required: true, placeholder: 'Marta', autocomplete: 'given-name' });
  const botones = [h('button', { class: 'boton', value: 'mia' }, 'Crear mi lista'), h('button', { class: 'boton suave', value: 'otra' }, 'Es para otra persona')];
  const forma = h('form', {
    class: 'crear',
    onsubmit: async (e) => {
      e.preventDefault();
      const n = nombre.value.trim();
      if (!n) return;
      const sorpresa = e.submitter?.value !== 'otra';
      botones.forEach((b) => { b.disabled = true; });
      try {
        const { id, llave } = await datos.crearLista(n, sorpresa);
        recordarLista(id, { nombre: n, llave });
        location.hash = `/editar/${id}`;
      } catch (err) { avisarError(err); botones.forEach((b) => { b.disabled = false; }); }
    },
  }, h('label', { for: 'nombre' }, '¿Para quién?'), nombre, h('div', { class: 'botonera' }, botones));

  pagina.append(h('main', { class: 'hoja' },
    h('h1', {}, 'Haz tu lista de regalos'),
    h('p', {}, 'Pasa el enlace y cada uno tacha lo que compra, sin que se sepa quién.'),
    forma,
    h('footer', { class: 'pie' }, h('a', { class: 'enlace', href: '#/privado' }, 'Área privada'),
      modoLocal && h('span', { class: 'nota' }, 'Modo local, solo en tu wifi'))));
}
