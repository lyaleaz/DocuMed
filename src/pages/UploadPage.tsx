import { useState, useRef, useEffect } from 'react';
import './UploadPage.css';
import logoImage from '../assets/logo.jpeg';
import type { User } from '../types/User';
import type { Clinic } from '../types/Clinic';
import { supabase } from '../supabaseClient';
import { processDocument } from '../services/documentAnalysis';

interface UploadPageProps {
  user: User;
  selectedClinicId?: number | string;
  onBack: () => void;
  onUploadSuccess?: () => void;
}

export default function UploadPage({ user, selectedClinicId, onBack, onUploadSuccess }: UploadPageProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedClinic, setSelectedClinic] = useState<Clinic | null>(null);
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const fetchClinics = async () => {
      try {
        const { data, error } = await supabase
          .from('clinic')
          .select('id, "clinic-name", address')
          .order('clinic-name', { ascending: true });

        if (error) throw error;

        if (data) {
          const mapped: Clinic[] = data.map((row: any) => ({
            id: row.id,
            name: row['clinic-name'] ?? 'מרפאה',
            address: row.address ?? null,
          }));
          setClinics(mapped);

          // If a clinic was pre-selected, set it
          if (selectedClinicId) {
            const clinic = mapped.find(c => c.id === selectedClinicId);
            if (clinic) {
              setSelectedClinic(clinic);
            }
          }
        }
      } catch (err: any) {
        console.error('Error fetching clinics:', err);
        setUploadError('שגיאה בטעינת המרפאות');
      }
    };

    fetchClinics();
  }, [selectedClinicId]);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validate file size (100MB limit)
      const maxSize = 100 * 1024 * 1024; // 100MB
      if (file.size > maxSize) {
        setUploadError('הקובץ גדול מדי. גודל מקסימלי: 100MB');
        return;
      }
      setSelectedFile(file);
      setUploadError(null);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    if (file) {
      const maxSize = 100 * 1024 * 1024;
      if (file.size > maxSize) {
        setUploadError('הקובץ גדול מדי. גודל מקסימלי: 100MB');
        return;
      }
      setSelectedFile(file);
      setUploadError(null);
    }
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setUploadError('אנא בחרו קובץ להעלאה');
      return;
    }

    if (!selectedClinic) {
      setUploadError('אנא בחרו מרפאה');
      return;
    }

    setUploading(true);
    setUploadError(null);
    setAnalyzing(true);

    try {
      // Step 1: Analyze document (OCR + NLP) to extract summary, date, and category
      console.log('Starting document analysis (OCR + NLP)...');
      let documentAnalysis = null;
      try {
        documentAnalysis = await processDocument(selectedFile);
        console.log('Document analysis complete:', {
          date: documentAnalysis.document_date,
          type: documentAnalysis.document_type,
          summaryLength: documentAnalysis.summary?.length || 0
        });
      } catch (analysisError: any) {
        console.error('Error during document analysis:', analysisError);
        // Continue with upload even if analysis fails
        console.warn('Continuing with upload despite analysis error');
      }
      setAnalyzing(false);

      // Step 2: Generate unique file path
      const fileExt = selectedFile.name.split('.').pop();
      const fileName = `${user.id}_${Date.now()}.${fileExt}`;
      const filePath = `${user.id}/${fileName}`;

      // Step 3: Upload file to Supabase Storage
      console.log('Uploading file to storage...');
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('documents')
        .upload(filePath, selectedFile, {
          cacheControl: '3600',
          upsert: false
        });

      if (uploadError) {
        // If bucket doesn't exist, create it
        if (uploadError.message.includes('not found')) {
          // Try to create the bucket (this might require admin privileges)
          const { error: createError } = await supabase.storage.createBucket('documents', {
            public: false,
            fileSizeLimit: 104857600, // 100MB
          });

          if (createError) {
            throw new Error('שגיאה ביצירת תיקיית המסמכים. אנא פנו למנהל המערכת.');
          }

          // Retry upload
          const { data: retryData, error: retryError } = await supabase.storage
            .from('documents')
            .upload(filePath, selectedFile);

          if (retryError) throw retryError;
        } else {
          throw uploadError;
        }
      }
      console.log('File uploaded to storage successfully');

      // Get public URL (or signed URL for private buckets)
      const { data: urlData } = supabase.storage
        .from('documents')
        .getPublicUrl(filePath);

      // Step 4: Prepare data for database insertion
      // Use the date extracted from the document scan (OCR/NLP), not the upload date
      // This is the date that appears in the document content itself
      const documentDateToSave = documentAnalysis?.document_date && documentAnalysis.document_date !== 'Not found'
        ? documentAnalysis.document_date  // Date found in document content
        : null; // No date found in document - save as null instead of upload date

      // Prepare file type and document category
      // type = the file type (e.g., "pdf", "png", "application/pdf", "image/png")
      // category = the document category from analysis (e.g., "Lab test / Blood test", "Medical referral")
      const fileTypeToSave = selectedFile.type || selectedFile.name.split('.').pop() || 'unknown';
      const documentCategoryToSave = documentAnalysis?.document_type || null;

      // Get the summary from analysis
      const summaryText = documentAnalysis?.summary || '';

      // Step 5: Save document metadata to database (including analysis results)
      console.log('Saving document to database with analysis results...');
      console.log('Document data:', {
        date: documentDateToSave,
        fileType: fileTypeToSave
      });

      // Insert data using only columns that exist in the database
      // Schema: id, name, date-upload, type, user_id, category, summary
      // user_id: The logged-in user who is uploading (patient uploading their own document)
      // documents.user_id is TEXT type, so convert to string
      // The patient name will come from users table based on this user_id (NOT from document extraction)
      console.log('Saving document for patient upload:');
      console.log('  - User ID (logged-in user):', user.id);
      console.log('  - User name (from logged-in user):', user.name);
      console.log('  - Document will be linked to this user, name will come from users table');
      
      const insertData: any = {
        user_id: String(user.id), // Save as string since documents.user_id is TEXT
        name: `${selectedFile.name}|${filePath}`, // Store filename and path in name column
        'date-upload': documentDateToSave, // Date extracted from document content
        type: fileTypeToSave, // File type (e.g., "application/pdf", "image/png")
        category: documentCategoryToSave, // Document category from analysis (e.g., "Lab test / Blood test")
        summary: summaryText || null, // Summary from analysis
      };

      const { error: dbError } = await supabase
        .from('documents')
        .insert(insertData);

      if (dbError) {
        console.error('Database error:', dbError);
        throw dbError;
      }
      console.log('Document saved to database successfully');

      setUploadSuccess(true);
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Call success callback after a delay
      setTimeout(() => {
        if (onUploadSuccess) {
          onUploadSuccess();
        }
        onBack();
      }, 2000);
    } catch (err: any) {
      console.error('Upload error:', err);
      setUploadError(err.message || 'שגיאה בהעלאת הקובץ. אנא נסו שוב.');
    } finally {
      setUploading(false);
      setAnalyzing(false);
    }
  };

  return (
    <div className="upload-page-container" dir="rtl">
      {/* Header */}
      <header className="upload-page-header">
        <div className="header-logo-section">
          <img src={logoImage} alt="DocuMed Logo" className="header-logo" />
          <div className="header-branding">
            <h1 className="header-title">DocuMed</h1>
            <p className="header-tagline">ניהול מסמכים רפואיים</p>
          </div>
        </div>
        <div className="header-user-section">
          <div className="user-profile">
            <span className="user-icon">👤</span>
            <div className="user-info">
              <div className="user-name">{user.name}</div>
              <div className="user-type">מטופל</div>
            </div>
          </div>
          <button className="nav-arrow" onClick={onBack}>←</button>
        </div>
      </header>

      {/* Main Content */}
      <main className="upload-page-main">
        <div className="upload-page-content">
          <h2 className="upload-page-title">העלאת מסמך רפואי</h2>

          {/* Clinic Selection */}
          <div className="upload-form-section">
            <label className="upload-label">בחרו מרפאה</label>
            <select
              className="upload-select"
              value={selectedClinic?.id || ''}
              onChange={(e) => {
                const clinic = clinics.find(c => c.id === parseInt(e.target.value));
                setSelectedClinic(clinic || null);
              }}
              disabled={!!selectedClinicId}
            >
              <option value="">-- בחרו מרפאה --</option>
              {clinics.map((clinic) => (
                <option key={clinic.id} value={clinic.id}>
                  {clinic.name} {clinic.address ? `- ${clinic.address}` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* File Upload Zone */}
          <div className="upload-form-section">
            <label className="upload-label">בחרו קובץ להעלאה</label>
            <div
              className="upload-zone"
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleFileSelect}
                className="upload-input-hidden"
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.txt"
                aria-label="גררו קובץ לכאן או לחצו לבחירה"
              />
              {selectedFile ? (
                <div className="upload-file-info">
                  <span className="upload-file-icon">📄</span>
                  <div className="upload-file-details">
                    <div className="upload-file-name">{selectedFile.name}</div>
                    <div className="upload-file-size">
                      {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                    </div>
                  </div>
                  <button
                    className="upload-remove-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedFile(null);
                      if (fileInputRef.current) {
                        fileInputRef.current.value = '';
                      }
                    }}
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <>
                  <div className="upload-icon-large">📤</div>
                  <div className="upload-text">גררו קובץ לכאן או לחצו לבחירה</div>
                  <div className="upload-formats">PDF, DOC, DOCX, JPG, PNG, TXT</div>
                  <div className="upload-size">
                    <span className="upload-size-label">גודל קובץ מקסימלי</span>
                    <span className="upload-size-value">100MB</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Error Message */}
          {uploadError && (
            <div className="upload-error-message">
              {uploadError}
            </div>
          )}

          {/* Success Message */}
          {uploadSuccess && (
            <div className="upload-success-message">
              הקובץ הועלה בהצלחה! מחזירים לדף הבית...
            </div>
          )}

          {/* Upload Button */}
          <button
            className="upload-submit-btn"
            onClick={handleUpload}
            // Allow click even when file/clinic not selected so validation
            // messages are shown instead of silently disabling the action.
            disabled={uploading || analyzing || uploadSuccess}
          >
            {analyzing ? 'סורק ומנתח...' : uploading ? 'מעלה...' : uploadSuccess ? 'הועלה בהצלחה!' : 'העלה מסמך'}
          </button>
        </div>
      </main>
    </div>
  );
}
