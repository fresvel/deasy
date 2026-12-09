// «ENCARGO LIBRE» EN UN SOLO SITIO (D-55, F36.P10.T6).
//
// Los encargos libres viven en un proceso que sólo existe para alojarlos, y su nombre («Proceso por
// defecto») no le dice nada a nadie. Toda pantalla que nombra el proceso de algo dice «Encargo
// libre» si es de ese proceso. Cuál es lo marca el SERVIDOR, nunca el cliente por nombre o slug:
//
//   · `encargo_origen === 'libre'`  — los entregables del panel (`destinoDelEntregable`);
//   · `encargo_libre === true`      — las filas del centro documental, de la lista de firmas y de
//                                     «Mis plantillas» (`esDelProcesoDeEncargos`).
//
// Un encargo que sale de una TAREA de otro proceso no es libre (`encargo_origen: 'tarea'`, y su
// `process_id` es el de ese proceso): sigue nombrando su proceso.
//
// Antes de esto la cadena estaba escrita en tres sitios y la marca se leía en dos; el centro
// documental, la lista de firmas y el título del chat no la leían y decían «Proceso por defecto».

export const ENCARGO_LIBRE = 'Encargo libre';

export const esEncargoLibre = (fila) => fila?.encargo_libre === true || fila?.encargo_origen === 'libre';

/** El proceso como se lee: «Encargo libre» si lo es; si no, el nombre que se le pase (por
    defecto `process_name`). */
export const procesoQueSeLee = (fila, nombre = fila?.process_name) =>
  (esEncargoLibre(fila) ? ENCARGO_LIBRE : nombre || '');
