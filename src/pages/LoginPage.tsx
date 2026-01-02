import { useState } from 'react';
import './LoginPage.css';
import logoImage from '../assets/logo.jpeg';
import RegistrationForm from '../assets/components/RegistrationForm';
import LoginForm from '../assets/components/LoginForm';
import type { User } from '../types/User';

type TabType = 'login' | 'register';

interface LoginPageProps {
  onLoginSuccess?: (user: User) => void;
  onRegisterSuccess?: () => void;
}

export default function LoginPage({ 
  onLoginSuccess, 
  onRegisterSuccess 
}: LoginPageProps = {}) {
  const [tab, setTab] = useState<TabType>('register');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleLoginSuccess = (userData: User) => {
    setMessage({ type: 'success', text: 'התחברת בהצלחה!' });
    if (onLoginSuccess) {
      onLoginSuccess(userData);
    }
  };

  const handleLoginError = (errorMessage: string) => {
    setMessage({ type: 'error', text: errorMessage });
  };

  const handleRegistrationSuccess = () => {
    setMessage({ type: 'success', text: 'ההרשמה בוצעה בהצלחה! כעת תוכל להתחבר למערכת.' });
    
    if (onRegisterSuccess) {
      onRegisterSuccess();
    }
    
    // Switch to login tab after successful signup
    setTimeout(() => {
      setTab('login');
      setMessage(null);
    }, 3000);
  };

  const handleRegistrationError = (errorMessage: string) => {
    setMessage({ type: 'error', text: errorMessage });
  };

  return (
    <div className="login-page-container" dir="rtl">
      <div className="login-center-wrapper">
        
        <div className="login-branding">
          <div className="login-logo-container">
            <img src={logoImage} alt="DocuMed Logo" className="login-main-logo" />
          </div>
          <p className="login-tagline">המערכת המקצועית לניהול מסמכים רפואיים</p>
        </div>

        <div className="login-auth-card">
          <div className="login-welcome-text">
            <h2>ברוכים הבאים</h2>
            <p>התחברו או הירשמו למערכת</p>
          </div>

          {message && (
            <div className={`login-message ${message.type}`}>
              {message.text}
            </div>
          )}

          <div className="login-tabs">
            <button 
              className={`login-tab-btn ${tab === 'register' ? 'active' : ''}`} 
              onClick={() => {
                setTab('register');
                setMessage(null);
              }}
            >
              הרשמה
            </button>
            <button 
              className={`login-tab-btn ${tab === 'login' ? 'active' : ''}`} 
              onClick={() => {
                setTab('login');
                setMessage(null);
              }}
            >
              התחברות
            </button>
          </div>

          {tab === 'register' ? (
            <RegistrationForm 
              onSuccess={handleRegistrationSuccess}
              onError={handleRegistrationError}
            />
          ) : (
            <LoginForm 
              onSuccess={handleLoginSuccess}
              onError={handleLoginError}
            />
          )}
        </div>

      </div>
    </div>
  );
}

