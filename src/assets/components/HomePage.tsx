import { useState, useEffect } from 'react';
import type { User } from '../../types/User';
import { supabase } from '../../supabaseClient';
import logoImage from '../../assets/logo.jpeg';

interface HomePageProps {
  user: User;
  onLogout: () => void;
}

interface Clinic {
  id: number | string;
  name: string;
  address?: string | null;
}

export default function HomePage({ user, onLogout }: HomePageProps) {
  const [showDocuments, setShowDocuments] = useState(false);
  const [showNotification, setShowNotification] = useState(true);
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [clinicsLoading, setClinicsLoading] = useState(true);
  const [clinicsError, setClinicsError] = useState<string | null>(null);
  const [selectedClinic, setSelectedClinic] = useState<Clinic | null>(null);

  useEffect(() => {
    // Auto-hide notification after 5 seconds
    const timer = setTimeout(() => {
      setShowNotification(false);
    }, 5000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const fetchClinics = async () => {
      try {
        setClinicsLoading(true);
        const { data, error } = await supabase
          .from('clinic')
          .select('id, "clinic-name", address')
          .order('clinic-name', { ascending: true });

        if (error) {
          throw error;
        }

        if (data) {
          const mapped: Clinic[] = data.map((row: any) => ({
            id: row.id,
            name: row['clinic-name'] ?? 'מרפאה',
            address: row.address ?? null,
          }));
          setClinics(mapped);
        }
      } catch (err: any) {
        console.error('Error fetching clinics:', err);
        setClinicsError(err.message || 'שגיאה בטעינת המרפאות');
      } finally {
        setClinicsLoading(false);
      }
    };

    fetchClinics();
  }, []);

  return (
    <div className="patient-homepage" dir="rtl">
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
          <button className="nav-arrow" onClick={onLogout}>←</button>
        </div>
      </header>

      {/* Main Content */}
      <main className="homepage-main">
        {/* Welcome Section */}
        <div className="welcome-section">
          <h2 className="welcome-title">שלום, {user.name}</h2>
          <p className="welcome-subtitle">
            בחרו מרפאה לשליחת מסמך רפואי, ולאחר מכן העלו את המסמך בעמוד הבא
          </p>
        </div>

        {/* If a clinic is selected, show the upload "page" */}
        {selectedClinic ? (
          <div className="content-grid">
            <div className="upload-section full-width">
              <div className="upload-card">
                <div className="upload-header-row">
                  <button
                    type="button"
                    className="back-button"
                    onClick={() => setSelectedClinic(null)}
                  >
                    ← חזרה לרשימת המרפאות
                  </button>
                  <div className="selected-clinic-info">
                    <div className="selected-clinic-name">{selectedClinic.name}</div>
                    {selectedClinic.address && (
                      <div className="selected-clinic-address">{selectedClinic.address}</div>
                    )}
                  </div>
                </div>

                <h3 className="upload-title">
                  <span className="upload-icon">↑</span>
                  העלאת מסמך חדש עבור המרפאה הנבחרת
                </h3>
                <div className="upload-zone">
                  <div className="upload-icon-large">↑</div>
                  <p className="upload-text">גררו קובץ או לחצו לבחירה</p>
                  <p className="upload-formats">PDF, Word, או תמונות</p>
                  <p className="upload-size">(עד 10MB)</p>
                  <p className="upload-note">
                    * זהו עמוד הדגמה – ההעלאה בפועל תתבצע בשלב מאוחר יותר.
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Summary Cards */}
            <div className="summary-cards">
              <div className="summary-card">
                <div className="card-icon">📄</div>
                <div className="card-content">
                  <div className="card-label">החודש</div>
                </div>
              </div>
              <div className="summary-card">
                <div className="card-icon">📄</div>
                <div className="card-content">
                  <div className="card-label">סה"כ מסמכים</div>
                </div>
              </div>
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
                    <p className="empty-state">אין מסמכים להצגה</p>
                  </div>
                )}
              </div>

              {/* Right Side - Clinic selection instead of upload */}
              <div className="upload-section">
                <div className="upload-card">
                  <h3 className="upload-title">
                    <span className="upload-icon">🏥</span>
                    בחרו מרפאה לשליחת מסמך
                  </h3>
                  <div className="clinic-list">
                    {clinicsLoading && (
                      <p className="empty-state">טוען מרפאות...</p>
                    )}
                    {clinicsError && !clinicsLoading && (
                      <p className="empty-state" style={{ color: '#ef4444' }}>
                        {clinicsError}
                      </p>
                    )}
                    {!clinicsLoading && !clinicsError && clinics.length === 0 && (
                      <p className="empty-state">עדיין לא הוגדרו מרפאות במערכת</p>
                    )}
                    {!clinicsLoading && !clinicsError && clinics.length > 0 && (
                      <ul className="clinic-list-grid">
                        {clinics.map((clinic) => (
                          <li key={clinic.id}>
                            <button
                              type="button"
                              className="clinic-card-btn"
                              onClick={() => setSelectedClinic(clinic)}
                            >
                              <span className="clinic-card-icon">🏥</span>
                              <span className="clinic-card-name">{clinic.name}</span>
                              {clinic.address && (
                                <span className="clinic-card-address">{clinic.address}</span>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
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
