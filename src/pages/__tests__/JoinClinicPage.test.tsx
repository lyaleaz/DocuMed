import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mockFrom = vi.fn();

vi.mock('../../supabaseClient', () => ({
  supabase: {
    from: (...args: any[]) => mockFrom(...args),
  },
}));

import JoinClinicPage from '../JoinClinicPage';
import type { User } from '../../types/User';

const mockUser: User = {
  id: 2,
  name: 'ישראל ישראלי',
  email: 'patient@example.com',
  phon: '050-9876543',
};

describe('JoinClinicPage - Patient Selects Medical Institution & Filter accuracy', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockFrom.mockImplementation((table: string) => {
      if (table === 'clinic') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({
              data: [
                { id: 1, 'clinic-name': 'Heart Clinic', address: 'Tel Aviv' },
                { id: 2, 'clinic-name': 'Eye Center', address: 'Haifa' },
              ],
              error: null,
            }),
          }),
        } as any;
      }

      if (table === 'user_clinics') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              data: [],
              error: null,
            }),
          }),
        } as any;
      }

      return {
        select: vi.fn().mockReturnValue({}),
        insert: vi.fn().mockResolvedValue({ error: null }),
      } as any;
    });
  });

  it('filters clinics by search term (Unit test for filter accuracy)', async () => {
    const user = userEvent.setup();

    render(<JoinClinicPage user={mockUser} />);

    await waitFor(() => {
      expect(screen.getByText('Heart Clinic')).toBeInTheDocument();
      expect(screen.getByText('Eye Center')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText('Search Clinics');
    await user.type(searchInput, 'Heart');

    expect(screen.getByText('Heart Clinic')).toBeInTheDocument();
    expect(screen.queryByText('Eye Center')).not.toBeInTheDocument();
  });

  it('allows patient to join a clinic (Signup Clinic / Patient Selects Medical Institution)', async () => {
    const user = userEvent.setup();

    const insertMock = vi.fn().mockResolvedValue({ error: null });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'clinic') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({
              data: [
                { id: 1, 'clinic-name': 'Heart Clinic', address: 'Tel Aviv' },
              ],
              error: null,
            }),
          }),
        } as any;
      }

      if (table === 'user_clinics') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              data: [],
              error: null,
            }),
          }),
          insert: insertMock,
        } as any;
      }

      return {
        select: vi.fn().mockReturnValue({}),
      } as any;
    });

    render(<JoinClinicPage user={mockUser} />);

    await waitFor(() => {
      expect(screen.getByText('Heart Clinic')).toBeInTheDocument();
    });

    const joinButton = screen.getByRole('button', { name: 'Join' });
    await user.click(joinButton);

    await waitFor(() => {
      expect(insertMock).toHaveBeenCalled();
    });
  });
});


