import { useState } from 'react';
import './App.css';
import logoImage from './assets/logo.jpeg';
import RegistrationForm from './assets/components/RegistrationForm';
import LoginForm from './assets/components/LoginForm';
import HomePage from './pages/HomePage';
import AdminHomePage from './pages/AdminHomePage';
import JoinClinicPage from './pages/JoinClinicPage';
import type { User } from './types/User';

type TabType = 'login' | 'register';
type PatientPageType = 'home' | 'join-clinic';

function App() {
  const [tab, setTab] = useState<TabType>('register');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [patientPage, setPatientPage] = useState<PatientPageType>('home');

  const handleLoginSuccess = (userData: User) => {
    setUser(userData);
    setMessage(null);
  };

  const handleLogout = () => {
    setUser(null);
    setTab('login');
    setMessage(null);
  };

  const handleLoginError = (errorMessage: string) => {
    setMessage({ type: 'error', text: errorMessage });
  };

  const handleRegistrationSuccess = () => {
    setMessage({ type: 'success', text: 'ההרשמה בוצעה בהצלחה! כעת תוכל להתחבר למערכת.' });
    
    // Switch to login tab after successful signup
    setTimeout(() => {
      setTab('login');
      setMessage(null);
    }, 3000);
  };

  const handleRegistrationError = (errorMessage: string) => {
    setMessage({ type: 'error', text: errorMessage });
  };

  // If user is logged in, show appropriate homepage based on role
  if (user) {
    // Admin or clinic users go to the clinic/admin homepage
    if (user.role === 'admin' || user.role === 'clinic') {
      return <AdminHomePage user={user} onLogout={handleLogout} />;
    }
    // Regular patient - show homepage or join clinic page
    if (patientPage === 'join-clinic') {
      return (
        <JoinClinicPage 
          user={user}
          onBack={() => setPatientPage('home')}
        />
      );
    }
    return (
      <HomePage 
        user={user} 
        onLogout={handleLogout}
        onNavigateToJoinClinic={() => setPatientPage('join-clinic')}
      />
    );
  }

  // Otherwise show login/register page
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

          {message && (
            <div className={`message ${message.type}`}>
              {message.text}
            </div>
          )}

          <div className="tabs">
            <button 
              className={`tab-btn ${tab === 'register' ? 'active' : ''}`} 
              onClick={() => {
                setTab('register');
                setMessage(null);
              }}
            >
              הרשמה
            </button>
            <button 
              className={`tab-btn ${tab === 'login' ? 'active' : ''}`} 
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

export default App;