import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock Supabase BEFORE importing modules that use it
vi.mock('../../supabaseClient', () => ({
  supabase: {
    auth: {
      signOut: vi.fn(),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        order: vi.fn().mockResolvedValue({
          data: [],
          error: null,
        }),
      })),
    })),
  },
}));

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminHomePage from '../AdminHomePage';
import HomePage from '../HomePage';
import { supabase } from '../../supabaseClient';
import type { User } from '../../types/User';

describe('Logout Functionality', () => {
  const mockAdminUser: User = {
    id: 1,
    name: 'מנהל מערכת',
    email: 'admin@example.com',
    phon: '050-1234567',
    role: 'admin',
  };

  const mockPatientUser: User = {
    id: 2,
    name: 'ישראל ישראלי',
    email: 'patient@example.com',
    phon: '050-9876543',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('AdminHomePage Logout', () => {
    it('should call onLogout when logout button is clicked', async () => {
      const user = userEvent.setup();
      const mockOnLogout = vi.fn();

      const mockSignOutResponse = {
        error: null,
      };

      vi.mocked(supabase.auth.signOut).mockResolvedValue(mockSignOutResponse as any);

      render(<AdminHomePage user={mockAdminUser} onLogout={mockOnLogout} />);

      const logoutButton = screen.getByRole('button', { name: /התנתק/i });
      await user.click(logoutButton);

      await waitFor(() => {
        expect(supabase.auth.signOut).toHaveBeenCalled();
      });

      await waitFor(() => {
        expect(mockOnLogout).toHaveBeenCalled();
      });
    });

    it('should call signOut even if onLogout is not provided', async () => {
      const user = userEvent.setup();

      const mockSignOutResponse = {
        error: null,
      };

      vi.mocked(supabase.auth.signOut).mockResolvedValue(mockSignOutResponse as any);

      render(<AdminHomePage user={mockAdminUser} />);

      const logoutButton = screen.getByRole('button', { name: /התנתק/i });
      await user.click(logoutButton);

      await waitFor(() => {
        expect(supabase.auth.signOut).toHaveBeenCalled();
      });
    });

    it('should handle signOut error gracefully', async () => {
      const user = userEvent.setup();
      const mockOnLogout = vi.fn();

      const mockSignOutError = {
        error: {
          message: 'Sign out failed',
        },
      };

      vi.mocked(supabase.auth.signOut).mockResolvedValue(mockSignOutError as any);

      render(<AdminHomePage user={mockAdminUser} onLogout={mockOnLogout} />);

      const logoutButton = screen.getByRole('button', { name: /התנתק/i });
      await user.click(logoutButton);

      await waitFor(() => {
        expect(supabase.auth.signOut).toHaveBeenCalled();
      });

      // onLogout should still be called even if signOut has an error
      await waitFor(() => {
        expect(mockOnLogout).toHaveBeenCalled();
      });
    });
  });

  describe('HomePage Logout', () => {
    it('should call onLogout when logout button is clicked', async () => {
      const user = userEvent.setup();
      const mockOnLogout = vi.fn();

      render(<HomePage user={mockPatientUser} onLogout={mockOnLogout} />);

      const logoutButton = screen.getByRole('button', { name: /←/i });
      await user.click(logoutButton);

      expect(mockOnLogout).toHaveBeenCalled();
    });

    it('should not render logout button if onLogout is not provided', () => {
      render(<HomePage user={mockPatientUser} />);

      const logoutButton = screen.queryByRole('button', { name: /←/i });
      expect(logoutButton).not.toBeInTheDocument();
    });

    it('should display user information correctly', () => {
      render(<HomePage user={mockPatientUser} onLogout={vi.fn()} />);

      expect(screen.getByText('ישראל ישראלי')).toBeInTheDocument();
      expect(screen.getByText('מטופל')).toBeInTheDocument();
    });
  });

  describe('Logout Integration', () => {
    it('should complete full logout flow for admin', async () => {
      const user = userEvent.setup();
      const mockOnLogout = vi.fn();

      const mockSignOutResponse = {
        error: null,
      };

      vi.mocked(supabase.auth.signOut).mockResolvedValue(mockSignOutResponse as any);

      render(<AdminHomePage user={mockAdminUser} onLogout={mockOnLogout} />);

      // Verify user is displayed
      expect(screen.getByText(/שלום, מנהל מערכת/i)).toBeInTheDocument();

      // Click logout
      const logoutButton = screen.getByRole('button', { name: /התנתק/i });
      await user.click(logoutButton);

      // Verify signOut was called
      await waitFor(() => {
        expect(supabase.auth.signOut).toHaveBeenCalled();
      });

      // Verify onLogout callback was called
      await waitFor(() => {
        expect(mockOnLogout).toHaveBeenCalled();
      });
    });

    it('should complete full logout flow for patient', async () => {
      const user = userEvent.setup();
      const mockOnLogout = vi.fn();

      render(<HomePage user={mockPatientUser} onLogout={mockOnLogout} />);

      // Verify user is displayed
      expect(screen.getByText(/שלום, ישראל ישראלי/i)).toBeInTheDocument();

      // Click logout
      const logoutButton = screen.getByRole('button', { name: /←/i });
      await user.click(logoutButton);

      // Verify onLogout callback was called
      expect(mockOnLogout).toHaveBeenCalled();
    });
  });
});

