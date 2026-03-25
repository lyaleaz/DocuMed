// Type declarations for dynamically imported modules

declare module 'tesseract.js' {
  export interface RecognizeOptions {
    logger?: (m: any) => void;
    tessedit_pageseg_mode?: number; // PSM mode (1-13)
    tessedit_char_whitelist?: string;
    preserve_interword_spaces?: string; // '1' to preserve spaces
    [key: string]: any; // Allow additional Tesseract options
  }
  
  export interface RecognizeResult {
    data: {
      text: string;
      words?: Array<{
        text: string;
        bbox: { x0: number; y0: number; x1: number; y1: number };
      }>;
      paragraphs?: Array<{
        text: string;
      }>;
    };
  }
  
  export function recognize(
    image: string | File | ImageData,
    lang: string,
    options?: RecognizeOptions
  ): Promise<RecognizeResult>;
  
  const Tesseract: {
    recognize: typeof recognize;
  };
  
  export default Tesseract;
}

declare module 'pdfjs-dist' {
  export interface PDFDocumentProxy {
    numPages: number;
    getPage(pageNumber: number): Promise<PDFPageProxy>;
  }
  
  export interface PDFPageProxy {
    getTextContent(): Promise<TextContent>;
    getViewport(params: { scale: number }): Viewport;
    render(params: RenderParams): RenderTask;
  }
  
  export interface TextContent {
    items: TextItem[];
  }
  
  export interface TextItem {
    str: string;
    transform?: number[];
  }
  
  export interface Viewport {
    width: number;
    height: number;
  }
  
  export interface RenderParams {
    canvasContext: CanvasRenderingContext2D;
    viewport: Viewport;
  }
  
  export interface RenderTask {
    promise: Promise<void>;
  }
  
  export interface GlobalWorkerOptions {
    workerSrc: string;
  }
  
  export const GlobalWorkerOptions: GlobalWorkerOptions;
  export const version: string;
  
  export function getDocument(src: {
    data: ArrayBuffer;
    verbosity?: number;
    useSystemFonts?: boolean;
    standardFontDataUrl?: string;
    disableFontFace?: boolean;
    disableAutoFetch?: boolean;
    disableStream?: boolean;
  }): {
    promise: Promise<PDFDocumentProxy>;
  };
}

