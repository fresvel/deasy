import test from "node:test";
import assert from "node:assert/strict";
import ChatConversationService from "./ChatConversationService.js";

const titulo = (datos) => new ChatConversationService().buildProcessThreadTitle(datos);

test("el hilo de un proceso se titula con su nombre y su unidad", () => {
  assert.equal(
    titulo({ processName: "Informe de gestión docente", scopeUnitLabel: "Carrera de TI" }),
    "Informe de gestión docente · Carrera de TI"
  );
  assert.equal(titulo({}), "Chat del proceso");
});

// F36.P10.T6: el hilo del proceso que aloja los encargos libres dice «Encargo libre», como la
// tarjeta, y no el nombre de ese proceso.
test("el hilo de los encargos libres se titula «Encargo libre», no con el nombre del proceso", () => {
  assert.equal(
    titulo({ processName: "Proceso por defecto", scopeUnitLabel: "Carrera de TI", encargoLibre: true }),
    "Encargo libre · Carrera de TI"
  );
  assert.equal(titulo({ processName: "Proceso por defecto", encargoLibre: true }), "Encargo libre");
});
