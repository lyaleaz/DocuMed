import { useState } from 'react';
import { supabase } from '../../supabaseClient';
import type { User } from '../../types/User';

/**
 * User record from public.users table
 */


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
      /**
       * 1️⃣ Authenticate user via Supabase Auth
       */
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

      /**
       * 2️⃣ Fetch user profile from public.users table
       * (linked by auth.users.id)
       */
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('id, name, email, phon')
        .eq('id', authData.user.id)
        .single();

      if (userError) {
        throw userError;
      }

      /**
       * 3️⃣ Success — return clean user object
       */
      onSuccess(userData);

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
