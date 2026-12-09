import { describe, expect, it } from "vitest";
import { buildDeliverableSubject } from "./deliverableSubject.js";

describe("buildDeliverableSubject", () => {
  describe("las tres formas en que llega un entregable", () => {
    it("plano y en snake_case", () => {
      const s = buildDeliverableSubject({ id: 7, task_id: 3, process_definition_id: 2, document_id: 20 });
      expect(s).toMatchObject({ id: 7, itemId: 7, taskId: 3, processDefinitionId: 2 });
    });

    it("plano y en camelCase", () => {
      const s = buildDeliverableSubject({ itemId: 7, taskId: 3, processDefinitionId: 2 });
      expect(s).toMatchObject({ itemId: 7, taskId: 3, processDefinitionId: 2 });
    });

    it("envuelto en `document`", () => {
      const s = buildDeliverableSubject({ document: { task_item_id: 7, document_id: 20, document_version: "0.1" } });
      expect(s).toMatchObject({ itemId: 7, documentId: 20, documentVersion: "0.1" });
    });

    it("lo de fuera gana a lo de dentro de `document`", () => {
      const s = buildDeliverableSubject({ id: 99, document: { task_item_id: 7 } });
      expect(s.itemId).toBe(99);
    });
  });

  describe("ficheros", () => {
    it("el fichero final manda sobre el de trabajo", () => {
      const s = buildDeliverableSubject({ working_file_path: "a/w.pdf", final_file_path: "a/f.pdf" });
      expect(s.preloadFilePath).toBe("a/f.pdf");
      expect(s.workingFilePath).toBe("a/w.pdf");
      expect(s.finalFilePath).toBe("a/f.pdf");
    });

    it("sin final se usa el de trabajo", () => {
      expect(buildDeliverableSubject({ working_file_path: "a/w.pdf" }).preloadFilePath).toBe("a/w.pdf");
    });

    it("preloadPdfPath solo apunta a PDF: un .docx no cuenta", () => {
      const s = buildDeliverableSubject({ working_file_path: "a/informe.docx" });
      expect(s.preloadFilePath).toBe("a/informe.docx");
      expect(s.preloadPdfPath).toBe("");
    });

    it("si el final no es PDF pero el de trabajo si, previsualiza el de trabajo", () => {
      const s = buildDeliverableSubject({ working_file_path: "a/w.pdf", final_file_path: "a/f.docx" });
      expect(s.preloadFilePath).toBe("a/f.docx");
      expect(s.preloadPdfPath).toBe("a/w.pdf");
    });

    it("sin ficheros, cadenas vacias y no null", () => {
      const s = buildDeliverableSubject({});
      expect(s.preloadFilePath).toBe("");
      expect(s.preloadPdfPath).toBe("");
    });
  });

  describe("el proceso y la unidad son los que el payload trae", () => {
    it("processId sale del payload, o de su workflow", () => {
      expect(buildDeliverableSubject({ process_id: 7 }).processId).toBe(7);
      expect(buildDeliverableSubject({ workflow: { process_id: 9 } }).processId).toBe(9);
    });

    it("scopeUnitId sale del payload", () => {
      expect(buildDeliverableSubject({ scope_unit_id: 3 }).scopeUnitId).toBe(3);
    });

    it("lo que no trae queda en null: no hay respaldo que lo rellene con el de otro entregable", () => {
      // Hubo un segundo parametro de respaldos, que HomeView llenaba con el primer panel cargado
      // (F36.P1.T2, F36.P6.T9). Pasarlo ya no hace nada.
      const s = buildDeliverableSubject({ id: 1 }, { processId: 42, scopeUnitId: 5 });
      expect(s.processId).toBeNull();
      expect(s.scopeUnitId).toBeNull();
    });
  });

  describe("titulo", () => {
    it("usa el nombre del entregable", () => {
      expect(buildDeliverableSubject({ template_artifact_name: "Informe general" }).title).toBe("Informe general");
    });

    it("`title` gana al nombre del artefacto", () => {
      expect(buildDeliverableSubject({ title: "A", template_artifact_name: "B" }).title).toBe("A");
    });

    it("sin nada usable, un titulo con el id", () => {
      expect(buildDeliverableSubject({ id: 12 }).title).toBe("Entregable #12");
    });

    it("sin id siquiera, el marcador 's/n'", () => {
      expect(buildDeliverableSubject({}).title).toBe("Entregable #s/n");
    });
  });

  describe("robustez", () => {
    it("sin argumentos no revienta", () => {
      expect(() => buildDeliverableSubject()).not.toThrow();
    });

    it("actions y workflow siempre son objetos, nunca undefined", () => {
      // Los predicados del flujo hacen subject.actions?.can_* : si esto fuera undefined, romperia.
      const s = buildDeliverableSubject({});
      expect(s.actions).toEqual({});
      expect(s.workflow).toEqual({});
    });

    it("los contadores caen a 0, no a null", () => {
      const s = buildDeliverableSubject({});
      expect(s.pendingFillCount).toBe(0);
      expect(s.pendingSignatureCount).toBe(0);
    });
  });

  it("no da como plazo los extremos del periodo Permanente (F25.P9.T27)", () => {
    const subject = buildDeliverableSubject({ item_start_date: "1900-01-01", item_end_date: "9999-12-31", task_end_date: "2026-12-20" });
    expect(subject.itemStartDate).toBeNull();
    expect(subject.itemEndDate).toBeNull();
    // La fecha de la tarea no es el plazo del entregable (D-52, F36.P5.T13): el sujeto no la lleva.
    expect(subject).not.toHaveProperty("taskEndDate");
  });
});

// F36.P5.T3: el detalle ofrecía «Encargar» también abierto desde una bandeja, porque preguntaba por
// `subject.bandeja` y el sujeto no la traía.
describe("buildDeliverableSubject · la bandeja", () => {
  it("lleva la bandeja que manda el servidor, o null si es del tablero", () => {
    expect(buildDeliverableSubject({ id: 1, bandeja: "encargo" }).bandeja).toBe("encargo");
    expect(buildDeliverableSubject({ id: 1, bandeja: null }).bandeja).toBeNull();
    expect(buildDeliverableSubject({ id: 1 }).bandeja).toBeNull();
  });
});
