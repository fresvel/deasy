import { describe, expect, it } from "vitest";
import { formularioDelLote } from "./useLoteDeFirma.js";

const firma = { certificateId: 7, password: "clave", stampText: "  Ana Pérez ", allowUntrusted: true };
const doc = (id, metadata = {}) => ({ id, name: `${id}.pdf`, relativePath: `carpeta/${id}.pdf`, file: new File(["%PDF"], `${id}.pdf`), metadata });

describe("formularioDelLote", () => {
  it("por documento: un campo por documento, en enteros, y los datos del certificado", () => {
    const lote = {
      mode: "per-document",
      documents: [doc("a", { turnoId: "3" })],
      documentFields: [{ id: "a", name: "a.pdf", fields: [{ page: 2, x1: 10.6, y1: 20.4 }] }]
    };
    const f = formularioDelLote(lote, firma);
    expect(f.getAll("pdf")).toHaveLength(1);
    expect(f.get("certificate_id")).toBe("7");
    expect(f.get("stampText")).toBe("Ana Pérez");
    expect(f.get("sign_mode")).toBe("coordinates");
    expect(JSON.parse(f.get("document_fields"))).toEqual([{ id: "a", name: "a.pdf", fields: [{ page: 2, x: 11, y: 20 }] }]);
    expect(JSON.parse(f.get("document_contexts"))[0].metadata.turnoId).toBe(3);
    expect(f.get("allow_untrusted_signer")).toBe("true");
    expect(f.has("token")).toBe(false);
  });

  it("misma ubicación: los campos compartidos con su referencia de página", () => {
    const lote = {
      mode: "shared-coordinates",
      documents: [doc("a"), doc("b")],
      sharedFields: [{ page: 5, pageReference: "end", pageValue: 5, pageOffset: 0, x1: 1, y1: 2 }]
    };
    const f = formularioDelLote(lote, firma);
    expect(f.getAll("pdf")).toHaveLength(2);
    expect(JSON.parse(f.get("fields"))).toEqual([{ page: 5, pageReference: "end", pageValue: 5, pageOffset: 0, x: 1, y: 2 }]);
    expect(f.has("document_fields")).toBe(false);
  });

  it("por token: manda el marcador explícito", () => {
    const f = formularioDelLote({ mode: "token", documents: [doc("a")] }, firma, "!-FIRMAdemo3-!");
    expect(f.get("sign_mode")).toBe("token");
    expect(f.get("token")).toBe("!-FIRMAdemo3-!");
  });
});
