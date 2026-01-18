import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RegistrationForm from '../RegistrationForm';
import { supabase } from '../../../supabaseClient';
//BSASPM25T5-66-12.6-Unit-test-for-registration
// Mock Supabase
vi.mock('../../../supabaseClient', () => ({
  supabase: {
    auth: {
      signUp: vi.fn(),
    },
    from: vi.fn(),
  },
}));

describe('RegistrationForm - Patient Signup', () => {
  const mockOnSuccess = vi.fn();
  const mockOnError = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    // Mock window.alert if window is available
    if (typeof window !== 'undefined') {
      window.alert = vi.fn();
    }
  });

  it('should render registration form with all fields', () => {
    render(<RegistrationForm onSuccess={mockOnSuccess} onError={mockOnError} />);

    expect(screen.getByLabelText(/שם מלא/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/אימייל/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/טלפון/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/סיסמה/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /הרשמה/i })).toBeInTheDocument();
  });

  it('should have patient selected by default', () => {
    render(<RegistrationForm onSuccess={mockOnSuccess} onError={mockOnError} />);

    const patientButton = screen.getByText('מטופל').closest('button');
    expect(patientButton).toHaveClass('active');
  });

  it('should successfully sign up a clinic and upsert into clinic table', async () => {
    const user = userEvent.setup();

    const mockAuthData = {
      data: {
        user: { id: 'clinic-user-id', email: 'clinic@example.com' },
        session: null,
      },
      error: null,
    };

    const upsertMock = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: { id: 'clinic-row-id' },
          error: null,
        }),
      }),
    });

    vi.mocked(supabase.auth.signUp).mockResolvedValue(mockAuthData as any);
    vi.mocked(supabase.from).mockReturnValue({
      upsert: upsertMock,
    } as any);

    render(<RegistrationForm onSuccess={mockOnSuccess} onError={mockOnError} />);

    // Switch to clinic user type
    const clinicButton = screen.getByText('מרפאה').closest('button');
    await user.click(clinicButton!);

    // Fill in the clinic registration form
    await user.type(screen.getByLabelText(/שם המרפאה/i), 'Clinic Name');
    await user.type(screen.getByLabelText(/אימייל/i), 'clinic@example.com');
    await user.type(screen.getByLabelText(/טלפון המרפאה/i), '052-1234567');
    await user.type(screen.getByLabelText(/כתובת המרפאה/i), 'Tel Aviv');
    await user.type(screen.getByLabelText(/סיסמה/i), 'password123');

    const submitButton = screen.getByRole('button', { name: /הרשמה/i });
    await user.click(submitButton);

    await waitFor(() => {
      expect(supabase.auth.signUp).toHaveBeenCalledWith({
        email: 'clinic@example.com',
        password: 'password123',
        options: {
          data: {
            full_name: 'Clinic Name',
            user_type: 'clinic',
          },
        },
      });
    });

    await waitFor(() => {
      expect(supabase.from).toHaveBeenCalledWith('clinic');
      expect(upsertMock).toHaveBeenCalled();
    }, { timeout: 3000 });

    await waitFor(() => {
      expect(mockOnSuccess).toHaveBeenCalled();
    }, { timeout: 3000 });
  });

  it('should allow switching between patient and clinic user types', async () => {
    const user = userEvent.setup();
    render(<RegistrationForm onSuccess={mockOnSuccess} onError={mockOnError} />);

    const clinicButton = screen.getByText('מרפאה').closest('button');
    await user.click(clinicButton!);

    expect(clinicButton).toHaveClass('active');
  });

  it('should successfully sign up a patient', async () => {
    const user = userEvent.setup();
    const mockUser = {
      id: '123',
      email: 'test@example.com',
    };

    const mockAuthData = {
      data: {
        user: mockUser,
        session: null,
      },
      error: null,
    };

    const mockDbResponse = {
      error: null,
    };

    vi.mocked(supabase.auth.signUp).mockResolvedValue(mockAuthData as any);
    vi.mocked(supabase.from).mockReturnValue({
      insert: vi.fn().mockReturnValue(mockDbResponse),
    } as any);

    render(<RegistrationForm onSuccess={mockOnSuccess} onError={mockOnError} />);

    // Fill in the form
    await user.type(screen.getByLabelText(/שם מלא/i), 'ישראל ישראלי');
    await user.type(screen.getByLabelText(/אימייל/i), 'test@example.com');
    await user.type(screen.getByLabelText(/טלפון/i), '050-1234567');
    await user.type(screen.getByLabelText(/סיסמה/i), 'password123');

    // Submit the form
    const submitButton = screen.getByRole('button', { name: /הרשמה/i });
    await user.click(submitButton);

    // Wait for async operations
    await waitFor(() => {
      expect(supabase.auth.signUp).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
        options: {
          data: {
            full_name: 'ישראל ישראלי',
            user_type: 'patient',
          },
        },
      });
    });

    await waitFor(() => {
      expect(supabase.from).toHaveBeenCalledWith('users');
    }, { timeout: 3000 });

    await waitFor(() => {
      expect(mockOnSuccess).toHaveBeenCalled();
    }, { timeout: 3000 });
  });

  it('should handle signup error from auth', async () => {
    const user = userEvent.setup();
    const mockError = {
      message: 'Email already exists',
    };

    const mockAuthData = {
      data: { user: null, session: null },
      error: mockError,
    };

    vi.mocked(supabase.auth.signUp).mockResolvedValue(mockAuthData as any);

    render(<RegistrationForm onSuccess={mockOnSuccess} onError={mockOnError} />);

    await user.type(screen.getByLabelText(/שם מלא/i), 'ישראל ישראלי');
    await user.type(screen.getByLabelText(/אימייל/i), 'test@example.com');
    await user.type(screen.getByLabelText(/סיסמה/i), 'password123');

    const submitButton = screen.getByRole('button', { name: /הרשמה/i });
    await user.click(submitButton);

    await waitFor(() => {
      expect(mockOnError).toHaveBeenCalledWith('Email already exists');
    });

    expect(mockOnSuccess).not.toHaveBeenCalled();
  });

  it('should handle database error after successful auth', async () => {
    const user = userEvent.setup();
    const mockUser = {
      id: '123',
      email: 'test@example.com',
    };

    const mockAuthData = {
      data: {
        user: mockUser,
        session: null,
      },
      error: null,
    };

    const mockDbError = {
      error: {
        message: 'Database error',
      },
    };

    vi.mocked(supabase.auth.signUp).mockResolvedValue(mockAuthData as any);
    vi.mocked(supabase.from).mockReturnValue({
      insert: vi.fn().mockReturnValue(mockDbError),
    } as any);

    render(<RegistrationForm onSuccess={mockOnSuccess} onError={mockOnError} />);

    await user.type(screen.getByLabelText(/שם מלא/i), 'ישראל ישראלי');
    await user.type(screen.getByLabelText(/אימייל/i), 'test@example.com');
    await user.type(screen.getByLabelText(/סיסמה/i), 'password123');

    const submitButton = screen.getByRole('button', { name: /הרשמה/i });
    await user.click(submitButton);

    await waitFor(() => {
      expect(mockOnError).toHaveBeenCalled();
    });

    expect(mockOnSuccess).not.toHaveBeenCalled();
  });

  it('should reset form after successful signup', async () => {
    const user = userEvent.setup();
    const mockUser = {
      id: '123',
      email: 'test@example.com',
    };

    const mockAuthData = {
      data: {
        user: mockUser,
        session: null,
      },
      error: null,
    };

    const mockDbResponse = {
      error: null,
    };

    vi.mocked(supabase.auth.signUp).mockResolvedValue(mockAuthData as any);
    vi.mocked(supabase.from).mockReturnValue({
      insert: vi.fn().mockReturnValue(mockDbResponse),
    } as any);

    render(<RegistrationForm onSuccess={mockOnSuccess} onError={mockOnError} />);

    const fullNameInput = screen.getByLabelText(/שם מלא/i);
    const emailInput = screen.getByLabelText(/אימייל/i);
    const passwordInput = screen.getByLabelText(/סיסמה/i);

    await user.type(fullNameInput, 'ישראל ישראלי');
    await user.type(emailInput, 'test@example.com');
    await user.type(passwordInput, 'password123');

    const submitButton = screen.getByRole('button', { name: /הרשמה/i });
    await user.click(submitButton);

    await waitFor(() => {
      expect(mockOnSuccess).toHaveBeenCalled();
    });

    // Form should be reset
    expect(fullNameInput).toHaveValue('');
    expect(emailInput).toHaveValue('');
    expect(passwordInput).toHaveValue('');
  });

  it('should disable form fields and button while loading', async () => {
    const user = userEvent.setup();
    const mockUser = {
      id: '123',
      email: 'test@example.com',
    };

    const mockAuthData = {
      data: {
        user: mockUser,
        session: null,
      },
      error: null,
    };

    const mockDbResponse = {
      error: null,
    };

    // Create a promise that we can control
    let resolveAuth: (value: any) => void;
    const authPromise = new Promise((resolve) => {
      resolveAuth = resolve;
    });

    vi.mocked(supabase.auth.signUp).mockReturnValue(authPromise as any);
    vi.mocked(supabase.from).mockReturnValue({
      insert: vi.fn().mockReturnValue(mockDbResponse),
    } as any);

    render(<RegistrationForm onSuccess={mockOnSuccess} onError={mockOnError} />);

    await user.type(screen.getByLabelText(/שם מלא/i), 'ישראל ישראלי');
    await user.type(screen.getByLabelText(/אימייל/i), 'test@example.com');
    await user.type(screen.getByLabelText(/סיסמה/i), 'password123');

    const submitButton = screen.getByRole('button', { name: /הרשמה/i });
    await user.click(submitButton);

    // Check that button shows loading state
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /מעבד/i })).toBeInTheDocument();
    });

    // Resolve the promise
    resolveAuth!(mockAuthData);
  });
});

