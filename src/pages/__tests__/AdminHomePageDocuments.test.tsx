import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mockFrom = vi.fn();

vi.mock('../../supabaseClient', () => ({
  supabase: {
    auth: {
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
    from: (...args: any[]) => mockFrom(...args),
    rpc: vi.fn().mockResolvedValue({ data: [], error: null }),
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: vi.fn().mockResolvedValue({
          data: { signedUrl: 'https://example.com/doc.pdf' },
          error: null,
        }),
        getPublicUrl: vi.fn().mockReturnValue({
          data: { publicUrl: 'https://example.com/doc.pdf' },
        }),
      })),
    },
  },
}));

import AdminHomePage from '../AdminHomePage';
import type { User } from '../../types/User';

const clinicUser: User = {
  id: 10,
  name: 'Clinic User',
  email: 'clinic@example.com',
  phon: '050-0000000',
  role: 'clinic',
};

describe('AdminHomePage - Medical Secretary Views Patient Documents & Filters', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockFrom.mockImplementation((table: string) => {
      if (table === 'clinic') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { id: 1 },
                error: null,
              }),
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: 1 },
                error: null,
              }),
            }),
          }),
        } as any;
      }

      if (table === 'document_clinics') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              data: [
                {
                  id: 101,
                  document_id: 201,
                  accepted_at: null,
                  category: 'Lab test',
                  summary: 'Short summary',
                },
                {
                  id: 102,
                  document_id: 202,
                  accepted_at: null,
                  category: 'Visit summary',
                  summary: 'Other summary',
                },
              ],
              error: null,
            }),
          }),
        } as any;
      }

      if (table === 'documents') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({
              data: [
                {
                  id: 201,
                  name: 'blood.pdf|patient1/blood.pdf',
                  'date-upload': '2024-01-10',
                  type: 'application/pdf',
                  user_id: 2,
                },
                {
                  id: 202,
                  name: 'visit.pdf|patient2/visit.pdf',
                  'date-upload': '2024-02-15',
                  type: 'application/pdf',
                  user_id: 3,
                },
              ],
              error: null,
            }),
          }),
        } as any;
      }

      if (table === 'users') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({
              data: [
                { id: 2, name: 'Patient A', email: 'a@example.com' },
                { id: 3, name: 'Patient B', email: 'b@example.com' },
              ],
              error: null,
            }),
          }),
        } as any;
      }

      return {
        select: vi.fn().mockReturnValue({}),
      } as any;
    });
  });

  it('displays shared documents for the clinic (Medical Secretary Views Patient Documents)', async () => {
    render(<AdminHomePage user={clinicUser} />);

    await waitFor(() => {
      expect(screen.getByText('blood.pdf')).toBeInTheDocument();
      expect(screen.getByText('visit.pdf')).toBeInTheDocument();
    });
  });

  it('filters documents by category and date text (Unit test for filter accuracy)', async () => {
    const user = userEvent.setup();

    render(<AdminHomePage user={clinicUser} />);

    await waitFor(() => {
      expect(screen.getByText('blood.pdf')).toBeInTheDocument();
      expect(screen.getByText('visit.pdf')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText('חיפוש לפי קטגוריה או תאריך...');

    // Filter by category text
    await user.clear(searchInput);
    await user.type(searchInput, 'Lab test');

    await waitFor(() => {
      expect(screen.getByText('blood.pdf')).toBeInTheDocument();
      expect(screen.queryByText('visit.pdf')).not.toBeInTheDocument();
    });

    // Filter by year (date based search)
    await user.clear(searchInput);
    await user.type(searchInput, '2024');

    await waitFor(() => {
      // Both documents are from 2024, so both remain visible
      expect(screen.getByText('blood.pdf')).toBeInTheDocument();
      expect(screen.getByText('visit.pdf')).toBeInTheDocument();
    });
  });
});


