import { toBuffer } from "qrcode";

export function qrPng(text: string, options?: { on?: "light" | "dark" }) {
  const onDark = options?.on === "dark";
  return toBuffer(text, {
    type: "png",
    margin: 1,
    width: 280,
    errorCorrectionLevel: "M",
    color: {
      dark: onDark ? "#FFFFFFFF" : "#071E33FF",
      light: "#00000000",
    },
  });
}

export function signatureMark(input: { verifyUrl?: string; signature?: string; title: string; generatedAt: Date; name: string }) {
  if (input.verifyUrl) return input.verifyUrl;
  return [input.name, "Electronically signed", input.title, input.generatedAt.toISOString(), input.signature ?? ""].filter(Boolean).join("\n");
}

export function signatureCode(verifyUrl?: string) {
  const code = verifyUrl?.split("/").filter(Boolean).at(-1) ?? "";
  return /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/.test(code) ? code : null;
}
