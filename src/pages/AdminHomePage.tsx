import { useState, useEffect } from 'react';
import './AdminHomePage.css';
import logoImage from '../assets/logo.jpeg';
import { supabase } from '../supabaseClient';
import type { User } from '../types/User';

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

    if (filePath) {
      getDownloadUrl();
    }
  }, [filePath]);

  if (loading || !downloadUrl) {
    return (
      <button className="shared-document-download" disabled>
        ⏳
      </button>
    );
  }

  return (
    <a
      href={downloadUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="shared-document-download"
      title="הורדה"
    >
      ⬇️
    </a>
  );
}

interface AdminHomePageProps {
  user: User;
  onLogout?: () => void;
}

interface Patient {
  id: string;
  name: string;
  phone: string;
  email: string;
}

interface SharedDocument {
  id: number;
  document_id: number;
  file_name: string;
  file_path: string;
  file_type: string;
  uploaded_at: string;
  user_id: number;
  user_name: string;
  user_email: string;
  shared_at: string;
  accepted_at: string | null;
}

export default function AdminHomePage({ user, onLogout }: AdminHomePageProps) {
  const [selectedPatient, setSelectedPatient] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sharedDocuments, setSharedDocuments] = useState<SharedDocument[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [acceptingDocuments, setAcceptingDocuments] = useState<Set<number>>(new Set());

  const handleLogout = async () => {
    await supabase.auth.signOut();
    if (onLogout) {
      onLogout();
    }
  };

  // Fetch shared documents for this clinic
  useEffect(() => {
    const fetchSharedDocuments = async () => {
      try {
        setDocumentsLoading(true);
        
        // Get clinic ID from user (clinic users have their clinic ID as their user ID)
        const clinicId = user.id;
        
        // Fetch documents shared with this clinic
        const { data: sharesData, error: sharesError } = await supabase
          .from('document_clinics')
          .select(`
            id,
            document_id,
            shared_at,
            accepted_at,
            documents:document_id (
              id,
              name,
              file_name,
              file_path,
              file_type,
              type,
              uploaded_at,
              "date-upload",
              user_id
            )
          `)
          .eq('clinic_id', clinicId)
          .order('shared_at', { ascending: false });

        if (sharesError) {
          console.error('Error fetching shared documents:', sharesError);
          return;
        }

        if (sharesData) {
          // Fetch user information for all documents
          const documentIds = sharesData.map((share: any) => share.documents?.id).filter(Boolean);
          const userIds = [...new Set(sharesData.map((share: any) => share.documents?.user_id).filter(Boolean))];
          
          let usersMap = new Map();
          if (userIds.length > 0) {
            const { data: usersData } = await supabase
              .from('users')
              .select('id, name, email')
              .in('id', userIds);
            
            if (usersData) {
              usersMap = new Map(usersData.map((u: any) => [u.id, u]));
            }
          }
          
          const mappedDocuments: SharedDocument[] = sharesData
            .map((share: any) => {
              const doc = share.documents;
              if (!doc) return null;
              
              // Parse file name from name field (format: "filename|path" or just "filename")
              const nameParts = (doc.name || '').split('|');
              const fileName = nameParts[0] || doc.file_name || 'Unknown';
              const filePath = nameParts[1] || doc.file_path || '';
              
              const userInfo = usersMap.get(doc.user_id) || {};
              
              return {
                id: share.id,
                document_id: doc.id,
                file_name: fileName,
                file_path: filePath,
                file_type: doc.file_type || doc.type || 'unknown',
                uploaded_at: doc.uploaded_at || doc['date-upload'] || new Date().toISOString(),
                user_id: doc.user_id,
                user_name: userInfo.name || 'ללא שם',
                user_email: userInfo.email || 'ללא אימייל',
                shared_at: share.shared_at,
                accepted_at: share.accepted_at || null,
              };
            })
            .filter((doc: SharedDocument | null) => doc !== null) as SharedDocument[];
          
          setSharedDocuments(mappedDocuments);
        }
      } catch (err) {
        console.error('Error fetching shared documents:', err);
      } finally {
        setDocumentsLoading(false);
      }
    };

    fetchSharedDocuments();
  }, [user.id]);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        setLoading(true);
        const { data, error: fetchError } = await supabase
          .from('users')
          .select('id, name, email, phon')
          .order('name', { ascending: true });

        if (fetchError) {
          throw fetchError;
        }

        if (data) {
          const mappedPatients: Patient[] = data.map(user => ({
            id: user.id.toString(),
            name: user.name || 'ללא שם',
            phone: user.phon || 'ללא טלפון',
            email: user.email || 'ללא אימייל'
          }));
          setPatients(mappedPatients);
        }
      } catch (err: any) {
        console.error('Error fetching users:', err);
        setError(err.message || 'שגיאה בטעינת המשתמשים');
      } finally {
        setLoading(false);
      }
    };

    fetchUsers();
  }, []);

  const filteredPatients = patients.filter(patient => 
    patient.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    patient.phone.includes(searchQuery) ||
    patient.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handlePatientSelect = (patientId: string) => {
    setSelectedPatient(patientId);
  };

  const handleAcceptDocument = async (shareId: number, documentId: number) => {
    try {
      setAcceptingDocuments(prev => new Set([...prev, shareId]));
      
      const { error } = await supabase
        .from('document_clinics')
        .update({ accepted_at: new Date().toISOString() })
        .eq('id', shareId);

      if (error) {
        console.error('Error accepting document:', error);
        alert('שגיאה באישור המסמך. אנא נסו שוב.');
        return;
      }

      // Update local state
      setSharedDocuments(prev => 
        prev.map(doc => 
          doc.id === shareId 
            ? { ...doc, accepted_at: new Date().toISOString() }
            : doc
        )
      );
    } catch (err) {
      console.error('Error accepting document:', err);
      alert('שגיאה באישור המסמך. אנא נסו שוב.');
    } finally {
      setAcceptingDocuments(prev => {
        const newSet = new Set(prev);
        newSet.delete(shareId);
        return newSet;
      });
    }
  };

  return (
    <div className="admin-homepage-container" dir="rtl">
      {}
      <header className="admin-header-nav">
        <div className="admin-header-left">
          <button className="back-arrow-btn">←</button>
          <div className="clinic-info">
            <span className="clinic-name">כללית</span>
            <span className="clinic-type">מרפאה</span>
            <span className="clinic-icon">📄</span>
          </div>
        </div>
        <div className="admin-header-right">
          <img src={logoImage} alt="DocuMed Logo" className="admin-header-logo" />
          <div className="admin-header-branding">
            <h1 className="admin-header-title">DocuMed</h1>
            <p className="admin-header-tagline">ניהול מסמכים רפואיים</p>
          </div>
          <button className="admin-logout-btn" onClick={handleLogout} title="התנתק">
            התנתק
          </button>
        </div>
      </header>

      {}
      <main className="admin-main-content">
          {/* Left Side - Shared Documents Viewer */}
        <div className="admin-document-viewer">
          <div className="shared-documents-section">
            <h2 className="shared-documents-title">מסמכים משותפים</h2>
            {documentsLoading ? (
              <p className="empty-state">טוען מסמכים...</p>
            ) : sharedDocuments.length === 0 ? (
              <div className="select-patient-card">
                <div className="select-patient-icon">📄</div>
                <h2 className="select-patient-title">אין מסמכים משותפים</h2>
                <p className="select-patient-text">
                  מטופלים עדיין לא שיתפו מסמכים עם המרפאה
                </p>
              </div>
            ) : (
              <div className="shared-documents-list">
                {sharedDocuments.map((doc) => {
                  const formattedDate = new Date(doc.uploaded_at).toLocaleDateString('he-IL', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric'
                  });
                  
                  const fileExt = doc.file_name.split('.').pop()?.toUpperCase() || 'FILE';
                  
                  const isAccepted = doc.accepted_at !== null;
                  const isAccepting = acceptingDocuments.has(doc.id);
                  
                  return (
                    <div key={doc.id} className="shared-document-item">
                      <div className="shared-document-header">
                        <span className="document-icon-small">📄</span>
                        <div className="shared-document-info">
                          <div className="shared-document-name">{doc.file_name}</div>
                          <div className="shared-document-patient">
                            מטופל: {doc.user_name} ({doc.user_email})
                          </div>
                        </div>
                      </div>
                      <div className="shared-document-details">
                        <span className="file-type-badge">{fileExt}</span>
                        <span className="shared-document-date">{formattedDate}</span>
                        {!isAccepted ? (
                          <button
                            className="accept-document-btn"
                            onClick={() => handleAcceptDocument(doc.id, doc.document_id)}
                            disabled={isAccepting}
                            title="אשר מסמך"
                          >
                            {isAccepting ? 'מאשר...' : '✓ אשר'}
                          </button>
                        ) : (
                          <span className="accepted-badge" title={`אושר ב-${new Date(doc.accepted_at).toLocaleDateString('he-IL')}`}>
                            ✓ אושר
                          </span>
                        )}
                        {doc.file_path ? (
                          <DocumentDownloadButton filePath={doc.file_path} />
                        ) : (
                          <span className="shared-document-download disabled" title="קובץ לא זמין">
                            ⬇️
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {}
        <div className="admin-sidebar">
          {}
          <div className="admin-welcome-section">
            <h2 className="admin-welcome-title">שלום, {user.name}</h2>
            <p className="admin-welcome-subtitle">צפו ונהלו מסמכי מטופלים</p>
          </div>

          {}
          <div className="admin-card">
            <div className="admin-card-header">
              <span className="admin-card-icon">👥</span>
              <span className="admin-card-title">מטופלים ({filteredPatients.length})</span>
            </div>
            <div className="patient-search-section">
              <button className="add-patient-btn">👤+</button>
              <div className="search-input-wrapper">
                <span className="search-icon">🔍</span>
                <input
                  type="text"
                  className="patient-search-input"
                  placeholder="חיפוש לפי אימייל, שם או טלפון"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
            <div className="patient-list">
              {loading ? (
                <p className="empty-state">טוען משתמשים...</p>
              ) : error ? (
                <p className="empty-state" style={{ color: '#ef4444' }}>{error}</p>
              ) : filteredPatients.length === 0 ? (
                <p className="empty-state">לא נמצאו משתמשים</p>
              ) : (
                filteredPatients.map(patient => (
                  <div
                    key={patient.id}
                    className={`patient-item ${selectedPatient === patient.id ? 'selected' : ''}`}
                    onClick={() => handlePatientSelect(patient.id)}
                  >
                    <div className="patient-item-info">
                      <div className="patient-item-name">{patient.name}</div>
                      <div className="patient-item-phone">{patient.phone}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {}
          <div className="admin-card">
            <div className="admin-card-header">
              <span className="admin-card-icon">📄</span>
              <span className="admin-card-title">מסמכים של המטופל הנבחר</span>
            </div>
            <div className="patient-documents-list">
              {selectedPatient ? (
                <div className="documents-empty">
                  <div className="documents-divider">─</div>
                  <p className="empty-state">אין מסמכים להצגה</p>
                </div>
              ) : (
                <p className="empty-state">בחרו מטופל כדי לראות מסמכים</p>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
