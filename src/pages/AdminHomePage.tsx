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
  category: string | null;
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
        console.log('Fetching documents for clinic ID:', clinicId);
        
        // Fetch documents shared with this clinic
        // Use explicit join instead of relationship syntax to avoid schema cache issues
        const { data: sharesData, error: sharesError } = await supabase
          .from('document_clinics')
          .select(`
            id,
            document_id,
            shared_at,
            accepted_at
          `)
          .eq('clinic_id', clinicId)
          .order('shared_at', { ascending: false });

        if (sharesError) {
          console.error('Error fetching shared documents:', sharesError);
          setSharedDocuments([]);
          return;
        }

        console.log('Raw shares data:', sharesData);

        if (sharesData && sharesData.length > 0) {
          // Get document IDs from shares
          const documentIds = sharesData.map((share: any) => share.document_id).filter(Boolean);
          
          // Fetch documents separately to avoid relationship issues
          const { data: documentsData, error: documentsError } = await supabase
            .from('documents')
            .select('id, name, file_name, file_path, file_type, type, uploaded_at, "date-upload", category, user_id')
            .in('id', documentIds);
          
          if (documentsError) {
            console.error('Error fetching documents:', documentsError);
            setSharedDocuments([]);
            return;
          }
          
          // Create a map of document_id -> document
          const documentsMap = new Map();
          if (documentsData) {
            documentsData.forEach((doc: any) => {
              documentsMap.set(doc.id, doc);
            });
          }
          
          // Fetch user information for all documents
          const userIds = [...new Set(documentsData?.map((doc: any) => doc.user_id).filter(Boolean) || [])];
          console.log('User IDs to fetch:', userIds);
          
          let usersMap = new Map();
          if (userIds.length > 0) {
            const { data: usersData, error: usersError } = await supabase
              .from('users')
              .select('id, name, email')
              .in('id', userIds);
            
            if (usersError) {
              console.error('Error fetching users:', usersError);
            } else if (usersData) {
              usersMap = new Map(usersData.map((u: any) => [u.id, u]));
              console.log('Users map:', usersMap);
            }
          }
          
          const mappedDocuments: SharedDocument[] = sharesData
            .map((share: any) => {
              const doc = documentsMap.get(share.document_id);
              if (!doc) {
                console.warn('Document not found for share:', share);
                return null;
              }
              
              // Parse file name from name field (format: "filename|path" or just "filename")
              const nameParts = (doc.name || '').split('|');
              const fileName = nameParts[0] || doc.file_name || 'Unknown';
              const filePath = nameParts[1] || doc.file_path || '';
              
              // Get date - prefer date-upload if available, otherwise uploaded_at
              let dateValue = doc['date-upload'] || doc.uploaded_at;
              if (dateValue && typeof dateValue === 'string' && !dateValue.includes('T')) {
                // If it's just a date string (YYYY-MM-DD), convert to ISO
                dateValue = dateValue + 'T00:00:00Z';
              }
              const uploadDate = dateValue || new Date().toISOString();
              
              const userInfo = usersMap.get(doc.user_id) || {};
              
              return {
                id: share.id,
                document_id: doc.id,
                file_name: fileName,
                file_path: filePath,
                file_type: doc.file_type || doc.type || 'unknown',
                uploaded_at: uploadDate,
                user_id: doc.user_id,
                user_name: userInfo.name || 'ללא שם',
                user_email: userInfo.email || 'ללא אימייל',
                shared_at: share.shared_at,
                accepted_at: share.accepted_at || null,
                category: doc.category || null,
              };
            })
            .filter((doc: SharedDocument | null) => doc !== null) as SharedDocument[];
          
          console.log('Mapped documents:', mappedDocuments);
          setSharedDocuments(mappedDocuments);
        } else {
          console.log('No shared documents found');
          setSharedDocuments([]);
        }
      } catch (err) {
        console.error('Error fetching shared documents:', err);
        setSharedDocuments([]);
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
        setError(null);
        
        // Step 1: Get clinic ID by matching the clinic user's email with clinic.email
        let clinicId: number | null = null;
        try {
          const { data: clinicData, error: clinicError } = await supabase
            .from('clinic')
            .select('id')
            .eq('email', user.email)
            .single();

          if (clinicError) {
            console.error('❌ [DEBUG] Error fetching clinic:', clinicError);
            setError('שגיאה במציאת המרפאה. אנא ודאו שאתם מחוברים כמרפאה.');
            setLoading(false);
            return;
          }

          if (clinicData) {
            clinicId = clinicData.id;
            console.log('✅ [DEBUG] Found clinic ID:', clinicId, 'for email:', user.email);
          } else {
            console.error('❌ [DEBUG] No clinic found for email:', user.email);
            setError('לא נמצאה מרפאה עבור המשתמש הנוכחי.');
            setLoading(false);
            return;
          }
        } catch (err: any) {
          console.error('❌ [DEBUG] Error in clinic lookup:', err);
          setError('שגיאה במציאת המרפאה.');
          setLoading(false);
          return;
        }

        if (!clinicId) {
          setError('לא נמצאה מרפאה עבור המשתמש הנוכחי.');
          setLoading(false);
          return;
        }

        // Step 2: Try RPC function first (handles UUID/INTEGER mismatch server-side)
        let usersData: any[] | null = null;
        
        try {
          const { data: rpcData, error: rpcError } = await supabase
            .rpc('get_clinic_patients', { clinic_id_param: clinicId });
          
          console.log('🔍 [DEBUG] RPC function result:', { 
            data: rpcData, 
            error: rpcError,
            count: rpcData?.length || 0,
            clinicId: clinicId
          });
          
          if (rpcError) {
            // Check if it's a "function does not exist" error (more specific check)
            const errorMsg = rpcError.message.toLowerCase();
            const isFunctionNotFound = 
              errorMsg.includes('function') && errorMsg.includes('does not exist') ||
              errorMsg.includes('function') && errorMsg.includes('not found') ||
              rpcError.code === '42883' ||
              rpcError.code === 'P0001';
            
            if (isFunctionNotFound) {
              console.error('❌ [DEBUG] RPC function not found:', rpcError);
              setError('הפונקציה get_clinic_patients לא זמינה. אנא הרצו את CREATE_GET_CLINIC_PATIENTS_FUNCTION.sql ב-SQL Editor של Supabase.');
              setPatients([]);
              setLoading(false);
              return;
            } else {
              // Other errors (permissions, etc.) - function exists but has issues
              console.error('❌ [DEBUG] RPC function error (function exists but error occurred):', rpcError);
              setError(`שגיאה בקריאה לפונקציה: ${rpcError.message}. אנא בדקו את הרשאות הפונקציה.`);
              setPatients([]);
              setLoading(false);
              return;
            }
          } else {
            // Function exists and was called successfully (even if no data)
            usersData = Array.isArray(rpcData) ? rpcData : [];
            console.log('✅ [DEBUG] RPC function succeeded, found', usersData.length, 'patients');
          }
        } catch (rpcErr: any) {
          // Catch any unexpected exceptions
          console.error('❌ [DEBUG] RPC function exception:', rpcErr);
          const errorMsg = rpcErr?.message?.toLowerCase() || '';
          
          // Check if it's a function not found exception
          if (errorMsg.includes('function') && (errorMsg.includes('does not exist') || errorMsg.includes('not found'))) {
            setError('הפונקציה get_clinic_patients לא זמינה. אנא הרצו את CREATE_GET_CLINIC_PATIENTS_FUNCTION.sql ב-SQL Editor של Supabase.');
          } else {
            setError(`שגיאה בלתי צפויה: ${rpcErr?.message || 'Unknown error'}`);
          }
          setPatients([]);
          setLoading(false);
          return;
        }

        // If we got here, usersData should be set (even if empty array)
        if (usersData === null) {
          usersData = [];
        }

        // Map and set patients
        if (usersData && usersData.length > 0) {
          const mappedPatients: Patient[] = usersData.map((user: any) => ({
            id: user.id.toString(),
            name: user.name || 'ללא שם',
            phone: user.phon || 'ללא טלפון',
            email: user.email || 'ללא אימייל'
          }));
          console.log('✅ [DEBUG] Final mapped patients:', mappedPatients.length);
          setPatients(mappedPatients);
        } else {
          console.log('⚠️ [DEBUG] No users data found');
          setPatients([]);
        }
      } catch (err: any) {
        console.error('❌ [DEBUG] Error fetching users:', err);
        setError(err.message || 'שגיאה בטעינת המשתמשים');
      } finally {
        setLoading(false);
      }
    };

    fetchUsers();
  }, [user.id, user.email]);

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
              <div className="shared-documents-table-container">
                <table className="shared-documents-table">
                  <thead>
                    <tr>
                      <th>שם מטופל</th>
                      <th>סוג מסמך</th>
                      <th>תאריך</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sharedDocuments.map((doc) => {
                      const formattedDate = new Date(doc.uploaded_at).toLocaleDateString('he-IL', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric'
                      });
                      
                      return (
                        <tr key={doc.id}>
                          <td>{doc.user_name}</td>
                          <td>{doc.category || 'ללא סוג'}</td>
                          <td>{formattedDate}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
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
