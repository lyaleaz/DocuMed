// Type declarations for dynamically imported modules

declare module 'tesseract.js' {
  export interface RecognizeOptions {
    logger?: (m: any) => void;
  }
  
  export interface RecognizeResult {
    data: {
      text: string;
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

