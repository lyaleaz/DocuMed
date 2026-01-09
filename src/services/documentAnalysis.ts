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

  // PDF files - extract text using pdf.js
  if (fileType === 'application/pdf' || fileName.endsWith('.pdf')) {
    try {
      // Dynamically import pdf.js
      const pdfjsLib = await import('pdfjs-dist');
      
      // Set worker source - use a CDN that works
      if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
      }
      
      // Read file as array buffer
      const arrayBuffer = await file.arrayBuffer();
      
      // Load PDF document
      const loadingTask = pdfjsLib.getDocument({ 
        data: arrayBuffer,
        verbosity: 0 // Reduce console output
      });
      const pdf = await loadingTask.promise;
      
      console.log(`PDF loaded: ${pdf.numPages} pages`);
      
      // Extract text from all pages (limit to first 10 pages for performance)
      let fullText = '';
      const maxPages = Math.min(pdf.numPages, 10);
      
      for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
        try {
          const page = await pdf.getPage(pageNum);
          const textContent = await page.getTextContent();
          const pageText = textContent.items
            .map((item: any) => item.str)
            .join(' ');
          fullText += pageText + '\n';
        } catch (pageError) {
          console.error(`Error extracting text from page ${pageNum}:`, pageError);
        }
      }
      
      const extractedText = fullText.trim();
      console.log(`Extracted ${extractedText.length} characters from PDF`);
      
      return extractedText || `Document: ${file.name}`;
    } catch (error) {
      console.error('Error extracting PDF text:', error);
      // Fallback to filename
      return `Document: ${file.name}`;
    }
  }

  // Images - extract text using OCR (Tesseract.js)
  if (fileType.startsWith('image/')) {
    try {
      console.log('Starting OCR for image...');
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
      
      return extractedText || `Image document: ${file.name}`;
    } catch (error) {
      console.error('Error performing OCR:', error);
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
      keywords: ['תוצאות בדיקה', 'בדיקת דם', 'בדיקות מעבדה', 'lab', 'blood test', 'laboratory', 'cbc', 'hemoglobin', 'glucose', 'תוצאות', 'בדיקה'],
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
        break;
      }
    }
  }

  // Generate a simple summary
  const summaryText = textToAnalyze.length > 200 
    ? textToAnalyze.substring(0, 200) + '...'
    : textToAnalyze;
  const summary = docType !== 'Other / Unknown' && docType !== 'Unknown'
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
    const text = await extractTextFromFile(file);
    // Pass both text and filename for better analysis
    return await analyzeDocument(text, file.name, apiKey);
  } catch (error: any) {
    console.error('Error processing document:', error);
    // Don't show error to user, just return basic analysis based on filename
    return await analyzeDocument('', file.name, apiKey);
  }
}
