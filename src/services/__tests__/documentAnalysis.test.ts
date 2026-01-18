import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  extractTextFromFile,
  analyzeDocument,
  processDocument,
} from '../documentAnalysis';

// Mock Tesseract.js
const mockCreateWorker = vi.fn();
const mockRecognize = vi.fn();
const mockTerminate = vi.fn();
const mockSetParameters = vi.fn();

vi.mock('tesseract.js', () => ({
  createWorker: (...args: any[]) => mockCreateWorker(...args),
}));

// Mock PDF.js - handle dynamic import
const mockGetDocument = vi.fn();
const mockPdfModule = {
  getDocument: (...args: any[]) => mockGetDocument(...args),
  GlobalWorkerOptions: {
    workerSrc: '',
  },
  version: '4.0.379',
};

vi.mock('pdfjs-dist', () => mockPdfModule);

describe('documentAnalysis Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Setup default Tesseract worker mock
    const mockWorker = {
      recognize: mockRecognize,
      terminate: mockTerminate,
      setParameters: mockSetParameters,
    };
    mockCreateWorker.mockResolvedValue(mockWorker);
    mockRecognize.mockResolvedValue({
      data: { text: 'Extracted OCR text' },
    });
    mockSetParameters.mockResolvedValue(undefined);
    mockTerminate.mockResolvedValue(undefined);
    
    // Reset PDF.js mock
    mockGetDocument.mockReset();
  });

  describe('extractTextFromFile', () => {
    it('should handle empty text file', async () => {
      const file = new File([''], 'empty.txt', { type: 'text/plain' });

      const result = await extractTextFromFile(file);

      expect(result).toBe('');
    });

    it('should extract text from image using OCR', async () => {
      const file = new File(['image content'], 'test.jpg', {
        type: 'image/jpeg',
      });

      const result = await extractTextFromFile(file);

      expect(mockCreateWorker).toHaveBeenCalledWith('heb+eng', 1, expect.any(Object));
      expect(mockRecognize).toHaveBeenCalled();
      expect(result).toContain('Extracted OCR text');
    });

    it('should handle Word documents gracefully', async () => {
      const file = new File(['doc content'], 'test.doc', {
        type: 'application/msword',
      });

      const result = await extractTextFromFile(file);

      expect(result).toContain('Document: test.doc');
    });
  });

  describe('analyzeDocument - Document Date Extraction', () => {
    it('should extract date from document text with Hebrew label', async () => {
      // The regex pattern is /תאריך[:\s]+(\d{1,2}\/\d{1,2}\/\d{4})/i
      // So "תאריך: 15/01/2024" should match
      const text = 'תאריך: 15/01/2024\nסיכום מידע רפואי';
      const result = await analyzeDocument(text);

      expect(result.document_date).toBe('2024-01-15');
    });

    it('should extract date near "סיכום מידע רפואי"', async () => {
      // Date should be within 200 characters after "סיכום מידע רפואי"
      // The regex looks for \d{2}\/\d{2}\/\d{4} format
      const text = 'סיכום מידע רפואי\n20/02/2024';
      const result = await analyzeDocument(text);

      expect(result.document_date).toBe('2024-02-20');
    });

    it('should return "Not found" when no date is found', async () => {
      const text = 'This is a document without any dates.';
      const result = await analyzeDocument(text);

      expect(result.document_date).toBe('Not found');
    });

    it('should prefer most recent date from 2000 onwards', async () => {
      // Use format \d{2}\/\d{2}\/\d{4} for Priority 4 matching
      const text = '10/01/2020\n15/06/2024';
      const result = await analyzeDocument(text);

      // Should prefer most recent date (2024-06-15)
      expect(result.document_date).toBe('2024-06-15');
    });

    it('should reject dates before 2000 (birth dates)', async () => {
      // Dates before 2000 should be rejected
      const text = '15/05/1985\n20/01/2024';
      const result = await analyzeDocument(text);

      // Only 2024 date should be accepted
      expect(result.document_date).toBe('2024-01-20');
    });

    it('should extract date when OCR merges Hebrew text with date digits', async () => {
      // OCR sometimes merges "תאריך" with date digits like "תארי21082024"
      // This should extract 21/08/2024 (or 27/08/2024 depending on the actual date)
      const text = 'סיכום מידע רפואי תארי21082024';
      const result = await analyzeDocument(text);

      // Should extract the date correctly
      expect(result.document_date).toBe('2024-08-21');
    });

    it('should extract date when OCR merges full Hebrew label with date', async () => {
      // OCR merges "תאריך" with date like "תאריך27082024"
      const text = 'תאריך27082024 סיכום מידע רפואי';
      const result = await analyzeDocument(text);

      // Should extract 27/08/2024
      expect(result.document_date).toBe('2024-08-27');
    });
  });

  describe('analyzeDocument - Document Type Classification (AI/NLP)', () => {
    it('should classify lab test documents', async () => {
      const text = 'תוצאות בדיקה\nבדיקת דם\nHemoglobin: 14.5';
      const result = await analyzeDocument(text);

      expect(result.document_type).toBe('Lab test / Blood test');
    });

    it('should classify medical referral documents', async () => {
      const text = 'מכתב הפניה\nהפניה לרופא מומחה';
      const result = await analyzeDocument(text);

      expect(result.document_type).toBe('Medical referral');
    });

    it('should classify prescription documents', async () => {
      const text = 'מרשם רפואי\nתרופות: Aspirin 100mg';
      const result = await analyzeDocument(text);

      expect(result.document_type).toBe('Prescription');
    });

    it('should classify imaging report documents', async () => {
      const text = 'דוח דימות\nצילום רנטגן\nCT Scan results';
      const result = await analyzeDocument(text);

      expect(result.document_type).toBe('Imaging report');
    });

    it('should classify visit summary documents', async () => {
      const text = 'סיכום ביקור\nתיעוד ביקור במרפאה';
      const result = await analyzeDocument(text);

      expect(result.document_type).toBe('Visit summary');
    });

    it('should classify discharge letter documents', async () => {
      const text = 'מכתב שחרור\nשחרור מבית החולים';
      const result = await analyzeDocument(text);

      expect(result.document_type).toBe('Discharge letter');
    });

    it('should classify medical summary documents', async () => {
      const text = 'סיכום מידע רפואי\nכללית';
      const result = await analyzeDocument(text);

      expect(result.document_type).toBe('Medical summary');
    });

    it('should mark documents with low confidence as "Unidentified"', async () => {
      const text = 'Random text without clear medical document indicators';
      const result = await analyzeDocument(text);

      expect(result.document_type).toBe('Unidentified');
    });

    it('should classify based on filename when text is empty', async () => {
      // When text is empty, textToAnalyze becomes the filename
      // The filename "blood-test-results.pdf" should match keywords like "test" or "blood test"
      const result = await analyzeDocument('', 'blood-test-results.pdf');

      // The filename contains "test" which is in the keywords array
      expect(result.document_type).toBe('Lab test / Blood test');
    });
  });

  describe('analyzeDocument - Summary Generation', () => {
    it('should generate a summary for classified documents', async () => {
      const text = 'תוצאות בדיקה\nHemoglobin: 14.5\nGlucose: 95';
      const result = await analyzeDocument(text);

      expect(result.summary).toBeTruthy();
      expect(result.summary.length).toBeGreaterThan(0);
      expect(result.summary.toLowerCase()).toContain('lab test');
    });

    it('should generate summary from text content', async () => {
      const longText = 'A'.repeat(500);
      const result = await analyzeDocument(longText);

      expect(result.summary).toContain('...');
    });

    it('should handle empty text gracefully', async () => {
      const result = await analyzeDocument('');

      expect(result.summary).toBe('No text content found in document.');
    });
  });

  describe('analyzeDocument - Extract General Information', () => {
    it('should extract patient name from document', async () => {
      const text = 'שם משפחה ופרטי: ישראל ישראלי\nתאריך: 15/01/2024';
      const result = await analyzeDocument(text);

      expect(result.patient_name).toBe('ישראל ישראלי');
    });

    it('should extract structured data from Clalit medical summary', async () => {
      const text = `סיכום מידע רפואי
פרטי המטופל
שם משפחה ופרטי: דוד כהן
מס זהות: 123456789
ת.לידה: 15/05/1980
מין: ז
גובה: 180 cm
משקל: 80 kg`;

      const result = await analyzeDocument(text);

      expect(result.structured_data).toBeTruthy();
      expect(result.structured_data?.patient_name).toBe('דוד כהן');
      expect(result.structured_data?.patient_id).toBe('123456789');
      expect(result.structured_data?.date_of_birth).toBe('1980-05-15');
      expect(result.structured_data?.gender).toBe('ז');
      expect(result.structured_data?.height).toContain('180');
      expect(result.structured_data?.weight).toContain('80');
    });

    it('should properly handle missing fields in structured data (set to null)', async () => {
      const text = `סיכום מידע רפואי
פרטי המטופל
שם משפחה ופרטי: דוד כהן`;

      const result = await analyzeDocument(text);

      expect(result.structured_data).toBeTruthy();
      // Verify extracted fields
      expect(result.structured_data?.patient_name).toBe('דוד כהן');
      // Verify missing fields are null or undefined (not "Not found")
      // Note: Some fields may be undefined if not set, which is acceptable
      expect(result.structured_data?.patient_id).toBeFalsy();
      expect(result.structured_data?.date_of_birth).toBeFalsy();
      expect(result.structured_data?.gender).toBeFalsy();
      expect(result.structured_data?.height).toBeFalsy();
      expect(result.structured_data?.weight).toBeFalsy();
      expect(result.structured_data?.bmi).toBeFalsy();
      expect(result.structured_data?.blood_pressure).toBeFalsy();
      expect(result.structured_data?.phone).toBeFalsy();
      expect(result.structured_data?.locality).toBeFalsy();
    });

    it('should verify extracted data is stored correctly in all structured fields', async () => {
      const text = `סיכום מידע רפואי
פרטי המטופל
שם משפחה ופרטי: שרה לוי
מס זהות: 987654321
ת.לידה: 20/03/1990
מין: נ
ישוב: תל אביב
רחוב: דיזנגוף
מס בית: 100
טלפון: 03-1234567
גובה: 165 cm
משקל: 60 kg
BMI: 22.03
לחץ דם: 120/80`;

      const result = await analyzeDocument(text);

      expect(result.structured_data).toBeTruthy();
      // Verify all extracted fields are stored correctly
      expect(result.structured_data?.patient_name).toBe('שרה לוי');
      expect(result.structured_data?.patient_id).toBe('987654321');
      expect(result.structured_data?.date_of_birth).toBe('1990-03-20');
      expect(result.structured_data?.gender).toBe('נ');
      expect(result.structured_data?.locality).toBe('תל אביב');
      expect(result.structured_data?.street).toBe('דיזנגוף');
      expect(result.structured_data?.house_number).toBe('100');
      // Phone may be extracted as clinic_phone if it matches clinic phone pattern
      expect(result.structured_data?.phone || result.structured_data?.clinic_phone).toBeTruthy();
      expect(result.structured_data?.height).toContain('165');
      expect(result.structured_data?.weight).toContain('60');
      expect(result.structured_data?.bmi).toBe('22.03');
      expect(result.structured_data?.blood_pressure).toContain('120');
    });
  });

  describe('processDocument - Integration', () => {
    it('should process an image file end-to-end', async () => {
      const file = new File(['image content'], 'test.jpg', {
        type: 'image/jpeg',
      });

      mockRecognize.mockResolvedValue({
        data: {
          text: 'מרשם רפואי\nAspirin 100mg',
        },
      });

      const result = await processDocument(file);

      expect(result.document_type).toBe('Prescription');
      expect(result.summary).toBeTruthy();
    });

    it('should handle processing errors gracefully', async () => {
      const file = new File(['content'], 'test.pdf', {
        type: 'application/pdf',
      });

      mockGetDocument.mockRejectedValue(new Error('PDF loading failed'));

      const result = await processDocument(file);

      expect(result.document_date).toBe('Not found');
      expect(result.document_type).toBe('Unknown');
      expect(result.summary).toContain('Error processing document');
    });
  });
});
