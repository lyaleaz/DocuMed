/**
 * Medical Document Analysis Service
 * Uses NLP/AI to extract document date, type, and summary
 */

export interface DocumentAnalysis {
  document_date: string; // "YYYY-MM-DD" or "Not found"
  document_type: string;
  summary: string;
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
export async function extractTextFromFile(file: File): Promise<string> {
  const fileType = file.type;
  const fileName = file.name.toLowerCase();

  // Text files
  if (fileType.startsWith('text/') || fileName.endsWith('.txt')) {
    try {
      return await file.text();
    } catch (error) {
      console.error('Error reading text file:', error);
      return '';
    }
  }

  // PDF files - extract text using pdf.js, then OCR if needed
  if (fileType === 'application/pdf' || fileName.endsWith('.pdf')) {
    try {
      console.log('=== PDF FILE DETECTED ===');
      console.log(`File: ${file.name}, Type: ${fileType}, Size: ${file.size} bytes`);
      console.log('Starting PDF processing (text extraction + OCR)...');
      
      // Dynamically import pdf.js
      const pdfjsLib = await import('pdfjs-dist');
      
      // Set worker source - use CDN for better compatibility with Vite
      if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
        const version = pdfjsLib.version || '4.0.379';
        // Use CDN worker - more reliable than trying to bundle it
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${version}/pdf.worker.min.js`;
        console.log(`Using PDF.js worker from CDN: version ${version}`);
      }
      
      console.log('PDF.js worker configured:', pdfjsLib.GlobalWorkerOptions.workerSrc);
      
      // Verify worker is accessible (optional check)
      try {
        const workerResponse = await fetch(pdfjsLib.GlobalWorkerOptions.workerSrc, { method: 'HEAD' });
        if (!workerResponse.ok) {
          console.warn('PDF.js worker may not be accessible, but continuing anyway');
        }
      } catch (workerError) {
        console.warn('Could not verify PDF.js worker accessibility:', workerError);
        // Continue anyway - the worker might still work
      }
      
      // Read file as array buffer
      const arrayBuffer = await file.arrayBuffer();
      console.log(`PDF file size: ${arrayBuffer.byteLength} bytes`);
      
      // Load PDF document with better options for text extraction
      const loadingTask = pdfjsLib.getDocument({ 
        data: arrayBuffer,
        verbosity: 0, // Reduce console output
        useSystemFonts: true, // Better font handling
        standardFontDataUrl: undefined, // Disable standard font data for faster loading
        disableFontFace: false, // Allow font loading for better text extraction
        disableAutoFetch: false, // Allow auto-fetching resources
        disableStream: false // Allow streaming
      });
      
      // Add timeout for PDF loading (30 seconds)
      const loadingPromise = loadingTask.promise;
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('PDF loading timeout after 30 seconds')), 30000)
      );
      
      const pdf = await Promise.race([loadingPromise, timeoutPromise]) as any;
      console.log(`PDF loaded successfully: ${pdf.numPages} pages`);
      
      if (pdf.numPages === 0) {
        console.warn('PDF has no pages');
        return `Document: ${file.name} (empty PDF)`;
      }
      
      // Helper function to check if text is meaningful (not just metadata)
      const isMeaningfulText = (text: string): boolean => {
        if (!text || text.trim().length < 50) return false;
        // Check if text contains actual words (not just numbers/symbols)
        const wordCount = text.split(/\s+/).filter(word => word.length > 2).length;
        return wordCount >= 10; // At least 10 meaningful words
      };
      
      // Step 1: Try text extraction first (for text-based PDFs)
      let fullText = '';
      const maxPages = Math.min(pdf.numPages, 10);
      console.log(`Extracting text from ${maxPages} pages...`);
      
      for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
        try {
          console.log(`Processing page ${pageNum}/${maxPages}...`);
          const page = await pdf.getPage(pageNum);
          
          // Try getTextContent first (for text-based PDFs)
          const textContent = await page.getTextContent();
          
          // Extract text items and join them with proper spacing
          let pageText = '';
          
          if (textContent.items && textContent.items.length > 0) {
            // Build text with proper spacing based on item positions
            let lastY = -1;
            let lineText = '';
            
            for (const item of textContent.items) {
              const str = typeof item === 'string' ? item : (item.str || '');
              const transform = typeof item === 'object' && item.transform ? item.transform : null;
              
              if (str && str.trim().length > 0) {
                // Check if this item is on a new line (different Y position)
                const currentY = transform && transform.length >= 5 ? transform[5] : 0;
                
                if (lastY !== -1 && Math.abs(currentY - lastY) > 5) {
                  // New line detected
                  if (lineText.trim().length > 0) {
                    pageText += lineText.trim() + ' ';
                    lineText = '';
                  }
                }
                
                lineText += str + ' ';
                lastY = currentY;
              }
            }
            
            // Add remaining line text
            if (lineText.trim().length > 0) {
              pageText += lineText.trim();
            }
            
            // Fallback: if position-based extraction didn't work, use simple join
            if (pageText.trim().length === 0) {
              pageText = textContent.items
                .map((item: any) => {
                  if (typeof item === 'string') {
                    return item;
                  }
                  return item.str || '';
                })
                .filter((text: string) => text.trim().length > 0)
                .join(' ');
            }
          }
          
          if (pageText.trim().length > 0) {
            fullText += pageText.trim() + '\n';
            console.log(`Page ${pageNum}: extracted ${pageText.length} characters`);
            console.log(`Page ${pageNum} text preview:`, pageText.substring(0, 100));
          } else {
            console.warn(`Page ${pageNum}: no text found - may be image-based`);
          }
        } catch (pageError: any) {
          console.error(`Error extracting text from page ${pageNum}:`, pageError);
          // Continue with next page
        }
      }
      
      const extractedText = fullText.trim();
      console.log(`PDF text extraction complete: ${extractedText.length} total characters extracted`);
      console.log('Extracted text preview (first 200 chars):', extractedText.substring(0, 200));
      
      // Step 2: Run OCR if text extraction is empty or not meaningful
      // Tesseract.js cannot process PDFs directly - we must convert pages to images first
      const shouldRunOCR = extractedText.length === 0 || !isMeaningfulText(extractedText);
      
      if (shouldRunOCR) {
        console.log('Text extraction is empty or not meaningful (< 50 chars or < 10 words)');
        console.log('Running OCR on all PDF pages...');
        
        try {
          // Import Tesseract for OCR
          console.log('Importing Tesseract.js...');
          const Tesseract = await import('tesseract.js');
          console.log('Tesseract.js imported successfully');
          
          // Process ALL pages when text extraction failed
          const ocrMaxPages = pdf.numPages;
          console.log(`Processing ${ocrMaxPages} pages with OCR`);
          
          let ocrText = '';
          
          for (let pageNum = 1; pageNum <= ocrMaxPages; pageNum++) {
            try {
              console.log(`[Page ${pageNum}/${ocrMaxPages}] Starting OCR processing...`);
              
              // Get PDF page
              console.log(`[Page ${pageNum}] Getting PDF page...`);
              const page = await pdf.getPage(pageNum);
              console.log(`[Page ${pageNum}] PDF page loaded`);
              
              // Get viewport with scale 2.0 for better OCR quality
              const scale = 2.0;
              console.log(`[Page ${pageNum}] Creating viewport with scale ${scale}...`);
              const viewport = page.getViewport({ scale });
              console.log(`[Page ${pageNum}] Viewport created: ${viewport.width}x${viewport.height}`);
              
              // Create canvas element
              console.log(`[Page ${pageNum}] Creating canvas element...`);
              const canvas = document.createElement('canvas');
              canvas.height = viewport.height;
              canvas.width = viewport.width;
              console.log(`[Page ${pageNum}] Canvas created: ${canvas.width}x${canvas.height}`);
              
              // Get canvas context
              const context = canvas.getContext('2d');
              if (!context) {
                console.error(`[Page ${pageNum}] Could not get canvas context`);
                continue;
              }
              console.log(`[Page ${pageNum}] Canvas context obtained`);
              
              // Render PDF page to canvas
              console.log(`[Page ${pageNum}] Rendering PDF page to canvas...`);
              const renderContext = {
                canvasContext: context,
                viewport: viewport
              };
              
              await page.render(renderContext).promise;
              console.log(`[Page ${pageNum}] Page rendered to canvas successfully`);
              
              // Convert canvas to PNG data URL
              console.log(`[Page ${pageNum}] Converting canvas to PNG data URL...`);
              const imageDataUrl = canvas.toDataURL('image/png');
              console.log(`[Page ${pageNum}] Data URL created (length: ${imageDataUrl.length} chars)`);
              console.log(`[Page ${pageNum}] Data URL preview: ${imageDataUrl.substring(0, 50)}...`);
              
              // Perform OCR on the data URL string
              console.log(`[Page ${pageNum}] Starting Tesseract OCR recognition...`);
              console.log(`[Page ${pageNum}] Passing data URL string to Tesseract.recognize()`);
              const { data: { text } } = await Tesseract.recognize(imageDataUrl, 'eng+heb', {
                logger: (m: any) => {
                  if (m.status === 'recognizing text') {
                    console.log(`[Page ${pageNum}] OCR Progress: ${Math.round(m.progress * 100)}%`);
                  }
                }
              });
              console.log(`[Page ${pageNum}] Tesseract OCR executed successfully`);
              
              if (text && text.trim().length > 0) {
                ocrText += text.trim() + '\n';
                console.log(`[Page ${pageNum}] OCR extracted ${text.length} characters`);
                console.log(`[Page ${pageNum}] OCR text preview:`, text.substring(0, 100));
              } else {
                console.warn(`[Page ${pageNum}] OCR returned no text`);
              }
            } catch (pageError: any) {
              console.error(`[Page ${pageNum}] Error processing page for OCR:`, pageError);
              console.error(`[Page ${pageNum}] Error details:`, {
                message: pageError?.message,
                stack: pageError?.stack
              });
              // Continue with next page
            }
          }
          
          // Concatenate OCR results from all pages
          const ocrTextTrimmed = ocrText.trim();
          console.log(`OCR extraction complete: ${ocrTextTrimmed.length} total characters from all ${ocrMaxPages} pages`);
          console.log('OCR text preview (first 200 chars):', ocrTextTrimmed.substring(0, 200));
          
          if (ocrTextTrimmed.length > 0) {
            console.log('Using OCR result (text extraction was empty or not meaningful)');
            return ocrTextTrimmed;
          } else {
            console.warn('OCR found no text from any page');
            return '';
          }
        } catch (ocrError: any) {
          console.error('Error performing OCR on PDF:', ocrError);
          console.error('OCR error details:', {
            message: ocrError?.message,
            stack: ocrError?.stack
          });
          // Return extracted text if available, otherwise empty
          if (extractedText.length > 0) {
            console.log('Falling back to text extraction result due to OCR error');
            return extractedText;
          }
          return '';
        }
      } else {
        // Text extraction was successful and meaningful, no need for OCR
        console.log('Text extraction was successful and meaningful, skipping OCR');
        return extractedText;
      }
    } catch (error: any) {
      console.error('Error extracting PDF text with PDF.js:', error);
      console.error('Error details:', {
        message: error?.message,
        stack: error?.stack,
        name: error?.name
      });
      
      // Try OCR as fallback if PDF.js fails
      // Convert PDF pages to images first, then run OCR
      console.log('PDF.js failed, attempting OCR fallback (converting pages to images)...');
      try {
        console.log('Importing pdf.js for fallback...');
        const pdfjsLib = await import('pdfjs-dist');
        console.log('Reading file as array buffer...');
        const arrayBuffer = await file.arrayBuffer();
        
        // Set worker source if not already set
        if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
          const version = pdfjsLib.version || '4.0.379';
          pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${version}/pdf.worker.min.js`;
          console.log(`PDF.js worker configured for fallback: version ${version}`);
        }
        
        // Try to load PDF again for OCR
        console.log('Loading PDF document for OCR fallback...');
        const loadingTask = pdfjsLib.getDocument({ 
          data: arrayBuffer,
          verbosity: 0
        });
        const pdf = await loadingTask.promise;
        console.log(`PDF loaded for fallback: ${pdf.numPages} pages`);
        
        if (pdf.numPages > 0) {
          console.log('Importing Tesseract.js for fallback OCR...');
          const Tesseract = await import('tesseract.js');
          console.log('Tesseract.js imported for fallback');
          
          // Process ALL pages in fallback
          const ocrMaxPages = pdf.numPages;
          console.log(`Processing all ${ocrMaxPages} pages with OCR fallback`);
          let ocrText = '';
          
          for (let pageNum = 1; pageNum <= ocrMaxPages; pageNum++) {
            try {
              console.log(`[Fallback Page ${pageNum}/${ocrMaxPages}] Starting OCR processing...`);
              
              console.log(`[Fallback Page ${pageNum}] Getting PDF page...`);
              const page = await pdf.getPage(pageNum);
              console.log(`[Fallback Page ${pageNum}] PDF page loaded`);
              
              // Get viewport with scale 2.0
              const scale = 2.0;
              console.log(`[Fallback Page ${pageNum}] Creating viewport with scale ${scale}...`);
              const viewport = page.getViewport({ scale });
              console.log(`[Fallback Page ${pageNum}] Viewport created: ${viewport.width}x${viewport.height}`);
              
              // Create canvas element
              console.log(`[Fallback Page ${pageNum}] Creating canvas element...`);
              const canvas = document.createElement('canvas');
              canvas.height = viewport.height;
              canvas.width = viewport.width;
              console.log(`[Fallback Page ${pageNum}] Canvas created: ${canvas.width}x${canvas.height}`);
              
              const context = canvas.getContext('2d');
              if (!context) {
                console.error(`[Fallback Page ${pageNum}] Could not get canvas context`);
                continue;
              }
              console.log(`[Fallback Page ${pageNum}] Canvas context obtained`);
              
              // Render PDF page to canvas
              console.log(`[Fallback Page ${pageNum}] Rendering PDF page to canvas...`);
              await page.render({
                canvasContext: context,
                viewport: viewport
              }).promise;
              console.log(`[Fallback Page ${pageNum}] Page rendered to canvas successfully`);
              
              // Convert canvas to PNG data URL
              console.log(`[Fallback Page ${pageNum}] Converting canvas to PNG data URL...`);
              const imageDataUrl = canvas.toDataURL('image/png');
              console.log(`[Fallback Page ${pageNum}] Data URL created (length: ${imageDataUrl.length} chars)`);
              
              // Perform OCR on the data URL string
              console.log(`[Fallback Page ${pageNum}] Starting Tesseract OCR recognition...`);
              console.log(`[Fallback Page ${pageNum}] Passing data URL string to Tesseract.recognize()`);
              const { data: { text } } = await Tesseract.recognize(imageDataUrl, 'eng+heb', {
                logger: (m: any) => {
                  if (m.status === 'recognizing text') {
                    console.log(`[Fallback Page ${pageNum}] OCR Progress: ${Math.round(m.progress * 100)}%`);
                  }
                }
              });
              console.log(`[Fallback Page ${pageNum}] Tesseract OCR executed successfully`);
              
              if (text && text.trim().length > 0) {
                ocrText += text.trim() + '\n';
                console.log(`[Fallback Page ${pageNum}] OCR extracted ${text.length} characters`);
                console.log(`[Fallback Page ${pageNum}] OCR text preview:`, text.substring(0, 100));
              } else {
                console.warn(`[Fallback Page ${pageNum}] OCR returned no text`);
              }
            } catch (pageError) {
              console.error(`[Fallback Page ${pageNum}] Error processing page for OCR:`, pageError);
            }
          }
          
          // Concatenate OCR results from all pages
          const ocrTextTrimmed = ocrText.trim();
          console.log(`OCR fallback complete: ${ocrTextTrimmed.length} total characters from all ${ocrMaxPages} pages`);
          
          if (ocrTextTrimmed.length > 0) {
            console.log(`OCR fallback successful: ${ocrTextTrimmed.length} characters extracted`);
            return ocrTextTrimmed;
          } else {
            console.warn('OCR fallback found no text from any page');
          }
        }
      } catch (ocrError: any) {
        console.error('OCR fallback also failed:', ocrError);
        console.error('OCR fallback error details:', {
          message: ocrError?.message,
          stack: ocrError?.stack
        });
      }
      
      // If all methods fail, return empty string (will trigger filename-based analysis)
      return '';
    }
  }

  // Images - extract text using OCR (Tesseract.js)
  // Support: jpg, jpeg, png, and other image types
  if (fileType.startsWith('image/') || 
      fileName.endsWith('.jpg') || 
      fileName.endsWith('.jpeg') || 
      fileName.endsWith('.png') ||
      fileName.endsWith('.gif') ||
      fileName.endsWith('.bmp') ||
      fileName.endsWith('.webp')) {
    try {
      console.log('Starting OCR for image file...');
      // Dynamically import Tesseract
      const Tesseract = await import('tesseract.js');
      
      // Perform OCR with both English and Hebrew
      const { data: { text } } = await Tesseract.recognize(file, 'eng+heb', {
        logger: (m: any) => {
          // Log progress
          if (m.status === 'recognizing text') {
            console.log(`OCR Progress: ${Math.round(m.progress * 100)}%`);
          }
        }
      });
      
      const extractedText = text.trim();
      console.log(`OCR extracted ${extractedText.length} characters from image`);
      console.log('OCR text preview (first 200 chars):', extractedText.substring(0, 200));
      
      return extractedText || `Image document: ${file.name}`;
    } catch (error) {
      console.error('Error performing OCR on image:', error);
      // Fallback to filename
      return `Image document: ${file.name}`;
    }
  }

  // For other file types, try to read as text or use filename
  try {
    if (fileType.includes('word') || fileName.endsWith('.doc') || fileName.endsWith('.docx')) {
      // Word documents - can't extract text without a library
      return `Document: ${file.name}`;
    }
    // Try to read as text as fallback
    return await file.text();
  } catch (error) {
    // If all else fails, use filename
    return `Document: ${file.name}`;
  }
}

/**
 * Analyze medical document using AI/NLP
 * This function should call your AI service (OpenAI, Claude, etc.)
 */
export async function analyzeDocument(
  documentText: string,
  fileName?: string,
  apiKey?: string
): Promise<DocumentAnalysis> {
  // If no text but we have filename, use filename for analysis
  const textToAnalyze = documentText && documentText.trim().length > 0 
    ? documentText 
    : fileName || '';

  if (!textToAnalyze || textToAnalyze.trim().length === 0) {
    return {
      document_date: 'Not found',
      document_type: 'Unknown',
      summary: 'No text content found in document.',
    };
  }

  // Replace placeholder in prompt
  const prompt = ANALYSIS_PROMPT.replace('{{document_text}}', documentText);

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

  // Enhanced date extraction with multiple patterns
  const datePatterns = [
    // DD/MM/YYYY or MM/DD/YYYY
    /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g,
    // YYYY-MM-DD
    /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g,
    // MM/YYYY
    /\b(\d{1,2})\/(\d{4})\b/g,
    // DD.MM.YYYY
    /\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/g,
    // YYYY/MM/DD
    /\b(\d{4})\/(\d{1,2})\/(\d{1,2})\b/g,
    // Hebrew date formats: DD/MM/YYYY with Hebrew text
    /\b(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})\b/g,
    // Dates with Hebrew month names
    /\b(\d{1,2})\s+(ינואר|פברואר|מרץ|מרס|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר)\s+(\d{4})\b/gi,
  ];

  let foundDate = 'Not found';
  const allDates: Array<{ date: Date; str: string }> = [];

  // Collect all potential dates
  for (const pattern of datePatterns) {
    const matches = textToAnalyze.matchAll(pattern);
    for (const match of matches) {
      try {
        let date: Date | null = null;
        const dateStr = match[0];
        
        // Try direct parsing first
        date = new Date(dateStr);
        
        // If that fails, try manual parsing for DD/MM/YYYY
        if (isNaN(date.getTime()) && dateStr.includes('/')) {
          const parts = dateStr.split('/').map(p => p.trim());
          if (parts.length === 3) {
            const day = parseInt(parts[0]);
            const month = parseInt(parts[1]);
            const year = parseInt(parts[2]);
            // Validate reasonable values
            if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900 && year <= 2100) {
              // Try DD/MM/YYYY first (common in Hebrew documents)
              date = new Date(year, month - 1, day);
              // If invalid, try MM/DD/YYYY
              if (isNaN(date.getTime()) || date.getDate() !== day) {
                date = new Date(year, day - 1, month);
              }
            }
          }
        }
        
        if (date && !isNaN(date.getTime()) && date.getFullYear() >= 1900 && date.getFullYear() <= 2100) {
          allDates.push({ date, str: dateStr });
        }
      } catch (e) {
        // Continue to next match
      }
    }
  }

  // Choose the most recent date (likely the document date)
  if (allDates.length > 0) {
    allDates.sort((a, b) => b.date.getTime() - a.date.getTime());
    foundDate = allDates[0].date.toISOString().split('T')[0];
  }

  // Enhanced type detection based on keywords (both English and Hebrew)
  const textLower = textToAnalyze.toLowerCase();
  let docType = 'Other / Unknown';
  let confidence = 0;
  
  // Define keyword patterns with confidence scores
  const typePatterns = [
    // Lab tests - high confidence
    { 
      keywords: ['תוצאות בדיקה', 'בדיקת דם', 'בדיקות מעבדה', 'lab', 'blood test', 'laboratory', 'cbc', 'hemoglobin', 'glucose', 'תוצאות', 'בדיקה', 'test results', 'lab results', 'blood work', 'hematology', 'biochemistry', 'serum', 'plasma'],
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
  for (const pattern of typePatterns) {
    const matches = pattern.keywords.filter(keyword => textLower.includes(keyword));
    if (matches.length > 0 && pattern.score > confidence) {
      docType = pattern.type;
      confidence = pattern.score;
    }
  }

  // If no match found, try filename
  if (confidence === 0 && fileName) {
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

  console.log('Document Analysis Results:', {
    date: foundDate,
    type: docType,
    textLength: textToAnalyze.length,
    extractedText: textToAnalyze.substring(0, 100) + '...'
  });

  return {
    document_date: foundDate,
    document_type: docType,
    summary: summary,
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
    console.log(`Processing document: ${file.name} (${file.type}, ${file.size} bytes)`);
    const text = await extractTextFromFile(file);
    console.log(`Extracted text length: ${text.length} characters`);
    console.log('Extracted text preview:', text.substring(0, 300));
    
    // Check if we got meaningful text (not just fallback message)
    // Only filter out obvious fallback messages, not short but valid text
    const isFallbackMessage = text.includes('Document:') && 
                              (text.includes('(empty PDF)') || 
                               text.includes('(no extractable text found)') ||
                               text.length < 30);
    
    if (isFallbackMessage) {
      console.warn('No meaningful text extracted, using filename for analysis');
      // Pass both text and filename for better analysis
      return await analyzeDocument('', file.name, apiKey);
    }
    
    // If text is empty or very short, still try to analyze with filename
    if (!text || text.trim().length === 0) {
      console.warn('Empty text extracted, using filename for analysis');
      return await analyzeDocument('', file.name, apiKey);
    }
    
    // Pass both text and filename for better analysis
    return await analyzeDocument(text, file.name, apiKey);
  } catch (error: any) {
    console.error('Error processing document:', error);
    console.error('Error details:', {
      message: error?.message,
      stack: error?.stack,
      name: error?.name
    });
    
    // Try to analyze with just filename if extraction fails
    try {
      return await analyzeDocument('', file.name, apiKey);
    } catch (analysisError) {
      console.error('Error in fallback analysis:', analysisError);
      // Return minimal analysis
      return {
        document_date: 'Not found',
        document_type: 'Unknown',
        summary: `Error processing document: ${error?.message || 'Unknown error'}. Please try again or upload a different file.`,
      };
    }
  }
}
