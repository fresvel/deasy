/*
 * «ACTIVAR PROCESO» DESDE EL ASISTENTE. Un solo camino, venga el asistente de donde venga.
 *
 * Había dos. Abierto desde el mapa, el organigrama o el editor de un proceso, el asistente mandaba
 * `{ status: "active" }` y, si el servidor lo rechazaba, lo decía en su propio aviso. Abierto desde
 * la tabla de configuraciones (`/admin/gestiones/procesos/process_definition_versions`) tomaba otro:
 * el guardado del editor de registros (`submitForm`). Ese camino escribe el rechazo en el aviso del
 * modal «Editar registro», que ahí no está abierto, y al volver el asistente se cerraba sin mirar
 * si había activado. Medido el 2026-12-08: 400 del servidor, la versión en borrador y ni un mensaje
 * en pantalla.
 *
 * Y mandaba el formulario del editor entero, que tras «Versionar» es el de la versión recién creada
 * con las fechas en blanco: el servidor lo rechazaba por «cambios no permitidos en un borrador»
 * aunque no hubiera nada que objetar a la activación. Activar es cambiar el estado, y es lo único
 * que se manda.
 *
 * Si falla: el mensaje del servidor en el aviso del asistente y en un toast, y el asistente sigue
 * abierto. Sólo se cierra —por `alActivar`— cuando la activación se hizo.
 */
export function useActivarDesdeElAsistente({
  definicion,
  comprobando,
  errorDelAsistente,
  adminSqlService,
  showFeedbackToast,
  alActivar
}) {
  const activar = async () => {
    const fila = definicion.value;
    if (!fila?.id) {
      return false;
    }
    comprobando.value = true;
    errorDelAsistente.value = "";
    try {
      const response = await adminSqlService.update(
        "process_definition_versions",
        { id: Number(fila.id) },
        { status: "active" }
      );
      const devuelto = response?.data && typeof response.data === "object" ? response.data : {};
      definicion.value = { ...fila, ...devuelto, status: "active" };
      showFeedbackToast({
        kind: "success",
        title: "Configuracion activada",
        message: devuelto.__notice || "La configuracion del proceso fue activada.",
        ...(devuelto.__notice ? { duration: 6200 } : {})
      });
      await alActivar();
      return true;
    } catch (error) {
      errorDelAsistente.value = error?.response?.data?.message || "No se pudo activar la configuracion.";
      showFeedbackToast({
        kind: "error",
        title: "No se pudo activar",
        message: errorDelAsistente.value
      });
      return false;
    } finally {
      comprobando.value = false;
    }
  };

  return { activar };
}
