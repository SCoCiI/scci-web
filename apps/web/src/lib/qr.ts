import QRCode from "qrcode";

/**
 * A QR code as SVG markup, made on the server (SPEC-0010 §3.4): black on white, no logo, a quiet
 * zone of two modules, so any phone camera reads it. The browser loads no QR library.
 */
export async function qrSvg(url: string): Promise<string> {
  if (!url) throw new Error("qrSvg: empty link");
  const svg = await QRCode.toString(url, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 2,
    color: { dark: "#000000", light: "#ffffff" },
  });
  // The surrounding element names the image; the drawing itself stays out of the accessibility tree.
  return svg.replace("<svg ", '<svg aria-hidden="true" ');
}
