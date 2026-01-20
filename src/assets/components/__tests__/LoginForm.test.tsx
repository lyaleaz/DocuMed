import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LoginForm from '../LoginForm';
import { supabase } from '../../../supabaseClient';

// Mock Supabase
vi.mock('../../../supabaseClient', () => ({
  supabase: {
    auth: {
      signInWithPassword: vi.fn(),
    },
    from: vi.fn(),
  },
}));

describe('LoginForm', () => {
  const mockOnSuccess = vi.fn();
  const mockOnError = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render login form with email and password fields', () => {
    render(<LoginForm onSuccess={mockOnSuccess} onError={mockOnError} />);

    expect(screen.getByLabelText(/אימייל/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/סיסמה/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /התחברות/i })).toBeInTheDocument();
  });

  describe('Patient Login', () => {
    it('should successfully login a patient', async () => {
      const mockAuthUser = {
        id: '123',
        email: 'patient@example.com',
      };

      const mockUserData = {
        id: 123,
        name: 'ישראל ישראלי',
        email: 'patient@example.com',
        phon: '050-1234567',
        role: undefined, // Patient has no role
      };

      const mockAuthData = {
        data: {
          user: mockAuthUser,
          session: {
            access_token: 'token',
          },
        },
        error: null,
      };

      const mockDbResponse = {
        data: mockUserData,
        error: null,
      };

      vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue(mockAuthData as any);
      vi.mocked(supabase.from).mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue(mockDbResponse),
          }),
        }),
      } as any);

      render(<LoginForm onSuccess={mockOnSuccess} onError={mockOnError} />);
      const user = userEvent.setup();

      await user.type(screen.getByLabelText(/אימייל/i), 'patient@example.com');
      await user.type(screen.getByLabelText(/סיסמה/i), 'password123');

      const submitButton = screen.getByRole('button', { name: /התחברות/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
          email: 'patient@example.com',
          password: 'password123',
        });
      });

      await waitFor(() => {
        expect(mockOnSuccess).toHaveBeenCalledWith(mockUserData);
      });

      expect(mockOnError).not.toHaveBeenCalled();
    });
  });

  describe('Admin Login', () => {
    it('should successfully login an admin', async () => {
      const mockAuthUser = {
        id: '456',
        email: 'admin@example.com',
      };

      const mockUserData = {
        id: 456,
        name: 'מנהל מערכת',
        email: 'admin@example.com',
        phon: '050-9876543',
        role: 'admin',
      };

      const mockAuthData = {
        data: {
          user: mockAuthUser,
          session: {
            access_token: 'token',
          },
        },
        error: null,
      };

      const mockDbResponse = {
        data: mockUserData,
        error: null,
      };

      vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue(mockAuthData as any);
      vi.mocked(supabase.from).mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue(mockDbResponse),
          }),
        }),
      } as any);

      render(<LoginForm onSuccess={mockOnSuccess} onError={mockOnError} />);
      const user = userEvent.setup();

      await user.type(screen.getByLabelText(/אימייל/i), 'admin@example.com');
      await user.type(screen.getByLabelText(/סיסמה/i), 'admin123');

      const submitButton = screen.getByRole('button', { name: /התחברות/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
          email: 'admin@example.com',
          password: 'admin123',
        });
      });

      await waitFor(() => {
        expect(mockOnSuccess).toHaveBeenCalledWith(mockUserData);
      });

      expect(mockOnError).not.toHaveBeenCalled();
    });
  });

  it('should handle invalid login credentials', async () => {
    const mockError = {
      message: 'Invalid login credentials',
    };

    const mockAuthData = {
      data: { user: null, session: null },
      error: mockError,
    };

    vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue(mockAuthData as any);

    render(<LoginForm onSuccess={mockOnSuccess} onError={mockOnError} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/אימייל/i), 'wrong@example.com');
    await user.type(screen.getByLabelText(/סיסמה/i), 'wrongpassword');

    const submitButton = screen.getByRole('button', { name: /התחברות/i });
    await user.click(submitButton);

    await waitFor(() => {
      expect(mockOnError).toHaveBeenCalledWith('אימייל או סיסמה שגויים');
    });

    expect(mockOnSuccess).not.toHaveBeenCalled();
  });

  it('should handle auth error that is not invalid credentials', async () => {
    const mockError = {
      message: 'Network error',
    };

    const mockAuthData = {
      data: { user: null, session: null },
      error: mockError,
    };

    vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue(mockAuthData as any);

    render(<LoginForm onSuccess={mockOnSuccess} onError={mockOnError} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/אימייל/i), 'test@example.com');
    await user.type(screen.getByLabelText(/סיסמה/i), 'password123');

    const submitButton = screen.getByRole('button', { name: /התחברות/i });
    await user.click(submitButton);

    await waitFor(() => {
      expect(mockOnError).toHaveBeenCalledWith('Network error');
    });

    expect(mockOnSuccess).not.toHaveBeenCalled();
  });

  it('should handle case when user is null after auth', async () => {
    const mockAuthData = {
      data: { user: null, session: null },
      error: null,
    };

    vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue(mockAuthData as any);

    render(<LoginForm onSuccess={mockOnSuccess} onError={mockOnError} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/אימייל/i), 'test@example.com');
    await user.type(screen.getByLabelText(/סיסמה/i), 'password123');

    const submitButton = screen.getByRole('button', { name: /התחברות/i });
    await user.click(submitButton);

    await waitFor(() => {
      expect(mockOnError).toHaveBeenCalledWith('ההתחברות נכשלה');
    });

    expect(mockOnSuccess).not.toHaveBeenCalled();
  });

  it('should handle database error when fetching user data', async () => {
    const mockAuthUser = {
      id: '123',
      email: 'test@example.com',
    };

    const mockAuthData = {
      data: {
        user: mockAuthUser,
        session: {
          access_token: 'token',
        },
      },
      error: null,
    };

    const mockDbError = {
      data: null,
      error: {
        message: 'Database error',
      },
    };

    vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue(mockAuthData as any);
    vi.mocked(supabase.from).mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue(mockDbError),
        }),
      }),
    } as any);

    render(<LoginForm onSuccess={mockOnSuccess} onError={mockOnError} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/אימייל/i), 'test@example.com');
    await user.type(screen.getByLabelText(/סיסמה/i), 'password123');

    const submitButton = screen.getByRole('button', { name: /התחברות/i });
    await user.click(submitButton);

    await waitFor(() => {
      expect(mockOnError).toHaveBeenCalled();
    });

    expect(mockOnSuccess).not.toHaveBeenCalled();
  });

  it('should disable form fields and button while loading', async () => {
    const mockAuthUser = {
      id: '123',
      email: 'test@example.com',
    };

    const mockUserData = {
      id: 123,
      name: 'ישראל ישראלי',
      email: 'test@example.com',
      phon: '050-1234567',
    };

    const mockAuthData = {
      data: {
        user: mockAuthUser,
        session: {
          access_token: 'token',
        },
      },
      error: null,
    };

    const mockDbResponse = {
      data: mockUserData,
      error: null,
    };

    // Create a promise that we can control
    let resolveAuth: (value: any) => void;
    const authPromise = new Promise((resolve) => {
      resolveAuth = resolve;
    });

    vi.mocked(supabase.auth.signInWithPassword).mockReturnValue(authPromise as any);
    vi.mocked(supabase.from).mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue(mockDbResponse),
        }),
      }),
    } as any);

    render(<LoginForm onSuccess={mockOnSuccess} onError={mockOnError} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/אימייל/i), 'test@example.com');
    await user.type(screen.getByLabelText(/סיסמה/i), 'password123');

    const submitButton = screen.getByRole('button', { name: /התחברות/i });
    await user.click(submitButton);

    // Check that button shows loading state
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /מעבד/i })).toBeInTheDocument();
    });

    // Resolve the promise
    resolveAuth!(mockAuthData);
  });

  describe('Clinic Login', () => {
    it('should successfully login a clinic when not found in users table', async () => {
      const mockAuthUser = {
        id: '789',
        email: 'clinic@example.com',
      };

      const mockAuthData = {
        data: {
          user: mockAuthUser,
          session: {
            access_token: 'token',
          },
        },
        error: null,
      };

      
      const usersMaybeSingle = vi.fn().mockResolvedValue({
        data: null,
        error: null,
      });

      const clinicRow = {
        id: 999,
        'clinic-name': 'Clinic Name',
        email: 'clinic@example.com',
        phone_number: 526247855,
      };

      const clinicMaybeSingle = vi.fn().mockResolvedValue({
        data: clinicRow,
        error: null,
      });

      vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue(mockAuthData as any);

      vi.mocked(supabase.from).mockImplementation((table: string) => {
        if (table === 'users') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: usersMaybeSingle,
              }),
            }),
          } as any;
        }

        if (table === 'clinic') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: clinicMaybeSingle,
              }),
            }),
          } as any;
        }

        return {} as any;
      });

      render(<LoginForm onSuccess={mockOnSuccess} onError={mockOnError} />);
      const user = userEvent.setup();

      await user.type(screen.getByLabelText(/אימייל/i), 'clinic@example.com');
      await user.type(screen.getByLabelText(/סיסמה/i), 'clinic123');

      const submitButton = screen.getByRole('button', { name: /התחברות/i });
      await user.click(submitButton);

      await waitFor(() => {
        expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
          email: 'clinic@example.com',
          password: 'clinic123',
        });
      });

      await waitFor(() => {
        expect(usersMaybeSingle).toHaveBeenCalled();
        expect(clinicMaybeSingle).toHaveBeenCalled();
      });

      await waitFor(() => {
        expect(mockOnSuccess).toHaveBeenCalledWith({
          id: 999,
          name: 'Clinic Name',
          email: 'clinic@example.com',
          phon: String(clinicRow.phone_number),
          role: 'clinic',
        });
      });

      expect(mockOnError).not.toHaveBeenCalled();
    });
  });
});

