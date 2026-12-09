declare module "pdfkit" {
  import { Readable } from "node:stream";

  type TextOptions = { width?: number; height?: number; align?: "left" | "right" | "center"; lineBreak?: boolean };

  class PDFDocument extends Readable {
    constructor(options?: { size?: string; layout?: "portrait" | "landscape"; margin?: number; bufferPages?: boolean });
    page: { width: number; height: number; margins: { left: number; right: number; top: number; bottom: number } };
    x: number;
    y: number;
    info: { Title?: string; CreationDate?: Date };
    registerFont(name: string, path: string): this;
    font(name: string): this;
    fontSize(size: number): this;
    fillColor(color: string): this;
    text(text: string, x?: number, y?: number, options?: TextOptions): this;
    image(src: Buffer | string, x: number, y: number, options?: { fit?: [number, number]; width?: number; height?: number }): this;
    rect(x: number, y: number, width: number, height: number): this;
    roundedRect(x: number, y: number, width: number, height: number, radius: number): this;
    fill(color?: string): this;
    widthOfString(text: string): number;
    addPage(): this;
    bufferedPageRange(): { start: number; count: number };
    switchToPage(index: number): this;
    end(): void;
  }

  export default PDFDocument;
}
