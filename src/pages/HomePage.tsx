import { useState, useEffect } from 'react';
import './HomePage.css';
import logoImage from '../assets/logo.jpeg';
import type { User } from '../types/User';
import { supabase } from '../supabaseClient';

interface HomePageProps {
  user: User;
  onLogout?: () => void;
  onNavigateToJoinClinic?: () => void;
}

interface Clinic {
  id: number | string;
  name: string;
  address?: string | null;
}

export default function HomePage({ user, onLogout, onNavigateToJoinClinic }: HomePageProps) {
  const [showDocuments, setShowDocuments] = useState(false);
  const [showNotification, setShowNotification] = useState(true);
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [clinicsLoading, setClinicsLoading] = useState(true);
  const [clinicsError, setClinicsError] = useState<string | null>(null);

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

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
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
            בחרו מרפאה לשליחת מסמך רפואי, ולאחר מכן העלו את המסמך בעמוד הבא
          </p>
        </div>

        {/* Summary Cards */}
        <div className="summary-cards">
          <div className="summary-card">
            <div className="card-icon">📄</div>
            <div className="card-content">
              <div className="card-label">החודש</div>
              <div className="card-value">1</div>
            </div>
          </div>
          <div className="summary-card">
            <div className="card-icon">📄</div>
            <div className="card-content">
              <div className="card-label">סה"כ מסמכים</div>
              <div className="card-value">2</div>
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
                <p className="empty-state">אין מסמכים להצגה</p>
              </div>
            )}
          </div>

          {/* Right Side - Simple clinic list */}
          <div className="upload-section">
            <div className="clinic-selection-card">
              <div className="clinic-list-container">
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
                  <div className="clinic-list-items">
                    {clinics.map((clinic) => (
                      <div key={clinic.id} className="clinic-item-display">
                        <span className="clinic-item-icon">🏥</span>
                        <div className="clinic-item-info">
                          <span className="clinic-item-name">{clinic.name}</span>
                          {clinic.address && (
                            <span className="clinic-item-address">{clinic.address}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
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

