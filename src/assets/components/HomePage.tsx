import { useState } from 'react';
import { supabase } from '../../supabaseClient';
import type { User } from '../../types/User';
interface HomePageProps {
  user: User;
  onLogout: () => void;
}

interface HomePageProps {
  user: User;
  onLogout: () => void;
}

export default function HomePage({ user, onLogout }: HomePageProps) {
  const handleLogout = async () => {
    // Clear any session data if needed
    onLogout();
  };

  return (
    <div className="homepage-container" dir="rtl">
      <div className="homepage-header">
        <h1>ברוך הבא, {user.name}!</h1>
        <button onClick={handleLogout} className="logout-btn">
          התנתק
        </button>
      </div>
      
      <div className="homepage-content">
        <div className="user-info-card">
          <h2>פרטי המשתמש</h2>
          <div className="info-item">
            <span className="info-label">שם:</span>
            <span className="info-value">{user.name}</span>
          </div>
          <div className="info-item">
            <span className="info-label">אימייל:</span>
            <span className="info-value">{user.email}</span>
          </div>
          {user.phon && (
            <div className="info-item">
              <span className="info-label">טלפון:</span>
              <span className="info-value">{user.phon}</span>
            </div>
          )}
        </div>
        
        <div className="welcome-message">
          <p>התחברת בהצלחה למערכת DocuMed</p>
          <p>כאן תוכל לנהל את המסמכים הרפואיים שלך</p>
        </div>
      </div>
    </div>
  );
}

