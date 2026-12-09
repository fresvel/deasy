// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { useDocumentCenter } from "./useDocumentCenter.js";

const fila = (over = {}) => ({
  document_id: 1,
  template_artifact_name: "Informe general",
  process_name: "Gestión Docente",
  unit_label: "Carrera de Sistemas",
  term_name: "2024-1",
  term_type_name: "Semestre",
  term_year: 2024,
  document_status: "Final",
  cierre: "terminado",
  cerrado_el: "2026-12-09T10:00:00.000Z",
  ...over
});

const montar = (documents = [], { userId = 3 } = {}) => {
  const fetchDocuments = vi.fn().mockResolvedValue({ documents });
  const centro = useDocumentCenter({ fetchDocuments, userId: ref(userId) });
  return { centro, fetchDocuments };
};

describe("useDocumentCenter", () => {
  describe("carga", () => {
    it("guarda los documentos que llegan", async () => {
      const { centro, fetchDocuments } = montar([fila(), fila({ document_id: 2 })]);
      await centro.load();
      expect(fetchDocuments).toHaveBeenCalledWith(3);
      expect(centro.items.value).toHaveLength(2);
      expect(centro.error.value).toBe("");
    });

    it("sin usuario no llama al backend", async () => {
      const { centro, fetchDocuments } = montar([], { userId: null });
      await centro.load();
      expect(fetchDocuments).not.toHaveBeenCalled();
    });

    it("una respuesta sin array no rompe: lista vacia", async () => {
      const fetchDocuments = vi.fn().mockResolvedValue({});
      const centro = useDocumentCenter({ fetchDocuments, userId: ref(3) });
      await centro.load();
      expect(centro.items.value).toEqual([]);
    });

    it("si falla, mensaje del backend y lista vacia", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const fetchDocuments = vi.fn().mockRejectedValue({ response: { data: { message: "Sin permiso" } } });
      const centro = useDocumentCenter({ fetchDocuments, userId: ref(3) });
      centro.items.value = [fila()];
      await centro.load();
      expect(centro.items.value).toEqual([]);
      expect(centro.error.value).toBe("Sin permiso");
      expect(centro.loading.value).toBe(false);
    });

    it("loading vuelve a false aunque reviente", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const fetchDocuments = vi.fn().mockRejectedValue(new Error("boom"));
      const centro = useDocumentCenter({ fetchDocuments, userId: ref(3) });
      await centro.load();
      expect(centro.loading.value).toBe(false);
    });
  });

  describe("filtros", () => {
    let centro;
    beforeEach(async () => {
      ({ centro } = montar([
        fila({ document_id: 1, process_name: "Gestión Docente", unit_label: "Sistemas", term_year: 2024 }),
        fila({ document_id: 2, process_name: "Titulación", unit_label: "Sistemas", term_year: 2025 }),
        fila({ document_id: 3, process_name: "Gestión Docente", unit_label: "Enfermería", term_year: 2024,
               template_artifact_name: "Acta de reunión" })
      ]));
      await centro.load();
    });

    it("sin filtros se ven todos", () => {
      expect(centro.filteredItems.value).toHaveLength(3);
    });

    it("la busqueda mira nombre, proceso, unidad y periodo", () => {
      centro.filters.value.query = "acta";
      expect(centro.filteredItems.value.map((i) => i.document_id)).toEqual([3]);
      centro.filters.value.query = "enfermer";
      expect(centro.filteredItems.value.map((i) => i.document_id)).toEqual([3]);
      centro.filters.value.query = "titulación";
      expect(centro.filteredItems.value.map((i) => i.document_id)).toEqual([2]);
    });

    it("la busqueda ignora mayusculas y espacios sobrantes", () => {
      centro.filters.value.query = "  ACTA  ";
      expect(centro.filteredItems.value).toHaveLength(1);
    });

    it("los filtros se acumulan", () => {
      centro.filters.value.process = "Gestión Docente";
      expect(centro.filteredItems.value).toHaveLength(2);
      centro.filters.value.unit = "Sistemas";
      expect(centro.filteredItems.value.map((i) => i.document_id)).toEqual([1]);
    });

    it("filtra por año", () => {
      centro.filters.value.year = 2025;
      expect(centro.filteredItems.value.map((i) => i.document_id)).toEqual([2]);
    });

    it("reset devuelve todo", () => {
      centro.filters.value.query = "acta";
      centro.filters.value.process = "Titulación";
      centro.resetFilters();
      expect(centro.filteredItems.value).toHaveLength(3);
    });
  });

  describe("opciones de los desplegables", () => {
    it("salen de los datos, sin repetir y ordenadas", async () => {
      const { centro } = montar([
        fila({ process_name: "Titulación", unit_label: "Sistemas" }),
        fila({ process_name: "Gestión Docente", unit_label: "Sistemas" }),
        fila({ process_name: "Gestión Docente", unit_label: "Enfermería" })
      ]);
      await centro.load();
      expect(centro.filterProcesses.value).toEqual(["Gestión Docente", "Titulación"]);
      expect(centro.filterUnits.value).toEqual(["Enfermería", "Sistemas"]);
    });

    it("los años van del mas reciente al mas antiguo", async () => {
      const { centro } = montar([fila({ term_year: 2023 }), fila({ term_year: 2025 }), fila({ term_year: 2024 })]);
      await centro.load();
      expect(centro.filterYears.value).toEqual(["2025", "2024", "2023"]);
    });

    it("los valores vacios no llegan al desplegable", async () => {
      const { centro } = montar([fila({ unit_label: "" }), fila({ unit_label: null }), fila({ unit_label: "Sistemas" })]);
      await centro.load();
      expect(centro.filterUnits.value).toEqual(["Sistemas"]);
    });
  });

  it("cada pantalla tiene su propio estado", () => {
    const a = montar([]).centro;
    const b = montar([]).centro;
    a.filters.value.query = "x";
    expect(b.filters.value.query).toBe("");
  });
  describe("pestañas: lo terminado y lo rechazado (D-57)", () => {
    const tres = () => montar([
      fila({ document_id: 1, process_name: "Gestión Docente" }),
      fila({ document_id: 2, process_name: "Titulación" }),
      fila({ document_id: 3, process_name: "Gestión Docente", cierre: "rechazado", document_status: "Observado" })
    ]);

    it("abre en «Terminados» y cada pestaña lleva su cifra", async () => {
      const { centro } = tres();
      await centro.load();
      expect(centro.cierre.value).toBe("terminado");
      expect(centro.filteredItems.value.map((f) => f.document_id)).toEqual([1, 2]);
      expect(centro.pestanas.value.map((p) => [p.clave, p.titulo, p.cifra])).toEqual([
        ["terminado", "Terminados", 2],
        ["rechazado", "Rechazados", 1]
      ]);
    });

    it("«Rechazados» deja sólo lo rechazado; una clave que no conoce no cambia nada", async () => {
      const { centro } = tres();
      await centro.load();
      centro.elegirCierre("rechazado");
      expect(centro.filteredItems.value.map((f) => f.document_id)).toEqual([3]);
      centro.elegirCierre("pendiente");
      expect(centro.cierre.value).toBe("rechazado");
    });

    it("las cifras siguen a los filtros", async () => {
      const { centro } = tres();
      await centro.load();
      centro.filters.value.process = "Titulación";
      expect(centro.pestanas.value.map((p) => p.cifra)).toEqual([1, 0]);
    });

    it("si sólo hay rechazados, abre en «Rechazados»", async () => {
      const { centro } = montar([fila({ document_id: 7, cierre: "rechazado" })]);
      await centro.load();
      expect(centro.cierre.value).toBe("rechazado");
      expect(centro.filteredItems.value.map((f) => f.document_id)).toEqual([7]);
    });

    it("ya no hay filtro «Pendiente»", () => {
      expect(montar([]).centro.filters.value).not.toHaveProperty("pending");
    });
  });
});
