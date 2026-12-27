// Punto único de acceso a los datos. Las pantallas no saben si detrás hay
// Firestore o el archivo bbdd.json: los dos archivos exponen las mismas funciones.
import { firebaseConfig } from '../config.js';

export const modoLocal = !firebaseConfig.apiKey;
export const datos = modoLocal ? await import('./json.js') : await import('./firestore.js');
