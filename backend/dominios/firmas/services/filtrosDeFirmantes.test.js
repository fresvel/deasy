import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { leerTipoDeUnidad } from "./filtrosDeFirmantes.js";

describe("leerTipoDeUnidad", () => {
  it("acepta un entero positivo, también como texto de la query", () => {
    assert.equal(leerTipoDeUnidad("7"), 7);
    assert.equal(leerTipoDeUnidad(3), 3);
  });

  for (const malo of [undefined, "", "0", "-1", "1.5", "abc", null]) {
    it(`rechaza ${JSON.stringify(malo)} con 400`, () => {
      assert.throws(() => leerTipoDeUnidad(malo), (error) => error.statusCode === 400);
    });
  }
});
