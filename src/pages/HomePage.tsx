import { useState, useEffect, useRef } from 'react';
import './HomePage.css';
import logoImage from '../assets/logo.jpeg';
import type { User } from '../types/User';
import type { DocumentWithClinic } from '../types/Document';
import { supabase } from '../supabaseClient';
import { processDocument, type DocumentAnalysis } from '../services/documentAnalysis';

// Component for downloading documents with signed URLs
function DocumentDownloadButton({ filePath }: { filePath: string }) {
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const getDownloadUrl = async () => {
      try {
        // Try to get signed URL (for private buckets)
        const { data, error } = await supabase.storage
          .from('documents')
          .createSignedUrl(filePath, 3600); // 1 hour expiry

        if (error) {
          // Fallback to public URL if signed URL fails
          const { data: publicData } = supabase.storage
            .from('documents')
            .getPublicUrl(filePath);
          setDownloadUrl(publicData.publicUrl);
        } else {
          setDownloadUrl(data.signedUrl);
        }
      } catch (err) {
        console.error('Error getting download URL:', err);
        // Fallback to public URL
        const { data: publicData } = supabase.storage
          .from('documents')
          .getPublicUrl(filePath);
        setDownloadUrl(publicData.publicUrl);
      } finally {
        setLoading(false);
      }
    };

    getDownloadUrl();
  }, [filePath]);

  if (loading || !downloadUrl) {
    return (
      <button className="document-download-btn" disabled>
        ⏳
      </button>
    );
  }

  return (
    <a
      href={downloadUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="document-download-btn"
      title="הורדה"
    >
      ⬇️
    </a>
  );
}

interface HomePageProps {
  user: User;
  onLogout?: () => void;
  onNavigateToJoinClinic?: () => void;
}

export default function HomePage({ user, onLogout, onNavigateToJoinClinic }: HomePageProps) {
  const [showDocuments, setShowDocuments] = useState(false);
  const [showNotification, setShowNotification] = useState(true);
  const [documents, setDocuments] = useState<DocumentWithClinic[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [totalDocuments, setTotalDocuments] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [documentAnalysis, setDocumentAnalysis] = useState<DocumentAnalysis | null>(null);
  const [documentDate, setDocumentDate] = useState<string>('');
  const [documentCategory, setDocumentCategory] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Auto-hide notification after 5 seconds
    const timer = setTimeout(() => {
      setShowNotification(false);
    }, 5000);
    return () => clearTimeout(timer);
  }, []);


  const fetchDocuments = async () => {
    try {
      setDocumentsLoading(true);
      // Fetch documents using the existing schema: id, name, date-upload, type
      const { data, error } = await supabase
        .from('documents')
        .select('*')
        .order('date-upload', { ascending: false });

      if (error) {
        throw error;
      }

      if (data) {
        // Map to the expected format using existing columns
        // Parse name field: "filename|storage_path" or just "filename" for old records
        // Filter by user ID: check if storage path starts with user.id
        const mapped: DocumentWithClinic[] = data
          .map((doc: any) => {
            const nameParts = (doc.name || 'Unknown').split('|');
            const fileName = nameParts[0];
            const storagePath = nameParts[1] || null; // New format has path, old doesn't
            
            return {
              id: doc.id,
              user_id: user.id, // Use current user ID since there's no user_id column
              clinic_id: null, // No clinic_id column
              file_name: fileName,
              file_path: storagePath || `documents/${doc.id}`, // Use stored path or generate one
              file_size: null, // No file_size column
              file_type: doc.type || 'unknown',
              uploaded_at: doc['date-upload'] ? new Date(doc['date-upload']).toISOString() : new Date().toISOString(),
              created_at: doc['date-upload'] ? new Date(doc['date-upload']).toISOString() : new Date().toISOString(),
              clinic_name: undefined,
              clinic_address: undefined,
            };
          })
          // Filter by user ID: check if storage path starts with user.id
          .filter((doc) => {
            if (!doc.file_path) return false;
            // Check if path starts with user.id (format: "{user.id}/..." or "{user.id}_...")
            return doc.file_path.startsWith(`${user.id}/`) || doc.file_path.startsWith(`${user.id}_`);
          });
        
        setDocuments(mapped);
        
        // Count total documents for this user
        setTotalDocuments(mapped.length);
      }
    } catch (err: any) {
      console.error('Error fetching documents:', err);
    } finally {
      setDocumentsLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [user.id]);

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    }
  };

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const maxSize = 50 * 1024 * 1024; // 50MB
      if (file.size > maxSize) {
        setUploadError('הקובץ גדול מדי. גודל מקסימלי: 50MB');
        return;
      }
      setSelectedFile(file);
      setUploadError(null);
      setUploadSuccess(false);
      setDocumentAnalysis(null);
      setDocumentDate('');
      setDocumentCategory('');
      setNotes('');

      // Automatically analyze the document
      try {
        setAnalyzing(true);
        setUploadError(null); // Clear any previous errors
        console.log('Starting document analysis for:', file.name);
        const analysis = await processDocument(file);
        console.log('Document analysis completed:', analysis);
        setDocumentAnalysis(analysis);
        // Set date if found, otherwise leave empty for user to fill
        if (analysis.document_date && analysis.document_date !== 'Not found') {
          // Ensure date is in YYYY-MM-DD format for the date input
          let formattedDate = analysis.document_date;
          // If date is already in YYYY-MM-DD format, use it directly
          if (!/^\d{4}-\d{2}-\d{2}$/.test(formattedDate)) {
            // Try to parse and reformat
            try {
              const dateObj = new Date(formattedDate);
              if (!isNaN(dateObj.getTime())) {
                formattedDate = dateObj.toISOString().split('T')[0];
              }
            } catch (e) {
              console.warn('Could not parse date:', formattedDate);
            }
          }
          setDocumentDate(formattedDate);
          console.log('Document date extracted:', formattedDate);
        } else {
          setDocumentDate(''); // Let user fill it manually
        }
        // Set category/type - be more lenient to show any detected category
        if (analysis.document_type && 
            analysis.document_type !== 'Unknown' && 
            analysis.document_type !== 'Other / Unknown' &&
            analysis.document_type.trim().length > 0) {
          setDocumentCategory(analysis.document_type);
          console.log('Document category extracted:', analysis.document_type);
        } else {
          setDocumentCategory(''); // Let user fill it manually
        }
      } catch (error: any) {
        console.error('Error analyzing document:', error);
        // Show error to user for debugging
        setUploadError(`שגיאה בניתוח המסמך: ${error?.message || 'שגיאה לא ידועה'}. אנא נסו שוב או מלאו את הפרטים ידנית.`);
        // Set empty values so user can fill manually
        setDocumentDate('');
        setDocumentCategory('');
        setDocumentAnalysis(null);
      } finally {
        setAnalyzing(false);
      }
    }
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    if (file) {
      const maxSize = 50 * 1024 * 1024;
      if (file.size > maxSize) {
        setUploadError('הקובץ גדול מדי. גודל מקסימלי: 50MB');
        return;
      }
      setSelectedFile(file);
      setUploadError(null);
      setUploadSuccess(false);
      setDocumentAnalysis(null);
      setDocumentDate('');
      setDocumentCategory('');
      setNotes('');

      // Automatically analyze the document
      try {
        setAnalyzing(true);
        setUploadError(null); // Clear any previous errors
        console.log('Starting document analysis for:', file.name);
        const analysis = await processDocument(file);
        console.log('Document analysis completed:', analysis);
        setDocumentAnalysis(analysis);
        // Set date if found, otherwise leave empty for user to fill
        if (analysis.document_date && analysis.document_date !== 'Not found') {
          // Ensure date is in YYYY-MM-DD format for the date input
          let formattedDate = analysis.document_date;
          // If date is already in YYYY-MM-DD format, use it directly
          if (!/^\d{4}-\d{2}-\d{2}$/.test(formattedDate)) {
            // Try to parse and reformat
            try {
              const dateObj = new Date(formattedDate);
              if (!isNaN(dateObj.getTime())) {
                formattedDate = dateObj.toISOString().split('T')[0];
              }
            } catch (e) {
              console.warn('Could not parse date:', formattedDate);
            }
          }
          setDocumentDate(formattedDate);
          console.log('Document date extracted:', formattedDate);
        } else {
          setDocumentDate(''); // Let user fill it manually
        }
        // Set category/type - be more lenient to show any detected category
        if (analysis.document_type && 
            analysis.document_type !== 'Unknown' && 
            analysis.document_type !== 'Other / Unknown' &&
            analysis.document_type.trim().length > 0) {
          setDocumentCategory(analysis.document_type);
          console.log('Document category extracted:', analysis.document_type);
        } else {
          setDocumentCategory(''); // Let user fill it manually
        }
      } catch (error: any) {
        console.error('Error analyzing document:', error);
        // Show error to user for debugging
        setUploadError(`שגיאה בניתוח המסמך: ${error?.message || 'שגיאה לא ידועה'}. אנא נסו שוב או מלאו את הפרטים ידנית.`);
        // Set empty values so user can fill manually
        setDocumentDate('');
        setDocumentCategory('');
        setDocumentAnalysis(null);
      } finally {
        setAnalyzing(false);
      }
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

    // Check if user is authenticated
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !session) {
      setUploadError('אינכם מחוברים למערכת. אנא התחברו מחדש.');
      return;
    }

    console.log('User authenticated:', session.user.email);
    console.log('User ID from session:', session.user.id);

    setUploading(true);
    setUploadError(null);

    try {
      // Generate unique file path
      const fileExt = selectedFile.name.split('.').pop();
      const fileName = `${user.id}_${Date.now()}.${fileExt}`;
      const filePath = `${user.id}/${fileName}`;

      // Upload file to Supabase Storage
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('documents')
        .upload(filePath, selectedFile, {
          cacheControl: '3600',
          upsert: false
        });

      if (uploadError) {
        // Provide detailed error information
        console.error('Upload error details:', uploadError);
        console.error('Error message:', uploadError.message);
        console.error('Full error object:', JSON.stringify(uploadError, null, 2));
        
        // Check for specific error types
        const errorMsg = uploadError.message.toLowerCase();
        
        if (errorMsg.includes('not found') || 
            errorMsg.includes('bucket') || 
            errorMsg.includes('does not exist')) {
          // Try to list buckets to verify
          const { data: buckets, error: listError } = await supabase.storage.listBuckets();
          console.log('Available buckets:', buckets);
          
          if (listError) {
            console.error('Error listing buckets:', listError);
            throw new Error('שגיאה בגישה ל-Storage. אנא ודאו שהחיבור ל-Supabase תקין.');
          }
          
          const documentsBucket = buckets?.find(b => b.id === 'documents');
          if (!documentsBucket) {
            throw new Error('תיקיית המסמכים לא קיימת. אנא צרו את ה-bucket "documents" ב-Supabase Dashboard → Storage → New bucket');
          } else {
            throw new Error('תיקיית המסמכים קיימת אך אין הרשאות. אנא הרצו את setup_storage_policies.sql ב-SQL Editor');
          }
        } else if (errorMsg.includes('new row violates row-level security') ||
                   errorMsg.includes('permission denied') ||
                   errorMsg.includes('policy') ||
                   errorMsg.includes('forbidden') ||
                   errorMsg.includes('unauthorized')) {
          throw new Error('שגיאת הרשאות. אנא הרצו את setup_storage_policies.sql ב-SQL Editor כדי להוסיף מדיניות Storage.');
        } else if (errorMsg.includes('file size exceeds') || errorMsg.includes('too large')) {
          throw new Error('הקובץ גדול מדי. גודל מקסימלי: 50MB');
        } else {
          throw new Error(`שגיאה בהעלאת הקובץ: ${uploadError.message}`);
        }
      }
      
      console.log('File uploaded successfully:', uploadData);

      // Save document metadata to database
      // Using the existing table schema: id, name, date-upload, type, summary
      // Store the storage path in the name field: "original_filename|storage_path"
      const nameWithPath = `${selectedFile.name}|${filePath}`;
      
      // Use the date extracted from the document scan (OCR/NLP), not the upload date
      // This is the date that appears in the document content itself
      // If no date was found in the document, save as null (not today's date)
      const documentDateToSave = documentDate && documentDate.trim() !== '' 
        ? documentDate  // Date found in document content
        : null; // No date found in document - save as null instead of upload date
      
      // Prepare file type and document category
      // type = the file type (e.g., "pdf", "png", "application/pdf", "image/png")
      // category = the document category from analysis (e.g., "Lab test / Blood test", "Medical referral")
      const fileTypeToSave = selectedFile.type || selectedFile.name.split('.').pop() || 'unknown';
      const documentCategoryToSave = documentCategory || null;
      
      // Get the summary from analysis, combine with notes if provided
      const summaryText = documentAnalysis?.summary || '';
      const fullSummary = notes 
        ? `${summaryText}${summaryText ? '\n\n' : ''}הערות: ${notes}`
        : summaryText;
      
      const { error: dbError } = await supabase
        .from('documents')
        .insert({
          name: nameWithPath, // Store filename and path
          type: fileTypeToSave, // File type (e.g., "pdf", "png", "application/pdf")
          category: documentCategoryToSave, // Document category from NLP analysis (e.g., "Lab test / Blood test")
          'date-upload': documentDateToSave, // Date extracted from document content (not upload date)
          summary: fullSummary || null, // Summary from NLP analysis + user notes
        });

      if (dbError) {
        console.error('Database error details:', dbError);
        console.error('Full error:', JSON.stringify(dbError, null, 2));
        
        // Check if it's a schema mismatch error
        if (dbError.message.includes('column') && dbError.message.includes('does not exist')) {
          throw new Error(`שגיאה במבנה הטבלה: ${dbError.message}. אנא ודאו שהטבלה מכילה את העמודות: name, type, date-upload`);
        } else if (dbError.message.includes('row-level security') || dbError.message.includes('policy')) {
          throw new Error('שגיאת הרשאות. אנא הרצו את fix_rls_simple.sql ב-SQL Editor כדי לתקן את מדיניות ה-RLS.');
        } else {
          throw new Error(`שגיאה בשמירת המסמך במסד הנתונים: ${dbError.message}`);
        }
      }

      setUploadSuccess(true);
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Refresh documents list to update counts
      await fetchDocuments();

      // Clear success message after 3 seconds
      setTimeout(() => {
        setUploadSuccess(false);
      }, 3000);
    } catch (err: any) {
      console.error('Upload error:', err);
      setUploadError(err.message || 'שגיאה בהעלאת הקובץ. אנא נסו שוב.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="homepage-container" dir="rtl">
      {/* Top Header */}
      <header className="homepage-header-nav">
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
          {onLogout && (
            <button className="nav-arrow" onClick={handleLogout}>←</button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="homepage-main">
        {/* Welcome Section */}
        <div className="welcome-section">
          <h2 className="welcome-title">שלום, {user.name}</h2>
          <p className="welcome-subtitle">
            העלו מסמך רפואי באמצעות האזור למטה
          </p>
        </div>

        {/* Summary Cards */}
        <div className="summary-cards">
          <div className="summary-card">
            <div className="card-icon">📄</div>
            <div className="card-content">
              <div className="card-label">סה"כ מסמכים</div>
              <div className="card-value">{totalDocuments}</div>
            </div>
          </div>
          {onNavigateToJoinClinic && (
            <div className="summary-card join-clinic-card-button" onClick={onNavigateToJoinClinic}>
              <div className="card-icon">🏥</div>
              <div className="card-content">
                <div className="card-label">הצטרף למרפאה</div>
                <div className="card-value">Join</div>
              </div>
            </div>
          )}
        </div>

        {/* Content Grid */}
        <div className="content-grid">
          {/* Left Side - My Documents */}
          <div className="documents-section">
            <div 
              className="documents-header"
              onClick={() => setShowDocuments(!showDocuments)}
            >
              <span className="documents-icon">📁</span>
              <span className="documents-title">המסמכים שלי</span>
              <span className={`documents-chevron ${showDocuments ? 'open' : ''}`}>▼</span>
            </div>
            {showDocuments && (
              <div className="documents-list">
                {documentsLoading ? (
                  <p className="empty-state">טוען מסמכים...</p>
                ) : documents.length === 0 ? (
                  <p className="empty-state">אין מסמכים להצגה</p>
                ) : (
                  <div className="documents-table-container">
                    <table className="documents-table">
                      <thead>
                        <tr>
                          <th className="table-header-name">שם המסמך</th>
                          <th className="table-header-type">סוג</th>
                          <th className="table-header-date">תאריך</th>
                          <th className="table-header-download">הורדה</th>
                        </tr>
                      </thead>
                      <tbody>
                        {documents.map((doc) => {
                          // Extract file extension and format it
                          let fileExtension = 'FILE';
                          if (doc.file_type) {
                            // Handle MIME types like "application/pdf" or "image/png"
                            if (doc.file_type.includes('/')) {
                              const mimePart = doc.file_type.split('/')[1];
                              // Handle cases like "vnd.openxmlformats-officedocument.wordprocessingml.document"
                              if (mimePart.includes('.')) {
                                fileExtension = mimePart.split('.')[0].toUpperCase();
                              } else {
                                fileExtension = mimePart.toUpperCase();
                              }
                            } else {
                              // Already an extension like "pdf" or "png"
                              fileExtension = doc.file_type.toUpperCase();
                            }
                          } else if (doc.file_name) {
                            // Fallback to filename extension
                            const ext = doc.file_name.split('.').pop();
                            fileExtension = ext ? ext.toUpperCase() : 'FILE';
                          }
                          
                          // Format date
                          const formattedDate = doc.uploaded_at 
                            ? new Date(doc.uploaded_at).toLocaleDateString('he-IL', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric'
                              })
                            : 'לא זמין';
                          
                          // Check if file path is valid for download
                          const canDownload = doc.file_path && 
                            (doc.file_path.startsWith(`${user.id}/`) || doc.file_path.includes('/'));
                          
                          return (
                            <tr key={doc.id} className="document-table-row">
                              <td className="table-cell-name">
                                <div className="document-name-cell">
                                  <span className="document-icon-small">📄</span>
                                  <span className="document-name-text">{doc.file_name}</span>
                                </div>
                              </td>
                              <td className="table-cell-type">
                                <span className="file-type-badge">{fileExtension}</span>
                              </td>
                              <td className="table-cell-date">{formattedDate}</td>
                              <td className="table-cell-download">
                                {canDownload ? (
                                  <DocumentDownloadButton filePath={doc.file_path} />
                                ) : (
                                  <span className="document-download-btn-disabled" title="קובץ ישן - אין קישור להורדה">
                                    ⬇️
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Side - Upload Zone */}
          <div className="upload-section">
            <div className="upload-card">
              <h3 className="upload-title">
                <span className="upload-icon">📤</span>
                העלאת מסמך רפואי
              </h3>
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
                    <div className="upload-size">גודל מקסימלי: 50MB</div>
                  </>
                )}
              </div>

              {/* Document Analysis Section */}
              {(analyzing || documentAnalysis) && (
                <div className="document-analysis-section">
                  <div className="analysis-header">
                    <span className="analysis-icon">✨</span>
                    <span className="analysis-title">
                      {analyzing ? 'זיהוי אוטומטי מנתח...' : 'זיהוי אוטומטי'}
                    </span>
                  </div>
                  
                  {analyzing && (
                    <div className="analysis-loading">
                      <div className="loading-spinner"></div>
                      <span>מנתח מסמך...</span>
                    </div>
                  )}

                  {documentAnalysis && !analyzing && (
                    <>
                      <div className="analysis-fields">
                        <div className="analysis-field">
                          <label className="analysis-label">
                            <span className="field-icon">📅</span>
                            תאריך המסמך
                          </label>
                          <input
                            type="date"
                            className="analysis-input"
                            value={documentDate}
                            onChange={(e) => setDocumentDate(e.target.value)}
                            placeholder="תאריך המסמך"
                          />
                        </div>
                        <div className="analysis-field">
                          <label className="analysis-label">
                            <span className="field-icon">🏷️</span>
                            קטגוריה
                          </label>
                          <input
                            type="text"
                            className="analysis-input"
                            value={documentCategory}
                            onChange={(e) => setDocumentCategory(e.target.value)}
                            placeholder="קטגוריה"
                          />
                        </div>
                      </div>
                      
                      {documentAnalysis.summary && (
                        <div className="analysis-summary">
                          <p>{documentAnalysis.summary}</p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Notes Section */}
              {selectedFile && (
                <div className="notes-section">
                  <label className="notes-label">הערות (אופציונלי)</label>
                  <textarea
                    className="notes-input"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="הוסיפו הערות או תיאור..."
                    rows={3}
                  />
                </div>
              )}

              {uploadError && (
                <div className="upload-error-message">
                  {uploadError}
                </div>
              )}
              {uploadSuccess && (
                <div className="upload-success-message">
                  הקובץ הועלה בהצלחה!
                </div>
              )}
              <button
                className="upload-submit-btn"
                onClick={handleUpload}
                disabled={!selectedFile || uploading || uploadSuccess}
              >
                {uploading ? 'מעלה...' : uploadSuccess ? 'הועלה בהצלחה!' : 'העלאה'}
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Success Notification */}
      {showNotification && (
        <div className="success-notification">
          <div className="notification-content">
            <span className="notification-text">התחברת בהצלחה</span>
            <span className="notification-welcome">ברוך הבא!</span>
          </div>
          <button 
            className="notification-close"
            onClick={() => setShowNotification(false)}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

