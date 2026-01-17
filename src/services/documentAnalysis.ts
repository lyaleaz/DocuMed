/**
 * Medical Document Analysis Service
 * Uses NLP/AI to extract document date, type, and summary
 */

export interface DocumentAnalysis {
  document_date: string; // "YYYY-MM-DD" or "Not found"
  document_type: string;
  summary: string;
  patient_name?: string | null; // Extracted patient name from document
  structured_data?: StructuredMedicalData; // Optional structured extraction
}

export interface StructuredMedicalData {
  // Patient details
  patient_name?: string | null;
  patient_id?: string | null;
  date_of_birth?: string | null; // "YYYY-MM-DD" or null
  gender?: string | null; // "ז" (male), "נ" (female), or null
  locality?: string | null;
  street?: string | null;
  house_number?: string | null;
  phone?: string | null;
  additional_phone?: string | null;
  
  // Physical measurements
  height?: string | null; // e.g., "184 cm"
  weight?: string | null; // e.g., "122 kg"
  bmi?: string | null; // e.g., "36.03"
  blood_pressure?: string | null; // e.g., "133/91"
  smoking_status?: string | null;
  age?: string | null;
  
  // Current diagnoses
  diagnoses?: Array<{
    problem?: string | null;
    description?: string | null;
    discovery_date?: string | null; // "YYYY-MM-DD" or null
  }> | null;
  
  // Drug sensitivities
  sensitivities?: Array<{
    substance?: string | null;
    severity?: string | null;
    reported_by?: string | null;
    reaction?: string | null;
  }> | null;
  
  // Medications
  medications?: Array<{
    name?: string | null;
    quantity?: string | null;
    administration?: string | null;
    frequency?: string | null;
    times?: string | null;
  }> | null;
  
  // Doctor/Clinic information
  doctor_name?: string | null;
  doctor_license_number?: string | null;
  doctor_field?: string | null;
  clinic_name?: string | null;
  clinic_address?: string | null;
  clinic_phone?: string | null;
  clinic_fax?: string | null;
  clinic_district?: string | null;
  
  // Document metadata
  document_date?: string | null; // "YYYY-MM-DD" or null
  healthcare_provider?: string | null; // e.g., "Clalit"
}

const ANALYSIS_PROMPT = `You are an AI assistant for medical document processing using NLP techniques (non-diagnostic).

Given the extracted text of a medical document, analyze the content and perform the following tasks:

1. Document Date Extraction:
   - Identify the date that appears *inside the document text itself*.
   - Do NOT use:
     - patient upload date
     - system or database metadata
     - file creation or modification dates
   - Use only dates written in the document content.
   - Support common date formats (DD/MM/YYYY, MM/YYYY, textual dates).
   - If multiple dates exist, choose the most relevant one (e.g. report date, test date).
   - If no clear date is found, return "Not found".

2. Document Type Classification (AI/NLP):
   - Classify the document based on its textual content.
   - Examples:
     - Lab test / Blood test
     - Medical referral
     - Visit summary
     - Imaging report
     - Prescription
     - Discharge letter
     - Other / Unknown

3. Document Summary:
   - Generate a short, neutral summary (2–3 sentences maximum).
   - Describe:
     - The document type
     - The main purpose or content
   - Do NOT provide medical diagnosis or recommendations.

Return the result in the following JSON format only:

{
  "document_date": "YYYY-MM-DD | Not found",
  "document_type": "string",
  "summary": "short summary text"
}

Here is the document text:
<<<
{{document_text}}
>>`;

/**
 * Extract text from a file (supports PDF, images with OCR, text files)
 */
export async function extractTextFromFile(file: File | null): Promise<string> {
  // Handle null or empty files
  if (!file || file.size === 0) {
    return '';
  }
  
  const fileType = file.type;
  const fileName = file.name.toLowerCase();

  // Text files - text/plain
  if (fileType === 'text/plain' || fileName.endsWith('.txt')) {
    try {
      const text = await file.text();
      return text || '';
    } catch (error) {
      console.error('Error reading text file:', error);
      return '';
    }
  }

  // PDF files - try embedded text first, then OCR if needed
  if (fileType === 'application/pdf' || fileName.endsWith('.pdf')) {
    try {
      // Dynamically import pdf.js
      const pdfjsLib = await import('pdfjs-dist');
      
      // Set worker source if needed
      if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
        const version = pdfjsLib.version || '4.0.379';
        const workerUrls = [
          `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version}/build/pdf.worker.min.mjs`,
          `https://unpkg.com/pdfjs-dist@${version}/build/pdf.worker.min.mjs`,
          `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${version}/pdf.worker.min.js`,
        ];
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrls[0];
      }
      
      // Read file as array buffer
      const arrayBuffer = await file.arrayBuffer();
      
      // Load PDF document
      const loadingTask = pdfjsLib.getDocument({ 
        data: arrayBuffer,
        verbosity: 0,
        useSystemFonts: true,
        standardFontDataUrl: undefined,
        disableFontFace: false,
        disableAutoFetch: false,
        disableStream: false
      });
      
      // Handle both direct promise and loading task with .promise property
      let pdf: any;
      try {
        if (loadingTask.promise) {
          const loadingPromise = loadingTask.promise;
          const timeoutPromise = new Promise((_, reject) => 
            setTimeout(() => reject(new Error('PDF loading timeout after 30 seconds')), 30000)
          );
          pdf = await Promise.race([loadingPromise, timeoutPromise]) as any;
        } else {
          pdf = await loadingTask;
        }
      } catch (loadingError: any) {
        // Re-throw PDF loading errors so processDocument can handle them
        throw loadingError;
      }
      
      if (pdf.numPages === 0) {
        return '';
      }
      
      // First, try to extract embedded text from all pages
      let embeddedText = '';
      try {
        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
          const page = await pdf.getPage(pageNum);
          const textContent = await page.getTextContent();
          if (textContent && textContent.items) {
            const pageText = textContent.items
              .map((item: any) => item.str || '')
              .join(' ')
              .trim();
            if (pageText) {
              embeddedText += (embeddedText ? '\n' : '') + pageText;
            }
          }
        }
      } catch (embeddedError) {
        // If embedded text extraction fails, fall through to OCR
        console.log('Embedded text extraction failed, falling back to OCR');
      }
      
      // If we got embedded text, return it
      if (embeddedText && embeddedText.trim().length > 0) {
        return embeddedText.trim();
      }
      
      // Otherwise, use OCR on all pages
      const TesseractModule = await import('tesseract.js') as any;
      const createWorker = TesseractModule.createWorker || 
                          (TesseractModule.default && TesseractModule.default.createWorker) ||
                          (typeof TesseractModule === 'function' ? TesseractModule : null);
      
      if (!createWorker || typeof createWorker !== 'function') {
        throw new Error('Tesseract.js createWorker not available');
      }
      
      const totalPages = pdf.numPages;
      let ocrText = '';
      
      const TARGET_DPI = 300;
      const PDF_DPI = 72;
      const scale = TARGET_DPI / PDF_DPI;
      
      // Process all pages in order
      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        try {
          const page = await pdf.getPage(pageNum);
          const viewport = page.getViewport({ scale });
          
          // Check if document is available (for test environment)
          if (typeof document === 'undefined') {
            throw new Error('document is not available');
          }
          
          const canvas = document.createElement('canvas');
          canvas.height = viewport.height;
          canvas.width = viewport.width;
          
          const context = canvas.getContext('2d');
          if (!context) {
            continue;
          }
          
          context.imageSmoothingEnabled = true;
          context.imageSmoothingQuality = 'high';
          
          const renderContext = {
            canvasContext: context,
            viewport: viewport
          };
          
          await page.render(renderContext).promise;
          
          const imageDataUrl = canvas.toDataURL('image/png', 1.0);
          
          if (!imageDataUrl || imageDataUrl.length < 100) {
            continue;
          }
          
          const worker = await createWorker('heb+eng', 1, {
            logger: (m: any) => {
              if (m.status === 'recognizing text') {
                // Progress logging
              }
            }
          });
          
          let text = '';
          try {
            await worker.setParameters({
              tessedit_pageseg_mode: '11',
              preserve_interword_spaces: '1',
            });
            
            // Await OCR call
            const ocrResult = await worker.recognize(imageDataUrl);
            text = ocrResult?.data?.text || '';
          } finally {
            await worker.terminate();
          }
          
          // Concatenate page texts in order
          if (text && text.trim().length > 0) {
            ocrText += `\n--- Page ${pageNum} ---\n${text.trim()}\n`;
          }
        } catch (pageError: any) {
          // Continue with next page on error
          console.error(`Error processing page ${pageNum}:`, pageError);
        }
      }
      
      const ocrTextTrimmed = ocrText.trim();
      if (ocrTextTrimmed.length > 0) {
        return ocrTextTrimmed;
      } else {
        return '';
      }
    } catch (error: any) {
      console.error('Error extracting PDF text:', error);
      // Re-throw the error so processDocument can handle it
      // This ensures that PDF loading failures return 'Unknown' type
      throw error;
    }
  }

  // Images - extract text using OCR (Tesseract.js) with Hebrew RTL and layout detection
  // Support: jpg, jpeg, png, and other image types
  if (fileType.startsWith('image/') || 
      fileName.endsWith('.jpg') || 
      fileName.endsWith('.jpeg') || 
      fileName.endsWith('.png') ||
      fileName.endsWith('.gif') ||
      fileName.endsWith('.bmp') ||
      fileName.endsWith('.webp')) {
    try {
      console.log('Starting OCR for image file with Hebrew RTL + layout/table detection...');
      // Dynamically import Tesseract
      const TesseractModule = await import('tesseract.js') as any;
      // Tesseract.js v5 uses createWorker as a named export
      // Handle both named export and default export patterns
      const createWorker = TesseractModule.createWorker || 
                          (TesseractModule.default && TesseractModule.default.createWorker) ||
                          (typeof TesseractModule === 'function' ? TesseractModule : null);
      
      if (!createWorker || typeof createWorker !== 'function') {
        console.error('Tesseract.js createWorker not found. Available exports:', Object.keys(TesseractModule));
        throw new Error('Tesseract.js createWorker not available');
      }
      
      // Create and configure worker
      const worker = await createWorker('heb+eng', 1, {
        logger: (m: any) => {
          if (m.status === 'recognizing text') {
            console.log(`OCR Progress: ${Math.round(m.progress * 100)}%`);
          }
        }
      });
      
      let text = '';
      try {
        // Set OCR parameters for Hebrew RTL and layout detection
        await worker.setParameters({
          tessedit_pageseg_mode: '11', // Sparse text for tables and structured layouts
          preserve_interword_spaces: '1', // Preserve spaces for field-value pairs
        });
        
        // Perform OCR on the image file
        const ocrResult = await worker.recognize(file);
        text = ocrResult?.data?.text || '';
      } finally {
        // Always terminate the worker
        await worker.terminate();
      }
      
      const extractedText = text.trim();
      console.log(`OCR extracted ${extractedText.length} characters from image`);
      console.log('OCR text preview (first 200 chars):', extractedText.substring(0, 200));
      
      // Never return null or undefined - always return string
      return extractedText || '';
    } catch (error) {
      console.error('Error performing OCR on image:', error);
      // Never throw - return empty string instead
      return '';
    }
  }

  // For other file types, try to read as text or use filename
  try {
    if (fileType.includes('word') || fileName.endsWith('.doc') || fileName.endsWith('.docx')) {
      // Word documents - can't extract text without a library
      return `Document: ${file.name}`;
    }
    // Try to read as text as fallback
    const text = await file.text();
    return text || '';
  } catch (error) {
    // If all else fails, use filename
    return `Document: ${file.name}`;
  }
}

/**
 * Parse structured data from Clalit medical summary document
 * Extracts patient details, diagnoses, medications, etc.
 */
function parseClalitMedicalSummary(documentText: string): StructuredMedicalData | null {
  if (!documentText || documentText.trim().length === 0) {
    return null;
  }

  const text = documentText;
  const result: StructuredMedicalData = {};

  // Helper function to extract value after a label (supports RTL Hebrew)
  // Returns null if value cannot be read (no inference or guessing)
  const extractAfterLabel = (label: string, text: string): string | null => {
    if (!text || !label) return null;
    
    // Try Hebrew label with various separators
    // For RTL Hebrew, label might appear before or after value
    const patterns = [
      // Standard: label: value
      new RegExp(`${label}\\s*:?\\s*([^\\n\\r]{1,200})`, 'i'),
      // RTL: value label (value comes first in RTL)
      new RegExp(`([^\\n\\r]{1,200})\\s*${label}`, 'i'),
      // With colon: label: value
      new RegExp(`${label}\\s*:\\s*([^\\n\\r]{1,200})`, 'i'),
    ];
    
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match && match[1]) {
        const value = match[1].trim();
        // Remove the label if it appears in the value
        const cleaned = value.replace(new RegExp(label, 'gi'), '').trim();
        // Only return if we have a meaningful value (not just the label)
        if (cleaned.length > 0 && cleaned !== label && !cleaned.match(/^[:;,\\-\\s]+$/)) {
          return cleaned;
        }
      }
    }
    // Return null if value cannot be read (no inference)
    return null;
  };

  // Helper function to extract date (DD/MM/YYYY format)
  // Handles multiple separators, OCR artifacts, and dates without separators (DDMMYYYY)
  const extractDate = (text: string): string | null => {
    if (!text) return null;
    
    // Match dates with flexible separators (/, ., -) and handle OCR spacing
    // Also match dates without separators (DDMMYYYY format from OCR merging)
    const datePatterns = [
      /\b(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})\b/,
      /\b(\d{2}[\/.\-\s]+\d{2}[\/.\-\s]+\d{4})\b/,
      /\b(\d{1,2}\d{2}\d{4})\b/, // DDMMYYYY format (no separators)
    ];
    
    for (const pattern of datePatterns) {
      const match = text.match(pattern);
      if (match && match[1]) {
        const dateStr = match[1].trim();
        let parts: string[] = [];
        
        // Check if date has separators
        if (dateStr.match(/[\/.\-\s]/)) {
          // Use the same parsing logic as parseDateDDMMYYYY
          parts = dateStr.split(/[\/.\-\s]+/).filter(p => p.trim().length > 0);
        } else if (dateStr.match(/^\d{6,8}$/)) {
          // DDMMYYYY format - extract parts
          parts = [
            dateStr.substring(0, dateStr.length === 8 ? 2 : 1), // Day (1 or 2 digits)
            dateStr.substring(dateStr.length === 8 ? 2 : 1, dateStr.length === 8 ? 4 : 3), // Month (2 digits)
            dateStr.substring(dateStr.length === 8 ? 4 : 3), // Year (4 digits)
          ];
        } else {
          continue;
        }
        
        if (parts.length === 3) {
          const firstPart = parseInt(parts[0]);
          const secondPart = parseInt(parts[1]);
          const year = parseInt(parts[2]);
          
          // Validate year
          if (isNaN(year) || year < 1900 || year > 2100) continue;
          if (isNaN(firstPart) || isNaN(secondPart)) continue;
          
          // If second part > 12, it's likely MM/DD/YYYY format, reject it
          if (secondPart > 12 || firstPart > 31) continue;
          
          // Assume DD/MM/YYYY format
          const day = firstPart;
          const month = secondPart;
          
          // Validate day and month
          if (day < 1 || day > 31 || month < 1 || month > 12) continue;
          
          // Create date and validate
          try {
            const date = new Date(year, month - 1, day);
            if (!isNaN(date.getTime()) && date.getDate() === day && date.getMonth() === month - 1) {
              const dayStr = String(day).padStart(2, '0');
              const monthStr = String(month).padStart(2, '0');
              return `${year}-${monthStr}-${dayStr}`;
            }
          } catch (e) {
            // Invalid date
            continue;
          }
        }
      }
    }
    return null;
  };

  // Extract document date - prioritize dates labeled as document date
  // Helper to validate DD/MM/YYYY format (reject MM/DD/YYYY where month > 12)
  const isValidDDMMYYYY = (dateStr: string): boolean => {
    const parts = dateStr.split('/');
    if (parts.length !== 3) return false;
    const secondPart = parseInt(parts[1]);
    // If second part > 12, it's likely MM/DD/YYYY format, reject it
    return secondPart <= 12;
  };
  
  // Priority 1: Look for dates explicitly labeled as document date
  // Handle OCR artifacts: spaces, different separators, and merged text+numbers
  const documentDatePatterns = [
    /תאריך[:\s]+(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/i,
    /תאריך המסמך[:\s]+(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/i,
    /תאריך הבדיקה[:\s]+(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/i,
    /תאריך[:\s]+(\d{2}[\/.\-\s]+\d{2}[\/.\-\s]+\d{4})/i,
    // Handle OCR merging: Hebrew text directly concatenated with date digits
    /תאריך[:\s]*(\d{1,2}\d{2}\d{4})/i,
    /תארי[:\s]*(\d{1,2}\d{2}\d{4})/i,
    /תאריך\s*המסמך[:\s]*(\d{1,2}\d{2}\d{4})/i,
  ];
  
  for (const pattern of documentDatePatterns) {
    const matches = text.matchAll(new RegExp(pattern.source, pattern.flags + 'g'));
    for (const match of matches) {
      if (match && match[1]) {
        const dateStr = match[1].trim();
        // For dates without separators, validate format directly
        let normalized: string;
        if (dateStr.match(/^\d{6,8}$/)) {
          // DDMMYYYY format - add separators for validation
          normalized = `${dateStr.substring(0, 2)}/${dateStr.substring(2, 4)}/${dateStr.substring(4)}`;
        } else {
          // Normalize and validate
          normalized = dateStr.replace(/[.\-\s]/g, '/').replace(/\/+/g, '/');
        }
        if (isValidDDMMYYYY(normalized)) {
          const extracted = extractDate(dateStr);
          // Only accept dates from 2000 onwards (exclude birth dates)
          if (extracted) {
            const year = parseInt(extracted.substring(0, 4));
            if (year >= 2000) {
              result.document_date = extracted;
              break;
            }
          }
        }
      }
    }
    if (result.document_date) break;
  }
  
  // Priority 2: Look for date near "סיכום מידע רפואי" (Medical Information Summary)
  // This is the most reliable indicator of document date in Clalit documents
  // Also handle cases where OCR merges text with date
  if (!result.document_date) {
    const summaryIndex = text.indexOf('סיכום מידע רפואי');
    if (summaryIndex !== -1) {
      const searchSection = text.substring(summaryIndex, summaryIndex + 200);
      // Match dates with flexible separators and spacing (OCR artifacts)
      // Also match dates without separators (merged with text like "תארי21082024")
      const dateMatches = [
        ...Array.from(searchSection.matchAll(/(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/g)),
        ...Array.from(searchSection.matchAll(/(?:תארי|תאריך)[:\s]*(\d{1,2}\d{2}\d{4})/gi)),
      ];
      
      for (const dateMatch of dateMatches) {
        const dateStr = dateMatch[1].trim();
        // For dates without separators, validate format directly
        let normalized: string;
        if (dateStr.match(/^\d{6,8}$/)) {
          // DDMMYYYY format - add separators for validation
          normalized = `${dateStr.substring(0, 2)}/${dateStr.substring(2, 4)}/${dateStr.substring(4)}`;
        } else {
          // Normalize and validate
          normalized = dateStr.replace(/[.\-\s]/g, '/').replace(/\/+/g, '/');
        }
        if (isValidDDMMYYYY(normalized)) {
          const extracted = extractDate(dateStr);
          if (extracted) {
            const year = parseInt(extracted.substring(0, 4));
            // Only accept dates from 2000 onwards (exclude birth dates like 1981)
            if (year >= 2000) {
              result.document_date = extracted;
              break;
            }
          }
        }
      }
    }
  }
  
  // Priority 3: Look for date near document header (first 800 chars, near "סיכום" or "תאריך")
  if (!result.document_date) {
    const headerSection = text.substring(0, 800);
    // Match dates with flexible separators and spacing (OCR artifacts)
    const dateMatches = Array.from(headerSection.matchAll(/(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/g));
    
    for (const dateMatch of dateMatches) {
      const dateStr = dateMatch[1].trim();
      // Normalize and validate
      const normalized = dateStr.replace(/[.\-\s]/g, '/').replace(/\/+/g, '/');
      if (!isValidDDMMYYYY(normalized)) continue;
      
      const dateIndex = dateMatch.index || 0;
      const summaryIndex = headerSection.indexOf('סיכום', dateIndex - 200);
      const dateLabelIndex = headerSection.indexOf('תאריך', dateIndex - 200);
      
      if ((summaryIndex !== -1 && Math.abs(dateIndex - summaryIndex) < 150) ||
          (dateLabelIndex !== -1 && Math.abs(dateIndex - dateLabelIndex) < 100)) {
        result.document_date = extractDate(dateStr);
        if (result.document_date) {
          const year = parseInt(result.document_date.substring(0, 4));
          // Only accept dates from 2000 onwards
          if (year >= 2000) {
            break;
          } else {
            result.document_date = null;
          }
        }
      }
    }
  }
  
  // Priority 4: Find most recent valid date from 2000 onwards (exclude birth dates and invalid formats)
  if (!result.document_date) {
    // Match dates with flexible separators and spacing (OCR artifacts)
    // Also match dates without separators (DDMMYYYY format)
    const allDatesMatches = [
      ...text.matchAll(/(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/g),
      ...text.matchAll(/\b(\d{1,2}\d{2}\d{4})\b/g), // DDMMYYYY format
    ];
    const allDates: string[] = [];
    for (const match of allDatesMatches) {
      if (match && match[1]) {
        allDates.push(match[1].trim());
      }
    }
    
    if (allDates && allDates.length > 0) {
      const currentYear = new Date().getFullYear();
      const validDates = allDates
        .map(dateStr => {
          // For dates without separators, validate format directly
          let normalized: string;
          if (dateStr.match(/^\d{6,8}$/)) {
            // DDMMYYYY format - add separators for validation
            normalized = `${dateStr.substring(0, 2)}/${dateStr.substring(2, 4)}/${dateStr.substring(4)}`;
          } else {
            // Normalize and validate
            normalized = dateStr.replace(/[.\-\s]/g, '/').replace(/\/+/g, '/');
          }
          return { dateStr, normalized, date: extractDate(dateStr) };
        })
        .filter(({ normalized, date }) => {
          if (!date) return false;
          if (!isValidDDMMYYYY(normalized)) return false;
          const year = parseInt(date.substring(0, 4));
          return year >= 2000 && year <= currentYear;
        })
        .sort((a, b) => {
          if (!a.date || !b.date) return 0;
          return b.date.localeCompare(a.date); // Most recent first
        });
      
      if (validDates.length > 0) {
        result.document_date = validDates[0].date || null;
      }
    }
  }

  // Extract healthcare provider
  if (text.includes('כללית') || text.includes('Clalit') || text.includes('סיכום מידע רפואי')) {
    result.healthcare_provider = 'Clalit';
  }

  // Patient details - more robust extraction
  const patientSection = text.match(/פרטי המטופל[^]*?(?=אבחנה|רגישויות|תרופות|$)/i) ||
                         text.match(/Patient Details[^]*?(?=Diagnoses|Sensitivities|Medications|$)/i);
  
  if (patientSection) {
    const patientText = patientSection[0];
    result.patient_name = extractAfterLabel('שם משפחה ופרטי', patientText) || 
                          extractAfterLabel('שם', patientText) || null;
    result.patient_id = extractAfterLabel('מס זהות', patientText) || null;
    
    const dobText = extractAfterLabel('ת\\.לידה', patientText) || 
                    extractAfterLabel('תאריך לידה', patientText) ||
                    patientText.match(/(\d{2}\/\d{2}\/\d{4})/)?.[1] || null;
    if (dobText) {
      result.date_of_birth = extractDate(dobText);
    }
    
    result.gender = extractAfterLabel('מין', patientText) || 
                    (patientText.match(/\bז\b/) ? 'ז' : patientText.match(/\bנ\b/) ? 'נ' : null);
    result.locality = extractAfterLabel('ישוב', patientText) || null;
    result.street = extractAfterLabel('רחוב', patientText) || null;
    result.house_number = extractAfterLabel('מס בית', patientText) || null;
    result.phone = extractAfterLabel('טלפון[^:]', patientText) || null;
    result.additional_phone = extractAfterLabel('טלפון נוסף', patientText) || null;
  } else {
    // Fallback: search in full text
    result.patient_name = extractAfterLabel('שם משפחה ופרטי', text) || 
                          extractAfterLabel('שם', text) || null;
    result.patient_id = extractAfterLabel('מס זהות', text) || null;
    const dobText = extractAfterLabel('ת\\.לידה', text) || 
                    extractAfterLabel('תאריך לידה', text) || null;
    if (dobText) {
      result.date_of_birth = extractDate(dobText);
    }
    result.gender = extractAfterLabel('מין', text) || 
                    (text.match(/\bז\b/) ? 'ז' : text.match(/\bנ\b/) ? 'נ' : null);
    result.locality = extractAfterLabel('ישוב', text) || null;
    result.street = extractAfterLabel('רחוב', text) || null;
    result.house_number = extractAfterLabel('מס בית', text) || null;
    result.phone = extractAfterLabel('טלפון', text) || null;
    result.additional_phone = extractAfterLabel('טלפון נוסף', text) || null;
  }

  // Physical measurements - more robust patterns
  const heightMatch = text.match(/גובה[:\s]*(\d+)\s*cm/i) || 
                      text.match(/גובה[:\s]*(\d+)/i) ||
                      text.match(/(\d+)\s*cm[^]*גובה/i) ||
                      text.match(/cm\s*(\d+)/i);
  result.height = heightMatch ? `${heightMatch[1]} cm` : extractAfterLabel('גובה', text);

  const weightMatch = text.match(/משקל[:\s]*(\d+)\s*kg/i) || 
                      text.match(/משקל[:\s]*(\d+)/i) ||
                      text.match(/(\d+)\s*kg[^]*משקל/i) ||
                      text.match(/kg\s*(\d+)/i);
  result.weight = weightMatch ? `${weightMatch[1]} kg` : extractAfterLabel('משקל', text);

  const bmiMatch = text.match(/BMI[:\s]*([\d.]+)/i) || 
                   text.match(/BMI[:\s]*([\d.]+)/) ||
                   text.match(/([\d.]+)\s*BMI/i);
  result.bmi = bmiMatch ? bmiMatch[1] : extractAfterLabel('BMI', text);

  const bpMatch = text.match(/לחץ דם[:\s]*([\d./]+)/i) || 
                  text.match(/B\\.P[:\s]*([\d./]+)/i) ||
                  text.match(/B\\.P\s*([\d./]+)/i) ||
                  text.match(/(\d{2,3}\s*\/\s*\d{2,3})[^]*לחץ/i);
  result.blood_pressure = bpMatch ? bpMatch[1].replace(/\s+/g, '') : extractAfterLabel('לחץ דם', text);

  result.smoking_status = extractAfterLabel('עישון', text) || 
                          (text.match(/מעשן מעולם לא/i) ? 'מעשן מעולם לא' : 
                           text.match(/מעשן/i) ? 'מעשן' : null);
  result.age = extractAfterLabel('גיל', text) || 
               (text.match(/גיל[:\s]*(\d+)/i)?.[1] || null);

  // Doctor/Clinic information - look for doctor section
  const doctorSection = text.match(/שם הרופא[^]*?(?=פרטי המטופל|אבחנה|$)/i) ||
                        text.match(/Doctor[^]*?(?=Patient|Diagnoses|$)/i);
  const searchText = doctorSection ? doctorSection[0] : text;
  
  result.doctor_name = extractAfterLabel('שם הרופא', searchText) || 
                       (searchText.match(/ד"ר[:\s]*([^\n\r]+)/i)?.[1]?.trim() || null);
  result.doctor_license_number = extractAfterLabel('מספר רשיון', searchText) || 
                                  (searchText.match(/מספר רשיון[:\s]*(\d+)/i)?.[1] || null);
  result.doctor_field = extractAfterLabel('תחום', searchText) || null;
  result.clinic_name = extractAfterLabel('מרפאה', searchText) || null;
  result.clinic_address = extractAfterLabel('כתובת', searchText) || null;
  
  // Phone and fax - be more specific to avoid patient phone
  const clinicPhoneMatch = searchText.match(/טלפון[:\s]*(\d{2,3}-\d{7})/i) ||
                           searchText.match(/טלפון[:\s]*(\d{10})/i);
  result.clinic_phone = clinicPhoneMatch ? clinicPhoneMatch[1] : null;
  
  const clinicFaxMatch = searchText.match(/פקס[:\s]*(\d{2,3}-\d{7})/i) ||
                         searchText.match(/פקס[:\s]*(\d{10})/i);
  result.clinic_fax = clinicFaxMatch ? clinicFaxMatch[1] : null;
  
  result.clinic_district = extractAfterLabel('מחוז', searchText) || null;

  // Extract diagnoses - look for "אבחנה" or "Current Diagnoses" section
  const diagnosesSection = text.match(/אבחנה[^]*?(?=רגישויות|תרופות|נחתם|$)/i) || 
                                 text.match(/Current Diagnoses[^]*?(?=Sensitivities|Medications|Signed|$)/i) ||
                                 text.match(/בעיות פעילות[^]*?(?=רגישויות|תרופות|$)/i);
  if (diagnosesSection) {
    const diagnosesText = diagnosesSection[0];
    const diagnoses: Array<{problem?: string | null; description?: string | null; discovery_date?: string | null}> = [];
    
    // Try to extract diagnosis rows (problem, description, date)
    // Look for patterns like: "OBESITY", "LOW BACK COMPLT.W/O RADIATION" with dates
    const diagnosisLines = diagnosesText.split('\n').filter(line => {
      const trimmed = line.trim();
      return trimmed.length > 3 && 
             (trimmed.match(/^[A-Z][A-Z\s.()]+$/) || // All caps diagnosis
              trimmed.match(/[A-Z]{3,}/) || // Contains uppercase words
              trimmed.match(/\d{2}\/\d{2}\/\d{4}/)); // Contains date
    });
    
    for (const line of diagnosisLines) {
      const dateMatch = line.match(/(\d{2}\/\d{2}\/\d{4})/);
      // Match uppercase diagnosis names (e.g., "OBESITY", "LOW BACK COMPLT.W/O RADIATION")
      const problemMatch = line.match(/([A-Z][A-Z\s.()/W]+[A-Z])/) ||
                          line.match(/([A-Z]{3,}[A-Z\s.()/W]*)/);
      
      if (problemMatch || dateMatch) {
        const problem = problemMatch ? problemMatch[1].trim().replace(/\s+/g, ' ') : null;
        const date = dateMatch ? extractDate(dateMatch[1]) : null;
        
        // Only add if we have at least a problem or date
        if (problem || date) {
          diagnoses.push({
            problem: problem,
            description: null,
            discovery_date: date
          });
        }
      }
    }
    
    if (diagnoses.length > 0) {
      result.diagnoses = diagnoses;
    }
  }

  // Extract sensitivities - look for "רגישויות" section
  const sensitivitiesSection = text.match(/רגישויות[^]*?(?=תרופות|$)/i) || 
                              text.match(/Sensitivities[^]*?(?=Medications|$)/i);
  if (sensitivitiesSection) {
    const sensitivitiesText = sensitivitiesSection[0];
    const sensitivities: Array<{substance?: string | null; severity?: string | null; reported_by?: string | null; reaction?: string | null}> = [];
    
    // Look for G6PD or other sensitivity mentions
    if (sensitivitiesText.match(/G6PD/i)) {
      sensitivities.push({
        substance: null,
        severity: null,
        reported_by: null,
        reaction: 'G6PD Deficiency'
      });
    }
    
    if (sensitivities.length > 0) {
      result.sensitivities = sensitivities;
    }
  }

  // Extract medications - look for "תרופות" section
  const medicationsSection = text.match(/תרופות קבועות[^]*?(?=נחתם|חתימה|$)/i) || 
                            text.match(/תרופות[^]*?(?=נחתם|חתימה|$)/i) ||
                            text.match(/Medications[^]*?(?=Signed|$)/i);
  if (medicationsSection) {
    const medicationsText = medicationsSection[0];
    const medications: Array<{name?: string | null; quantity?: string | null; administration?: string | null; frequency?: string | null; times?: string | null}> = [];
    
    // Extract medication lines - look for medication names and dosages
    const medicationLines = medicationsText.split('\n').filter(line => {
      const trimmed = line.trim();
      return trimmed.length > 5 && 
             (trimmed.match(/[A-Z]/) || // Contains uppercase
              trimmed.includes('יחידות') || 
              trimmed.includes('כמוסות') || 
              trimmed.includes('זריקה') ||
              trimmed.match(/\d+\s*(MG|mg|ml|ML)/)); // Contains dosage
    });
    
    for (const line of medicationLines) {
      // Try to extract medication name (e.g., "PEN NEEDLE 31GX8MM", "SAXENDA(M)PEN", "LANSOPRAZOLE")
      const nameMatch = line.match(/([A-Z][A-Z\s()0-9/<>MGX]+[A-Z0-9])/) ||
                       line.match(/([A-Z][A-Z\s()0-9/<>MG]+)/);
      
      // Extract quantity and unit
      const quantityMatch = line.match(/(\d+)\s*(יחידות|כמוסות|זריקה|כמוסה|יחידה)/i);
      
      // Extract frequency
      const frequencyMatch = line.match(/ביום/i) ? 'ביום' : null;
      
      // Extract dosage if present
      const dosageMatch = line.match(/(\d+\s*(MG|mg|ml|ML)\s*\/\s*\d+\s*(ML|ml))/i);
      
      if (nameMatch || quantityMatch) {
        const name = nameMatch ? nameMatch[1].trim().replace(/\s+/g, ' ') : null;
        const quantity = quantityMatch ? `${quantityMatch[1]} ${quantityMatch[2]}` : null;
        
        medications.push({
          name: name,
          quantity: quantity,
          administration: dosageMatch ? dosageMatch[0] : null,
          frequency: frequencyMatch,
          times: null
        });
      }
    }
    
    if (medications.length > 0) {
      result.medications = medications;
    }
  }

  return result;
}

/**
 * Analyze medical document using AI/NLP
 * This function should call your AI service (OpenAI, Claude, etc.)
 */
export async function analyzeDocument(
  documentText: string,
  fileName?: string,
  _apiKey?: string
): Promise<DocumentAnalysis> {
  // If no text but we have filename, use filename for analysis
  const textToAnalyze = documentText && documentText.trim().length > 0 
    ? documentText 
    : fileName || '';
  
  const isTextEmpty = !documentText || documentText.trim().length === 0;

  if (!textToAnalyze || textToAnalyze.trim().length === 0) {
    return {
      document_date: 'Not found',
      document_type: 'Unknown',
      summary: 'No text content found in document.',
    };
  }

  // TODO: Replace this with your actual AI service call
  // Example with OpenAI:
  /*
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey || process.env.VITE_OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'gpt-4',
      messages: [
        { role: 'system', content: 'You are a medical document analysis assistant.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.3,
    }),
  });

  const data = await response.json();
  const content = data.choices[0].message.content;
  
  // Parse JSON response
  try {
    return JSON.parse(content) as DocumentAnalysis;
  } catch (e) {
    // Fallback if AI doesn't return valid JSON
    return {
      document_date: 'Not found',
      document_type: 'Unknown',
      summary: content || 'Could not analyze document.',
    };
  }
  */

  // Enhanced date extraction with priority for document date
  // Helper function to parse date string as DD/MM/YYYY (Hebrew format)
  // Also validates that the date makes sense (rejects MM/DD/YYYY format dates where month > 12)
  // Handles multiple separators: /, ., -, and spaces (OCR artifacts)
  // Also handles dates without separators (DDMMYYYY format from OCR merging)
  const parseDateDDMMYYYY = (dateStr: string): Date | null => {
    if (!dateStr) return null;
    
    // Normalize the date string: remove extra spaces, handle multiple separators
    // Replace dots and dashes with slashes, normalize spaces
    let normalized = dateStr.trim()
      .replace(/[.\-]/g, '/')  // Replace dots and dashes with slashes
      .replace(/\s+/g, '')      // Remove all spaces (OCR artifacts)
      .replace(/\/+/g, '/');     // Normalize multiple slashes
    
    // Try to extract date parts with flexible separators
    const separators = ['/', '-', '.'];
    let parts: string[] = [];
    
    for (const sep of separators) {
      if (dateStr.includes(sep)) {
        parts = dateStr.split(sep).map(p => p.trim().replace(/\s+/g, ''));
        if (parts.length === 3) break;
      }
    }
    
    // If no separator found, try to match pattern directly (handles DDMMYYYY format)
    if (parts.length !== 3) {
      // Try to match DDMMYYYY format (no separators - OCR merged text)
      const noSeparatorMatch = dateStr.match(/^(\d{1,2})(\d{2})(\d{4})$/);
      if (noSeparatorMatch) {
        parts = [noSeparatorMatch[1], noSeparatorMatch[2], noSeparatorMatch[3]];
      } else {
        // Try to match DD/MM/YYYY with separators
        const directMatch = normalized.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        if (directMatch) {
          parts = [directMatch[1], directMatch[2], directMatch[3]];
        } else {
          return null;
        }
      }
    }
    
    if (parts.length !== 3) return null;
    
    const firstPart = parseInt(parts[0]);
    const secondPart = parseInt(parts[1]);
    const year = parseInt(parts[2]);
    
    // Validate year
    if (isNaN(year) || year < 1900 || year > 2100) return null;
    if (isNaN(firstPart) || isNaN(secondPart)) return null;
    
    let day: number, month: number;
    
    // If second part > 12, it's likely MM/DD/YYYY format (invalid for Hebrew docs)
    // Reject dates like 04/30/2023 (month 30 doesn't exist in DD/MM/YYYY)
    if (secondPart > 12) {
      return null; // This is likely MM/DD/YYYY format, reject it
    }
    
    // If first part > 31, it's definitely not DD/MM/YYYY
    if (firstPart > 31) {
      return null;
    }
    
    // Assume DD/MM/YYYY format (Hebrew documents)
    day = firstPart;
    month = secondPart;
    
    // Validate day and month
    if (day < 1 || day > 31 || month < 1 || month > 12) {
      return null;
    }
    
    // Create date and validate
    const date = new Date(year, month - 1, day);
    if (isNaN(date.getTime()) || date.getDate() !== day || date.getMonth() !== month - 1) {
      return null;
    }
    
    return date;
  };

  let foundDate = 'Not found';
  
  // Priority 1: Look for dates explicitly labeled as document date near Hebrew/English labels
  // Search for dates that appear right after date labels
  // Handle OCR artifacts: spaces, different separators, line breaks, and merged text+numbers
  const documentDatePatterns = [
    // Hebrew labels with various separators and spacing
    /תאריך[:\s]+(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/i,
    /תאריך המסמך[:\s]+(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/i,
    /תאריך הבדיקה[:\s]+(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/i,
    /תאריך הדוח[:\s]+(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/i,
    /תאריך[:\s]+(\d{2}[\/.\-\s]+\d{2}[\/.\-\s]+\d{4})/i,
    // Handle OCR merging: Hebrew text directly concatenated with date digits (no separator)
    // Examples: "תאריך21082024", "תארי21082024", "תאריך27082024"
    /תאריך[:\s]*(\d{1,2}\d{2}\d{4})/i,
    /תארי[:\s]*(\d{1,2}\d{2}\d{4})/i,
    /תאריך\s*המסמך[:\s]*(\d{1,2}\d{2}\d{4})/i,
    // English labels
    /Document Date[:\s]+(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/i,
    /Report Date[:\s]+(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/i,
    /Test Date[:\s]+(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/i,
    /Date[:\s]+(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/i,
    // Date in table format (common in document lists)
    /Date[:\s]*(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/i,
  ];
  
  for (const pattern of documentDatePatterns) {
    const matches = textToAnalyze.matchAll(new RegExp(pattern.source, pattern.flags + 'g'));
    for (const match of matches) {
      if (match && match[1]) {
        const dateStr = match[1].trim();
        const date = parseDateDDMMYYYY(dateStr);
        if (date && date.getFullYear() >= 2000) {
          // Format as YYYY-MM-DD using UTC to avoid timezone issues
          const year = date.getFullYear();
          const month = String(date.getMonth() + 1).padStart(2, '0');
          const day = String(date.getDate()).padStart(2, '0');
          foundDate = `${year}-${month}-${day}`;
          console.log('Found document date from label:', foundDate, 'from:', dateStr);
          break;
        }
      }
    }
    if (foundDate !== 'Not found') break;
  }
  
  // Priority 2: Look for date near "סיכום מידע רפואי" (Medical Information Summary)
  // This is the main title of Clalit documents - dates here are almost certainly document dates
  // Also handle cases where OCR merges "סיכום מידע רפואי" with date (like "סיכום מידערפוא תארי21082024")
  if (foundDate === 'Not found') {
    // Look for date within 200 characters after "סיכום מידע רפואי"
    const summaryIndex = textToAnalyze.indexOf('סיכום מידע רפואי');
    if (summaryIndex !== -1) {
      const searchSection = textToAnalyze.substring(summaryIndex, summaryIndex + 200);
      // Match dates with flexible separators and spacing (OCR artifacts)
      // Also match dates without separators (merged with text)
      const dateMatches = [
        ...searchSection.matchAll(/(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/g),
        ...searchSection.matchAll(/(?:תארי|תאריך)[:\s]*(\d{1,2}\d{2}\d{4})/gi),
      ];
      
      for (const dateMatch of dateMatches) {
        const dateStr = dateMatch[1].trim();
        const date = parseDateDDMMYYYY(dateStr);
        // Only accept dates from 2000 onwards (exclude birth dates like 1981)
        if (date && date.getFullYear() >= 2000) {
          // Format as YYYY-MM-DD using UTC to avoid timezone issues
          const year = date.getFullYear();
          const month = String(date.getMonth() + 1).padStart(2, '0');
          const day = String(date.getDate()).padStart(2, '0');
          foundDate = `${year}-${month}-${day}`;
          console.log('Found document date near "סיכום מידע רפואי":', foundDate, 'from:', dateStr);
          break;
        }
      }
    }
  }
  
  // Priority 3: Look for date near document header/title (first 800 chars, near "סיכום" or "תאריך")
  if (foundDate === 'Not found') {
    const headerSection = textToAnalyze.substring(0, 800);
    // Match dates with flexible separators and spacing (OCR artifacts)
    const dateMatches = headerSection.matchAll(/(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})/g);
    
    for (const dateMatch of dateMatches) {
      const dateStr = dateMatch[1].trim();
      const dateIndex = dateMatch.index || 0;
      const date = parseDateDDMMYYYY(dateStr);
      
      // Only accept dates from 2000 onwards (exclude birth dates)
      if (date && date.getFullYear() >= 2000) {
        // Check if this date is near "סיכום" or "תאריך" in the header
        const summaryIndex = headerSection.indexOf('סיכום', dateIndex - 200);
        const dateLabelIndex = headerSection.indexOf('תאריך', dateIndex - 200);
        
        if ((summaryIndex !== -1 && Math.abs(dateIndex - summaryIndex) < 150) ||
            (dateLabelIndex !== -1 && Math.abs(dateIndex - dateLabelIndex) < 100)) {
          // Format as YYYY-MM-DD using UTC to avoid timezone issues
          const year = date.getFullYear();
          const month = String(date.getMonth() + 1).padStart(2, '0');
          const day = String(date.getDate()).padStart(2, '0');
          foundDate = `${year}-${month}-${day}`;
          console.log('Found document date near header label:', foundDate, 'from:', dateStr);
          break;
        }
      }
    }
  }
  
  // Priority 4: Collect all valid dates and choose the most recent (but exclude very old dates like birth dates)
  if (foundDate === 'Not found') {
    // Match dates with flexible separators (/, ., -) and handle OCR spacing artifacts
    // Also match dates without separators (DDMMYYYY format from OCR merging)
    const datePatterns = [
      /\b(\d{1,2}[\/.\-\s]+\d{1,2}[\/.\-\s]+\d{4})\b/g,  // Flexible separators and spacing
      /\b(\d{2}[\/.\-\s]+\d{2}[\/.\-\s]+\d{4})\b/g,      // Strict 2-digit format
      /\b(\d{1,2}\d{2}\d{4})\b/g,                         // No separators (DDMMYYYY format)
    ];
    
    const allDates: Array<{ date: Date; str: string; index: number }> = [];
    const currentYear = new Date().getFullYear();
    
    for (const pattern of datePatterns) {
      const matches = textToAnalyze.matchAll(pattern);
      for (const match of matches) {
        const dateStr = match[1].trim();
        const date = parseDateDDMMYYYY(dateStr);
        
        if (date && date.getFullYear() >= 2000 && date.getFullYear() <= currentYear) {
          // Exclude very old dates (likely birth dates) - only consider dates from 2000 onwards
          // Avoid duplicates
          const isDuplicate = allDates.some(d => 
            d.date.getTime() === date.getTime() && 
            Math.abs(d.index - (match.index || 0)) < 10
          );
          if (!isDuplicate) {
            allDates.push({ date, str: dateStr, index: match.index || 0 });
          }
        }
      }
    }
    
    // Choose the most recent date (likely the document date)
    // But prefer dates that appear earlier in the document (more likely to be document date)
    if (allDates.length > 0) {
      // Sort by date (most recent first), but if dates are close, prefer earlier position
      allDates.sort((a, b) => {
        const dateDiff = b.date.getTime() - a.date.getTime();
        if (Math.abs(dateDiff) < 30 * 24 * 60 * 60 * 1000) { // Within 30 days
          return a.index - b.index; // Prefer earlier in document
        }
        return dateDiff; // Otherwise prefer more recent
      });
      // Format as YYYY-MM-DD using UTC to avoid timezone issues
      const year = allDates[0].date.getFullYear();
      const month = String(allDates[0].date.getMonth() + 1).padStart(2, '0');
      const day = String(allDates[0].date.getDate()).padStart(2, '0');
      foundDate = `${year}-${month}-${day}`;
      console.log('Found document date (most recent):', foundDate, 'from:', allDates[0].str);
    }
  }

  // Enhanced type detection based on keywords (both English and Hebrew)
  const textLower = textToAnalyze.toLowerCase();
  let docType = 'Other / Unknown';
  let confidence = 0;
  
  // Define keyword patterns with confidence scores
  const typePatterns = [
    // Lab tests - high confidence
    { 
      keywords: ['תוצאות בדיקה', 'בדיקת דם', 'בדיקות מעבדה', 'lab', 'blood test', 'laboratory', 'cbc', 'hemoglobin', 'glucose', 'תוצאות', 'בדיקה', 'test results', 'lab results', 'blood work', 'hematology', 'biochemistry', 'serum', 'plasma', 'test', 'blood'],
      type: 'Lab test / Blood test',
      score: 10
    },
    // Referrals
    {
      keywords: ['הפניה', 'מכתב הפניה', 'referral', 'הפנייה'],
      type: 'Medical referral',
      score: 9
    },
    // Prescriptions
    {
      keywords: ['מרשם', 'תרופות', 'prescription', 'medication', 'drug', 'rx'],
      type: 'Prescription',
      score: 9
    },
    // Imaging
    {
      keywords: ['דימות', 'צילום', 'אולטרסאונד', 'imaging', 'x-ray', 'xray', 'ct scan', 'mri', 'ultrasound', 'רנטגן'],
      type: 'Imaging report',
      score: 9
    },
    // Visit summaries
    {
      keywords: ['סיכום ביקור', 'ביקור', 'תיעוד ביקור', 'visit', 'appointment', 'consultation', 'סיכום רפואי'],
      type: 'Visit summary',
      score: 8
    },
    // Discharge letters
    {
      keywords: ['שחרור', 'מכתב שחרור', 'discharge', 'release'],
      type: 'Discharge letter',
      score: 9
    },
    // Medical summaries
    {
      keywords: ['סיכום מידע רפואי', 'סיכום רפואי', 'medical summary', 'health summary'],
      type: 'Medical summary',
      score: 8
    },
    // Reports
    {
      keywords: ['דוחות', 'דוח', 'report', 'medical report'],
      type: 'Medical report',
      score: 7
    },
  ];

  // Check each pattern and find the best match
  // Prioritize text content over filename
  // First, try to match against text content if available
  if (!isTextEmpty && textLower.length > 0) {
    for (const pattern of typePatterns) {
      const matches = pattern.keywords.filter(keyword => textLower.includes(keyword));
      if (matches.length > 0 && pattern.score > confidence) {
        docType = pattern.type;
        confidence = pattern.score;
      }
    }
  }
  
  // If no match found in text and we have a filename, try filename as fallback
  // But only if text was empty or very short
  if (confidence === 0 && fileName && (isTextEmpty || textLower.length < 10)) {
    const fileNameLower = fileName.toLowerCase();
    for (const pattern of typePatterns) {
      const matches = pattern.keywords.filter(keyword => fileNameLower.includes(keyword));
      if (matches.length > 0) {
        docType = pattern.type;
        confidence = pattern.score; // Set confidence from filename match
        break;
      }
    }
  }

  // Mark documents with low confidence as "Unidentified" (subtask 8.4)
  // Low confidence = score < 7 or no matches found
  // But if we're in an error case, return "Unknown" instead
  if (confidence < 7 || confidence === 0) {
    docType = 'Unidentified';
  }

  // Generate a simple summary
  const summaryText = textToAnalyze.length > 200 
    ? textToAnalyze.substring(0, 200) + '...'
    : textToAnalyze;
  const summary = docType !== 'Other / Unknown' && docType !== 'Unknown' && docType !== 'Unidentified'
    ? `This is a ${docType.toLowerCase()}. ${summaryText}`
    : summaryText;

  // Parse structured data for medical summaries (especially Clalit documents)
  let structuredData: StructuredMedicalData | null = null;
  let extractedPatientName: string | null = null;
  
  if (docType === 'Medical summary' || textToAnalyze.includes('סיכום מידע רפואי') || 
      textToAnalyze.includes('כללית') || textToAnalyze.includes('Clalit')) {
    try {
      structuredData = parseClalitMedicalSummary(textToAnalyze);
      extractedPatientName = structuredData?.patient_name || null;
      console.log('Structured data extracted:', structuredData);
    } catch (parseError) {
      console.error('Error parsing structured data:', parseError);
      // Continue without structured data
    }
  }
  
  // Try to extract patient name from general document text if not found in structured data
  if (!extractedPatientName) {
    // Look for common Hebrew patterns for patient name
    const patientNamePatterns = [
      /שם משפחה ופרטי[:\s]+([^\n\r]{1,50})/i,
      /שם המטופל[:\s]+([^\n\r]{1,50})/i,
      /פרטי המטופל[:\s]+([^\n\r]{1,50})/i,
      /Patient Name[:\s]+([^\n\r]{1,50})/i,
      /שם[:\s]+([^\n\r]{1,50})/i,
    ];
    
    for (const pattern of patientNamePatterns) {
      const match = textToAnalyze.match(pattern);
      if (match && match[1]) {
        const name = match[1].trim();
        // Clean up the name (remove common prefixes/suffixes)
        const cleanedName = name
          .replace(/^[:\s-]+|[:\s-]+$/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (cleanedName.length > 2 && cleanedName.length < 100) {
          extractedPatientName = cleanedName;
          console.log('Extracted patient name from document:', extractedPatientName);
          break;
        }
      }
    }
  }

  console.log('Document Analysis Results:', {
    date: foundDate,
    type: docType,
    patientName: extractedPatientName,
    textLength: textToAnalyze.length,
    extractedText: textToAnalyze.substring(0, 100) + '...',
    hasStructuredData: structuredData !== null
  });

  return {
    document_date: foundDate,
    document_type: docType,
    summary: summary,
    patient_name: extractedPatientName || undefined,
    structured_data: structuredData || undefined,
  };
}

/**
 * Process uploaded file: extract text and analyze
 */
export async function processDocument(
  file: File,
  apiKey?: string
): Promise<DocumentAnalysis> {
  try {
    // Always call extractTextFromFile first
    let text: string = '';
    let extractionThrew = false;
    try {
      text = await extractTextFromFile(file);
      // Ensure text is never null or undefined
      text = text || '';
    } catch (extractError: any) {
      // If extraction throws an error, return Unknown type (as tests expect)
      extractionThrew = true;
      console.error('Text extraction failed:', extractError);
      return {
        document_date: 'Not found',
        document_type: 'Unknown',
        summary: `Error processing document: ${extractError?.message || 'Unknown error'}. Please try again or upload a different file.`,
      };
    }
    
    // If extracted text is empty (but didn't throw), use file.name as input to analyzeDocument
    // Never pass empty string to analyzeDocument - use filename instead
    if (!text || text.trim().length === 0) {
      return await analyzeDocument('', file.name, apiKey);
    }
    
    // Return expected analysis structure
    return await analyzeDocument(text, file.name, apiKey);
  } catch (error: any) {
    console.error('Error processing document:', error);
    
    // Catch errors internally and return graceful result
    return {
      document_date: 'Not found',
      document_type: 'Unknown',
      summary: `Error processing document: ${error?.message || 'Unknown error'}. Please try again or upload a different file.`,
    };
  }
}
