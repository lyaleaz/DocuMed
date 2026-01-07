import React, { useState } from 'react';
import { supabase } from '../../supabaseClient';

type UserType = 'patient' | 'clinic';

interface RegistrationFormProps {
  onSuccess: () => void;
  onError: (message: string) => void;
}

interface FormData {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  address?: string;
}

export default function RegistrationForm({ onSuccess, onError }: RegistrationFormProps) {
  const [userType, setUserType] = useState<UserType>('patient');
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState<FormData>({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    address: ''
  });

  const handleInputChange = (field: keyof FormData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // 1. SIGN UP the user using Supabase Auth
      // This automatically hashes the password (hides it) in the auth schema
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          // You can store extra data in metadata
          data: {
            full_name: formData.fullName,
            user_type: userType,
          },
        },
      });

      if (authError) throw authError;

      // 2. INSERT into your public 'users' table for patients
      // Note: We DO NOT include the password here. 
      // We use the ID from the auth signup to link the two records.
      if (authData.user && userType === 'patient') {
        const { error: dbError } = await supabase
          .from('users')
          .insert([
            {
              id: authData.user.id, // Linking the Auth ID to your table
              name: formData.fullName,
              email: formData.email,
              phon: formData.phone || null,
              // 'password' column should be removed from your table entirely
            }
          ]);

        if (dbError) throw dbError;
      }

      // 3. For clinics (מרפאה) - upsert into `clinics` table
      if (userType === 'clinic') {
        // Convert phone string to numeric value (int) if possible
        const numericPhone =
          formData.phone && formData.phone.trim() !== ''
            ? parseInt(formData.phone.replace(/\D/g, ''), 10)
            : null;

        const { data: clinicData, error: clinicError } = await supabase
          .from('clinic')
          .upsert(
            {
              'clinic-name': formData.fullName, // using fullName field as clinic name
              email: formData.email,
              phone_number: numericPhone,
              address: formData.address || '',
            },
            {
              onConflict: 'clinic-name',
            }
          )
          .select('id')
          .single();

        if (clinicError) {
          throw clinicError;
        }

        // Build the required JSON response object
        const response = {
          clinic_id: clinicData?.id,
          message: 'Clinic added .',
        };

        // You can handle this object as needed in the UI; for now we log it
        console.log('Clinic upsert response:', response);
      }

      // Reset form
      setFormData({
        fullName: '',
        email: '',
        phone: '',
        password: '',
        address: ''
      });

      onSuccess();
      alert('נרשמת בהצלחה! בדוק את המייל לאישור החשבון.');

    } catch (error: any) {
      console.error('Signup error:', error);
      onError(error.message || 'אירעה שגיאה בהרשמה. נסה שוב.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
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

      <form className="auth-form" onSubmit={handleSignup}>
        <div className="input-group">
          <label htmlFor="fullName">
            {userType === 'clinic' ? 'שם המרפאה' : 'שם מלא'}
          </label>
          <div className="input-wrapper">
            <input
              type="text"
              id="fullName"
              className="input-field"
              placeholder={userType === 'clinic' ? 'שם המרפאה' : 'ישראל ישראלי'}
              value={formData.fullName}
              onChange={(e) => handleInputChange('fullName', e.target.value)}
              required
              disabled={loading}
            />
            <span className="input-icon">👤</span>
          </div>
        </div>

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
              disabled={loading}
            />
            <span className="input-icon">✉️</span>
          </div>
        </div>

        <div className="input-group">
          <label htmlFor="phone">
            {userType === 'clinic' ? 'טלפון המרפאה' : 'טלפון (אופציונלי)'}
          </label>
          <div className="input-wrapper">
            <input
              type="tel"
              id="phone"
              className="input-field"
              placeholder="050-0000000"
              dir="ltr"
              value={formData.phone}
              onChange={(e) => handleInputChange('phone', e.target.value)}
              disabled={loading}
            />
            <span className="input-icon">📞</span>
          </div>
        </div>

        {userType === 'clinic' && (
          <div className="input-group">
            <label htmlFor="address">כתובת המרפאה</label>
            <div className="input-wrapper">
              <input
                type="text"
                id="address"
                className="input-field"
                placeholder="רחוב, עיר"
                value={formData.address}
                onChange={(e) => handleInputChange('address', e.target.value)}
                disabled={loading}
                required
              />
              <span className="input-icon">📍</span>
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
              placeholder="לפחות 6 תווים"
              dir="ltr"
              value={formData.password}
              onChange={(e) => handleInputChange('password', e.target.value)}
              required
              minLength={6}
              disabled={loading}
            />
            <span className="input-icon">🔒</span>
          </div>
        </div>

        <button 
          type="submit" 
          className="submit-btn"
          disabled={loading}
        >
          {loading ? 'מעבד...' : 'הרשמה'}
        </button>
      </form>
    </>
  );
}