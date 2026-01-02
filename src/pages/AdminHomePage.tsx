import { useState, useEffect } from 'react';
import './AdminHomePage.css';
import logoImage from '../assets/logo.jpeg';
import { supabase } from '../supabaseClient';
import type { User } from '../types/User';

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

export default function AdminHomePage({ user, onLogout }: AdminHomePageProps) {
  const [selectedPatient, setSelectedPatient] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleLogout = async () => {
    // Sign out from Supabase Auth
    await supabase.auth.signOut();
    // Call the onLogout callback if provided
    if (onLogout) {
      onLogout();
    }
  };

  // Fetch all users from database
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
          // Map database users to patient format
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

  return (
    <div className="admin-homepage-container" dir="rtl">
      {/* Top Header */}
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
          {onLogout && (
            <button className="admin-logout-btn" onClick={handleLogout} title="התנתק">
              התנתק
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="admin-main-content">
        {/* Left Side - Document Viewer */}
        <div className="admin-document-viewer">
          {!selectedPatient ? (
            <div className="select-patient-card">
              <div className="select-patient-icon">📄</div>
              <h2 className="select-patient-title">בחרו מטופל</h2>
              <p className="select-patient-text">
                בחרו מטופל מהרשימה כדי לצפות במסמכים שלו
              </p>
            </div>
          ) : (
            <div className="patient-documents-viewer">
              <p className="empty-state">אין מסמכים להצגה</p>
            </div>
          )}
        </div>

        {/* Right Side - Patient Management */}
        <div className="admin-sidebar">
          {/* Welcome Section */}
          <div className="admin-welcome-section">
            <h2 className="admin-welcome-title">שלום, {user.name}</h2>
            <p className="admin-welcome-subtitle">צפו ונהלו מסמכי מטופלים</p>
          </div>

          {/* Patient List Card */}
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

          {/* Selected Patient Documents Card */}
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
