import { useState } from 'react';
import { supabase } from '../../supabaseClient';
import type { User } from '../../types/User';



interface LoginFormProps {
  onSuccess: (user: User) => void;
  onError: (message: string) => void;
}

interface FormData {
  email: string;
  password: string;
}

export default function LoginForm({ onSuccess, onError }: LoginFormProps) {
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState<FormData>({
    email: '',
    password: '',
  });

  const handleInputChange = (field: keyof FormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
    
      const { data: authData, error: authError } =
        await supabase.auth.signInWithPassword({
          email: formData.email,
          password: formData.password,
        });

      if (authError) {
        if (authError.message.includes('Invalid login credentials')) {
          onError('אימייל או סיסמה שגויים');
          return;
        }
        throw authError;
      }

      if (!authData.user) {
        onError('ההתחברות נכשלה');
        return;
      }

      // 1. Try to find a regular user record
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id, name, email, phon, role')
        .eq('email', formData.email)
        .maybeSingle();

      if (userError) {
        throw userError;
      }

      if (userData) {
        onSuccess(userData as User);
        return;
      }

      // 2. If not found in users, try logging in as a clinic
      const { data: clinicData, error: clinicError } = await supabase
        .from('clinic')
        .select('id, "clinic-name", email, phone_number')
        .eq('email', formData.email)
        .maybeSingle();

      if (clinicError) {
        throw clinicError;
      }

      if (!clinicData) {
        onError('משתמש לא נמצא');
        return;
      }

      const clinicUser: User = {
        id: clinicData.id,
        name: clinicData['clinic-name'] || 'מרפאה',
        email: clinicData.email,
        phon: clinicData.phone_number ? String(clinicData.phone_number) : null,
        role: 'clinic',
      };

      onSuccess(clinicUser);

    } catch (error: any) {
      console.error('Login error:', error);
      onError(error.message || 'אירעה שגיאה בהתחברות. נסה שוב.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="auth-form" onSubmit={handleLogin}>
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
        <label htmlFor="password">סיסמה</label>
        <div className="input-wrapper">
          <input
            type="password"
            id="password"
            className="input-field"
            placeholder="••••••••"
            dir="ltr"
            value={formData.password}
            onChange={(e) => handleInputChange('password', e.target.value)}
            required
            disabled={loading}
          />
          <span className="input-icon">🔒</span>
        </div>
      </div>

      <button type="submit" className="submit-btn" disabled={loading}>
        {loading ? 'מעבד...' : 'התחברות'}
      </button>
    </form>
  );
}
