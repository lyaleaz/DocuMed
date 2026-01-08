import { useState, useEffect, useRef } from 'react';
import './HomePage.css';
import logoImage from '../assets/logo.jpeg';
import type { User } from '../types/User';
import type { DocumentWithClinic } from '../types/Document';
import { supabase } from '../supabaseClient';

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
  const [monthDocuments, setMonthDocuments] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [documentSearchTerm, setDocumentSearchTerm] = useState('');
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
      // Fetch documents using old schema: id, name, date-upload, type
      // User ID is stored in the file path within the name field: "filename|{user.id}/filename"
      const { data, error } = await supabase
        .from('documents')
        .select('*')
        .order('date-upload', { ascending: false });

      if (error) {
        throw error;
      }

      if (data) {
        // Map to the expected format using old schema: name, type, date-upload
        // Parse name field: "filename|storage_path" where storage_path includes user ID
        // Filter documents by checking if the storage path starts with the user's ID
        const mapped: DocumentWithClinic[] = data
          .map((doc: any) => {
            // Parse name field: "filename|storage_path" or just "filename" for old records
            const nameParts = (doc.name || 'Unknown').split('|');
            const fileName = nameParts[0];
            const storagePath = nameParts[1] || null;
            
            // Extract user ID from storage path if it exists
            // Format: "{user.id}/filename" or "{user.id}_{timestamp}.ext"
            let docUserId: number | null = null;
            if (storagePath) {
              const pathParts = storagePath.split('/');
              if (pathParts.length > 0) {
                // Check if first part is a UUID (user.id format) or extract user ID
                const firstPart = pathParts[0];
                // If path starts with user.id pattern, try to match
                // For now, we'll filter by checking if path starts with user.id
                docUserId = user.id; // Will be filtered below
              }
            }
            
            return {
              id: doc.id,
              user_id: docUserId || user.id, // Use extracted or current user ID
              clinic_id: null, // No clinic_id in old schema
              file_name: fileName,
              file_path: storagePath || `${user.id}/${doc.id}`, // Use stored path or generate one
              file_size: null, // No file_size in old schema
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
        setTotalDocuments(mapped.length);

        // Count documents from current month
        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();
        const monthDocs = mapped.filter((doc) => {
          const docDate = new Date(doc.uploaded_at);
          return docDate.getMonth() === currentMonth && docDate.getFullYear() === currentYear;
        });
        setMonthDocuments(monthDocs.length);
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

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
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
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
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
      // Using old schema: name, type, date-upload
      // User ID is stored in the file path: {user.id}/{filename}
      // Format: "original_filename|storage_path" where storage_path includes user ID
      const fileType = selectedFile.type || selectedFile.name.split('.').pop() || 'unknown';
      const nameWithPath = `${selectedFile.name}|${filePath}`; // filePath already includes user.id
      
      const { error: dbError } = await supabase
        .from('documents')
        .insert({
          name: nameWithPath, // Format: "filename|{user.id}/filename"
          type: fileType,
          'date-upload': new Date().toISOString().split('T')[0], // Format as YYYY-MM-DD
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

      // Refresh documents list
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
              <div className="card-label">החודש</div>
              <div className="card-value">{monthDocuments}</div>
            </div>
          </div>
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
                {/* Search Bar */}
                <div className="documents-search-wrapper">
                  <input
                    type="text"
                    className="documents-search-input"
                    placeholder="חיפוש לפי שם קובץ..."
                    value={documentSearchTerm}
                    onChange={(e) => setDocumentSearchTerm(e.target.value)}
                  />
                  <span className="documents-search-icon">🔍</span>
                </div>
                
                {documentsLoading ? (
                  <p className="empty-state">טוען מסמכים...</p>
                ) : (() => {
                  // Filter documents by search term
                  const filteredDocuments = documents.filter((doc) => {
                    if (!documentSearchTerm.trim()) return true;
                    const searchTerm = documentSearchTerm.toLowerCase();
                    return doc.file_name.toLowerCase().includes(searchTerm);
                  });
                  
                  return filteredDocuments.length === 0 ? (
                    <p className="empty-state">
                      {documentSearchTerm.trim() ? 'לא נמצאו מסמכים התואמים לחיפוש' : 'אין מסמכים להצגה'}
                    </p>
                  ) : (
                    <div className="documents-items">
                      {filteredDocuments.map((doc) => (
                        <div key={doc.id} className="document-item">
                          <span className="document-icon">📄</span>
                          <div className="document-info">
                            <div className="document-name">{doc.file_name}</div>
                            <div className="document-meta">
                              {doc.clinic_name ? `${doc.clinic_name} • ` : ''}
                              {doc.uploaded_at && (
                                <>{new Date(doc.uploaded_at).toLocaleDateString('he-IL')}</>
                              )}
                            </div>
                          </div>
                          {doc.file_path && (doc.file_path.startsWith(`${user.id}/`) || doc.file_path.includes('/')) ? (
                            <DocumentDownloadButton filePath={doc.file_path} />
                          ) : (
                            <span className="document-download-btn" style={{ opacity: 0.5, cursor: 'not-allowed' }} title="קובץ ישן - אין קישור להורדה">
                              ⬇️
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })()}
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
                {uploading ? 'מעלה...' : uploadSuccess ? 'הועלה בהצלחה!' : 'העלה מסמך'}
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

