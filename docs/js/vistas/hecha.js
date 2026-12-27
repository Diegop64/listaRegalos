// Lista terminada: un enlace para enviar y otro, solo de quien la crea, para gestionarla.
import { h, compartir, copiar, enlaceA } from '../util.js';
import { datos } from '../datos/index.js';
import * as disp from '../dispositivo.js';
import { cabecera } from './componentes.js';

export async function vista(pagina, [id], { vivo }) {
  const llave = disp.llaveDe(id);
  if (!llave) { location.replace(`#/l/${id}`); return; }
  const nombre = disp.nombreDe(id);
  const origen = await datos.origen();
  if (!vivo()) return;
  document.title = `Regalos para ${nombre}`;

  const paraEnviar = enlaceA(origen, `l/${id}`);
  const paraTi = enlaceA(origen, `editar/${id}/${llave}`);
  pagina.append(h('main', { class: 'hoja' }, cabecera(h('h1', {}, 'Lista terminada'), { volver: `#/editar/${id}` }),
    h('section', { class: 'paso' },
      h('p', {}, 'Envía este enlace a quien vaya a regalar.'),
      h('button', { class: 'boton', type: 'button', onclick: () => compartir(paraEnviar, `Regalos para ${nombre}`) }, 'Compartir lista')),
    h('section', { class: 'paso' },
      h('p', {}, 'Guarda este otro: es la única forma de volver a cambiar la lista. No se lo pases a nadie.'),
      h('button', { class: 'boton suave', type: 'button', onclick: () => copiar(paraTi) }, 'Copiar mi enlace'))));
}
