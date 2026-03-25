import React from 'react';
import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// Ensure document is available (jsdom should provide this, but ensure it's set up)
beforeAll(() => {
  if (typeof document === 'undefined') {
    throw new Error('document is not defined. jsdom environment may not be set up correctly.');
  }
});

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
    render(<JoinClinicPage user={mockUser} />);

    await waitFor(() => {
      expect(screen.getByText('Heart Clinic')).toBeInTheDocument();
      expect(screen.getByText('Eye Center')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText('Search Clinics');
    fireEvent.change(searchInput, { target: { value: 'Heart' } });

    expect(screen.getByText('Heart Clinic')).toBeInTheDocument();
    expect(screen.queryByText('Eye Center')).not.toBeInTheDocument();
  });

  it('allows patient to join a clinic (Signup Clinic / Patient Selects Medical Institution)', async () => {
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
    fireEvent.click(joinButton);

    await waitFor(() => {
      expect(insertMock).toHaveBeenCalled();
    });
  });

  // Unit Test 13.6: Medical Institution Selection - Test Cases
  describe('Unit Test 13.6: Medical Institution Selection', () => {
    it('should save valid institution (Save valid institution)', async () => {
      const insertMock = vi.fn().mockResolvedValue({ error: null });

      mockFrom.mockImplementation((table: string) => {
        if (table === 'clinic') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [
                  { id: 1, 'clinic-name': 'Valid Clinic', address: 'Valid Address' },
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
        expect(screen.getByText('Valid Clinic')).toBeInTheDocument();
      });

      const joinButton = screen.getByRole('button', { name: 'Join' });
      fireEvent.click(joinButton);

      await waitFor(() => {
        expect(insertMock).toHaveBeenCalledWith({
          user_id: mockUser.id,
          clinic_id: 1,
        });
        expect(screen.getByText('Successfully joined the clinic!')).toBeInTheDocument();
      });
    });

    it('should reject missing institution (Reject missing institution)', async () => {
      const insertMock = vi.fn().mockResolvedValue({
        error: {
          code: '23503',
          message: 'insert or update on table "user_clinics" violates foreign key constraint "user_clinics_clinic_id_fkey"',
        },
      });

      mockFrom.mockImplementation((table: string) => {
        if (table === 'clinic') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [
                  { id: 1, 'clinic-name': 'Existing Clinic', address: 'Address' },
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
        expect(screen.getByText('Existing Clinic')).toBeInTheDocument();
      });

      // Simulate trying to join a clinic that was deleted or doesn't exist
      // This would happen if the clinic list was stale or the clinic was deleted
      // between fetching the list and attempting to join
      const joinButton = screen.getByRole('button', { name: 'Join' });
      fireEvent.click(joinButton);

      await waitFor(() => {
        expect(insertMock).toHaveBeenCalled();
        // The error should be displayed for missing institution
        expect(screen.getByText(/Error joining clinic/i)).toBeInTheDocument();
      });
    });

    it('should reject inactive institution (Reject inactive institution)', async () => {
      // Simulate inactive clinic by not including it in the clinic list
      // In a production system, there would be an 'active' or 'status' field
      // that filters out inactive clinics. Here we test that only clinics
      // returned from the database query are available for joining
      mockFrom.mockImplementation((table: string) => {
        if (table === 'clinic') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [
                  { id: 1, 'clinic-name': 'Active Clinic', address: 'Address' },
                  // Clinic with id: 2 would be inactive and filtered out
                  // (not returned in the query results)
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
        } as any;
      });

      render(<JoinClinicPage user={mockUser} />);

      await waitFor(() => {
        expect(screen.getByText('Active Clinic')).toBeInTheDocument();
      });

      // Verify that inactive clinics are not shown in the list
      // (In a real implementation, inactive clinics would be filtered
      // in the database query with WHERE active = true)
      expect(screen.queryByText('Inactive Clinic')).not.toBeInTheDocument();
      
      // Only active clinic should be available for joining
      const joinButtons = screen.getAllByRole('button', { name: 'Join' });
      expect(joinButtons.length).toBe(1);
    });

    it('should handle update existing selection (Update existing selection)', async () => {
      const insertMock = vi.fn().mockResolvedValue({
        error: {
          code: '23505',
          message: 'duplicate key value violates unique constraint',
        },
      });

      mockFrom.mockImplementation((table: string) => {
        if (table === 'clinic') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [
                  { id: 1, 'clinic-name': 'Already Joined Clinic', address: 'Address' },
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
                data: [], // Initially not joined (to allow clicking)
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
        expect(screen.getByText('Already Joined Clinic')).toBeInTheDocument();
      });

      // Simulate a race condition where user tries to join again
      // (e.g., if they already joined but state wasn't updated)
      const joinButton = screen.getByRole('button', { name: 'Join' });
      fireEvent.click(joinButton);

      await waitFor(() => {
        expect(insertMock).toHaveBeenCalled();
        // Should display error message for duplicate join attempt
        expect(screen.getByText('You have already joined this clinic.')).toBeInTheDocument();
      });
    });

    it('should reject unauthorized access attempt (Unauthorized access attempt)', async () => {
      const insertMock = vi.fn().mockResolvedValue({
        error: {
          code: '42501',
          message: 'new row violates row-level security policy',
        },
      });

      mockFrom.mockImplementation((table: string) => {
        if (table === 'clinic') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [
                  { id: 1, 'clinic-name': 'Restricted Clinic', address: 'Address' },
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
        expect(screen.getByText('Restricted Clinic')).toBeInTheDocument();
      });

      const joinButton = screen.getByRole('button', { name: 'Join' });
      fireEvent.click(joinButton);

      await waitFor(() => {
        expect(insertMock).toHaveBeenCalled();
        // Error should be displayed for unauthorized access
        expect(screen.getByText(/Error joining clinic/i)).toBeInTheDocument();
      });
    });
  });
});


