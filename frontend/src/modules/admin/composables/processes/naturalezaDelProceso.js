/* UN TIPO DE PERIODO SÓLO CABE EN UN PROCESO PERIÓDICO (D-58, frente 39). Lo permanente lo declara el
   proceso al crearse (`processes.ciclo`) y no corre por periodos; lo impone la base
   (`trg_periodos_solo_periodico`). Hasta F39 era el tipo sentinela PERM y aquí se deducía de los tipos
   que la versión ya tenía. El asistente no ofrece ningún tipo a un permanente y dice por qué. */
export const MOTIVO_PERMANENTE = 'El proceso es permanente: no corre por periodos y no admite un tipo de periodo.';

/** El motivo por el que no cabe un tipo de periodo, o '' si cabe. */
export const motivoDeRechazo = (permanente) => (permanente ? MOTIVO_PERMANENTE : '');
