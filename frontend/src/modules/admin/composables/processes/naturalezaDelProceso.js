/* PERMANENTE O PERIÓDICO, NUNCA LAS DOS (D-47, F25.P10.T5). Lo impone la base
   (`trg_permanente_o_periodico`); aquí el asistente lo ofrece como elección exclusiva: con los tipos
   que la versión ya tiene, sólo sugiere los compatibles, y dice por qué rechaza uno que no lo es. */
export const CODIGO_PERMANENTE = 'PERM';

/** 'permanente', 'periodico' o null (todavía sin tipos), según los códigos que ya tiene. */
export const naturalezaDe = (codigos = []) => {
  const lista = codigos.filter(Boolean).map(String);
  if (!lista.length) return null;
  return lista.includes(CODIGO_PERMANENTE) ? 'permanente' : 'periodico';
};

/** El motivo por el que ese tipo no cabe, o '' si cabe. */
export const motivoDeRechazo = (naturaleza, codigo) => {
  if (!naturaleza || !codigo) return '';
  const esPermanente = String(codigo) === CODIGO_PERMANENTE;
  if (naturaleza === 'permanente' && !esPermanente) return 'El proceso es permanente: no admite un tipo de periodo periódico.';
  if (naturaleza === 'periodico' && esPermanente) return 'El proceso es periódico: no puede ser también permanente.';
  return '';
};
