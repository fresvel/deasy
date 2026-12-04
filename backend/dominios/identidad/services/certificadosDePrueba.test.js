import { test } from "node:test";
import assert from "node:assert/strict";
import { emitirCertificadosDePrueba, sujetoDelCertificado } from "./certificadosDePrueba.js";

test("el sujeto lleva nombre, correo y cedula, sin caracteres que rompan el DN de openssl", () => {
  const sujeto = sujetoDelCertificado({
    id: 7, first_name: "Ana/Maria", last_name: "Pérez, Ruiz", email: "ana@domain.com", cedula: "1122334459"
  });
  assert.equal(
    sujeto,
    "/C=EC/O=DEASY/OU=DEASY DEMO/CN=Ana Maria Pérez  Ruiz/emailAddress=ana@domain.com/serialNumber=1122334459"
  );
});

test("sin nombre ni correo, el sujeto cae en el id de la persona", () => {
  assert.match(sujetoDelCertificado({ id: 9 }), /CN=Persona 9\/emailAddress=demo\.9@domain\.com\/serialNumber=9$/);
});

test("sin personas que atender no se emite nada y se pide la lista sin reemitir", async () => {
  const pedidas = [];
  const repositorio = {
    listarParaCertificadoDePrueba: async (opciones) => { pedidas.push(opciones); return []; }
  };
  const r = await emitirCertificadosDePrueba({ repositorio });
  assert.deepEqual(r, { personas: [], emitidos: [], fallidos: [] });
  assert.deepEqual(pedidas, [{ todas: false, persona: null }]);
});
