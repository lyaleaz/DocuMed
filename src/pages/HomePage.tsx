import { useState, useEffect } from 'react';
import './HomePage.css';
import logoImage from '../assets/logo.jpeg';
import type { User } from '../types/User';

interface HomePageProps {
  user: User;
  onLogout?: () => void;
}

export default function HomePage({ user, onLogout }: HomePageProps) {
  const [showDocuments, setShowDocuments] = useState(false);
  const [showNotification, setShowNotification] = useState(true);

  useEffect(() => {
    // Auto-hide notification after 5 seconds
    const timer = setTimeout(() => {
      setShowNotification(false);
    }, 5000);
    return () => clearTimeout(timer);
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
          <p className="welcome-subtitle">נהלו את המסמכים הרפואיים שלכם</p>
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

          {/* Right Side - Upload Section */}
          <div className="upload-section">
            <div className="upload-card">
              <h3 className="upload-title">
                <span className="upload-icon">↑</span>
                העלאת מסמך חדש
              </h3>
              <div className="upload-zone">
                <div className="upload-icon-large">↑</div>
                <p className="upload-text">גררו קובץ או לחצו לבחירה</p>
                <p className="upload-formats">PDF, Word, או תמונות</p>
                <p className="upload-size">(עד 10MB)</p>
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

