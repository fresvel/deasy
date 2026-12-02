import { computed, ref, watch } from "vue";
import { adminSqlService } from "@/modules/admin/services/AdminSqlService";

// LOS DOS AVISOS DEL CAMPO «Sucede a la línea» (F25.P1.T12, decisión D-27).
//
// Una línea dice de qué línea viene. La base deja, A PROPÓSITO, dos cosas que conviene ver antes de
// guardar: que la anterior ya tenga otra sucesora —la obligación se parte en dos— y que la anterior
// sea de otro proceso —la obligación cambia de proceso—. Las dos son reales y ninguna se bloquea;
// lo que no debe pasar es que ocurran sin que quien las escribe se entere.
//
// La función que redacta es pura y va aparte, para probarla sin red.
const soloFecha = (valor) => (valor ? String(valor).slice(0, 10) : "");
const fechaLegible = (iso) => {
  const [anio, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${anio}`;
};

export const redactarAvisosDeLinaje = ({ anterior, sucesoras = [], idPropio = null, processId = null, effectiveFrom = null, nombreDeProceso = () => "" } = {}) => {
  if (!anterior) {
    return [];
  }
  const avisos = [];
  const otras = sucesoras.filter((linea) => Number(linea?.id) !== Number(idPropio));
  if (otras.length) {
    const nombres = otras.map((linea) => `«${linea.nombre}»`).join(", ");
    avisos.push(
      otras.length === 1
        ? `«${anterior.nombre}» ya tiene una sucesora: ${nombres}. Si la obligación se parte en dos, continúa.`
        : `«${anterior.nombre}» ya tiene ${otras.length} sucesoras: ${nombres}. Si la obligación se parte otra vez, continúa.`
    );
  }
  if (processId && anterior.process_id && Number(anterior.process_id) !== Number(processId)) {
    const proceso = nombreDeProceso(anterior.process_id) || `el proceso ${anterior.process_id}`;
    avisos.push(`«${anterior.nombre}» es de otro proceso: ${proceso}. Si la obligación cambia de proceso, continúa.`);
  }
  // El tercero: esta línea empieza antes de que la anterior termine, y esos días rigen las dos.
  const finDeLaAnterior = soloFecha(anterior.effective_to);
  const inicioPropio = soloFecha(effectiveFrom);
  if (finDeLaAnterior && inicioPropio && inicioPropio < finDeLaAnterior) {
    avisos.push(
      `«${anterior.nombre}» rige hasta el ${fechaLegible(finDeLaAnterior)} y esta línea empieza el ${fechaLegible(inicioPropio)}: esos días rigen las dos y el documento se debe dos veces. Si el traspaso lleva unos días de convivencia, continúa.`
    );
  }
  return avisos;
};

const filas = (respuesta) => (Array.isArray(respuesta?.data) ? respuesta.data : (respuesta?.data?.rows ?? respuesta?.data?.data ?? []));

export function useAvisosDeLinaje({ table, formData, selectedRow }) {
  const esLineas = computed(() => table.value?.table === "lineas");
  const procesos = ref(new Map());
  const anterior = ref(null);
  const sucesoras = ref([]);

  const nombreDeProceso = (id) => procesos.value.get(Number(id)) || "";

  // Los nombres de los procesos, una vez por formulario de líneas: los usan el aviso y el buscador.
  watch(esLineas, async (activo) => {
    if (!activo || procesos.value.size) {
      return;
    }
    try {
      const respuesta = await adminSqlService.list("processes", { limit: 500, orderBy: "name", order: "asc" });
      procesos.value = new Map(filas(respuesta).map((p) => [Number(p.id), p.name]));
    } catch {
      // Sin nombres, el aviso nombra el proceso por su número.
    }
  }, { immediate: true });

  // Un contador descarta la respuesta de una elección anterior que llegue tarde.
  //
  // SE VUELVE A PREGUNTAR TAMBIÉN AL CAMBIAR DE FILA, aunque la línea anterior sea la misma. Medido
  // en pantalla: tras crear una sucesora de la línea 5 y abrir para editar otra sucesora de la 5, el
  // valor del campo no cambia (5 → 5), el observador no saltaba y el aviso se calculaba con las
  // sucesoras de antes de guardar.
  let turno = 0;
  watch(
    () => [esLineas.value ? Number(formData.value?.linea_anterior_id) || null : null, selectedRow.value?.id ?? null],
    async ([idAnterior]) => {
      const mio = ++turno;
      anterior.value = null;
      sucesoras.value = [];
      if (!idAnterior) {
        return;
      }
      try {
        const [laAnterior, lasSucesoras] = await Promise.all([
          adminSqlService.list("lineas", { filter_id: idAnterior, limit: 1 }),
          adminSqlService.list("lineas", { filter_linea_anterior_id: idAnterior, limit: 50 })
        ]);
        if (mio !== turno) {
          return;
        }
        anterior.value = filas(laAnterior)[0] || null;
        sucesoras.value = filas(lasSucesoras);
      } catch {
        // Si no se puede consultar no hay aviso: la base sigue siendo la que decide.
      }
    },
    { immediate: true }
  );

  const avisosDeCampo = computed(() => {
    if (!esLineas.value) {
      return {};
    }
    const avisos = redactarAvisosDeLinaje({
      anterior: anterior.value,
      sucesoras: sucesoras.value,
      idPropio: selectedRow.value?.id ?? null,
      processId: formData.value?.process_id,
      effectiveFrom: formData.value?.effective_from,
      nombreDeProceso
    });
    return avisos.length ? { linea_anterior_id: avisos } : {};
  });

  // Lo que el buscador de líneas enseña junto a cada nombre, para no elegir a ciegas.
  const sublabelDeLinea = (row) => nombreDeProceso(row?.process_id);

  return { avisosDeCampo, sublabelDeLinea };
}
