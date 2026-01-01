import React, { useState } from 'react';
import './App.css';
import logoImage from './assets/logo.jpeg';

type TabType = 'login' | 'register';
type UserType = 'patient' | 'clinic';

function App() {
  const [tab, setTab] = useState<TabType>('register');
  const [userType, setUserType] = useState<UserType>('patient');
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: ''
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log(`${tab} attempt:`, { userType, ...formData });
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <div className="app-container" dir="rtl">
      <div className="center-wrapper">
        
        <div className="branding">
        <div className="logo-container">
            <img src={logoImage} alt="DocuMed Logo" className="main-logo" />
          </div>
        <p className="tagline">המערכת המקצועית לניהול מסמכים רפואיים</p>
        </div>

        <div className="auth-card">
          <div className="welcome-text">
            <h2>ברוכים הבאים</h2>
            <p>התחברו או הירשמו למערכת</p>
          </div>

          <div className="tabs">
            <button 
              className={`tab-btn ${tab === 'register' ? 'active' : ''}`} 
              onClick={() => setTab('register')}
            >
              הרשמה
            </button>
            <button 
              className={`tab-btn ${tab === 'login' ? 'active' : ''}`} 
              onClick={() => setTab('login')}
            >
              התחברות
            </button>
          </div>

          {tab === 'register' && (
            <div className="user-type-selector">
              <button
                type="button"
                className={`user-type-btn ${userType === 'patient' ? 'active' : ''}`}
                onClick={() => setUserType('patient')}
              >
                <span className="user-type-icon">👤</span>
                <span>מטופל</span>
              </button>
              <button
                type="button"
                className={`user-type-btn ${userType === 'clinic' ? 'active' : ''}`}
                onClick={() => setUserType('clinic')}
              >
                <span className="user-type-icon">🏢</span>
                <span>מרפאה</span>
              </button>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            {tab === 'register' && (
              <div className="input-group">
                <label htmlFor="fullName">שם מלא</label>
                <div className="input-wrapper">
                  <input
                    type="text"
                    id="fullName"
                    className="input-field"
                    placeholder="ישראל ישראלי"
                    value={formData.fullName}
                    onChange={(e) => handleInputChange('fullName', e.target.value)}
                    required
                  />
                  <span className="input-icon">👤</span>
                </div>
              </div>
            )}

            <div className="input-group">
              <label htmlFor="email">אימייל</label>
              <div className="input-wrapper">
                <input
                  type="email"
                  id="email"
                  className="input-field"
                  placeholder="your@email.com"
                  dir="ltr"
                  value={formData.email}
                  onChange={(e) => handleInputChange('email', e.target.value)}
                  required
                />
                <span className="input-icon">✉️</span>
              </div>
            </div>

            {tab === 'register' && (
              <div className="input-group">
                <label htmlFor="phone">טלפון (אופציונלי)</label>
                <div className="input-wrapper">
                  <input
                    type="tel"
                    id="phone"
                    className="input-field"
                    placeholder="050-0000000"
                    dir="ltr"
                    value={formData.phone}
                    onChange={(e) => handleInputChange('phone', e.target.value)}
                  />
                  <span className="input-icon">📞</span>
                </div>
              </div>
            )}
            
            <div className="input-group">
              <label htmlFor="password">סיסמה</label>
              <div className="input-wrapper">
                <input
                  type="password"
                  id="password"
                  className="input-field"
                  placeholder={tab === 'register' ? 'לפחות 6 תווים' : '••••••••'}
                  dir="ltr"
                  value={formData.password}
                  onChange={(e) => handleInputChange('password', e.target.value)}
                  required
                  minLength={tab === 'register' ? 6 : undefined}
                />
                <span className="input-icon">🔒</span>
              </div>
            </div>

            <button type="submit" className="submit-btn">
              {tab === 'login' ? 'התחברות' : 'הרשמה'}
            </button>
          </form>
        </div>

      </div>
    </div>
  );
}

export default App;