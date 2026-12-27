// Dibujos de los botones. Son fijos de la app; el nombre lo pone aria-label.
const DIBUJOS = {
  volver: '<path d="M15 5l-7 7 7 7"/>',
  foto: '<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.4"/>',
  enlace: '<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.3 1.3M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.3-1.3"/>',
  editar: '<path d="M5 19l1-4L16 5l3 3L9 18z"/>',
  quitar: '<path d="M6 6l12 12M18 6L6 18"/>',
  ver: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="M15 15l5 5"/>',
  lista: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  cuadricula: '<path d="M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z"/>',
};

export function icono(nombre) {
  const caja = document.createElement('span');
  caja.className = 'icono';
  caja.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${DIBUJOS[nombre]}</svg>`;
  return caja;
}
