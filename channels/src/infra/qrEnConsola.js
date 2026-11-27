import qrTerminal from "qrcode-terminal";

/** El QR en el registro del contenedor, para poder vincular sin pantalla de administración. */
export const dibujarQREnConsola = (qr) => qrTerminal.generate(qr, { small: true });
