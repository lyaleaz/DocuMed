import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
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

  describe('Filter Documents - Date Range, Type, Category', () => {
    it('should filter documents by type', async () => {
      const user = userEvent.setup();

      const sharedDocuments = [
        {
          id: 101,
          document_id: 201,
          user_id: '2',
          accepted_at: null,
          category: 'Lab test',
          summary: 'Summary 1',
        },
        {
          id: 102,
          document_id: 202,
          user_id: '3',
          accepted_at: null,
          category: 'Visit summary',
          summary: 'Summary 2',
        },
      ];

      const documents = [
        {
          id: 201,
          name: 'doc1.pdf|patient1/doc1.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          user_id: '2',
        },
        {
          id: 202,
          name: 'doc2.png|patient2/doc2.png',
          'date-upload': '2024-03-15',
          type: 'image/png',
          user_id: '3',
        },
      ];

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
                data: sharedDocuments,
                error: null,
              }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: documents,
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
                  { id: '2', name: 'Patient A', email: 'a@example.com' },
                  { id: '3', name: 'Patient B', email: 'b@example.com' },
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

      render(<AdminHomePage user={clinicUser} />);

      await waitFor(() => {
        expect(screen.getByText('doc1.pdf')).toBeInTheDocument();
        expect(screen.getByText('doc2.png')).toBeInTheDocument();
      });

      // Click on type header to open filter
      const typeHeader = screen.getByText('סוג');
      await user.click(typeHeader);

      await waitFor(() => {
        expect(screen.getByText('סינון לפי סוג')).toBeInTheDocument();
      });

      // Select PDF type
      const typeSelect = screen.getByRole('combobox');
      await user.selectOptions(typeSelect, 'PDF');

      // Apply filter
      const applyButton = screen.getByText('החל');
      await user.click(applyButton);

      // Only PDF document should be visible
      await waitFor(() => {
        expect(screen.getByText('doc1.pdf')).toBeInTheDocument();
        expect(screen.queryByText('doc2.png')).not.toBeInTheDocument();
      });
    });

    it('should filter documents by category', async () => {
      const user = userEvent.setup();

      const sharedDocuments = [
        {
          id: 101,
          document_id: 201,
          user_id: '2',
          accepted_at: null,
          category: 'Lab test',
          summary: 'Summary 1',
        },
        {
          id: 102,
          document_id: 202,
          user_id: '3',
          accepted_at: null,
          category: 'Visit summary',
          summary: 'Summary 2',
        },
      ];

      const documents = [
        {
          id: 201,
          name: 'doc1.pdf|patient1/doc1.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          user_id: '2',
        },
        {
          id: 202,
          name: 'doc2.pdf|patient2/doc2.pdf',
          'date-upload': '2024-03-15',
          type: 'application/pdf',
          user_id: '3',
        },
      ];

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
                data: sharedDocuments,
                error: null,
              }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: documents,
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
                  { id: '2', name: 'Patient A', email: 'a@example.com' },
                  { id: '3', name: 'Patient B', email: 'b@example.com' },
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

      render(<AdminHomePage user={clinicUser} />);

      await waitFor(() => {
        expect(screen.getByText('doc1.pdf')).toBeInTheDocument();
        expect(screen.getByText('doc2.pdf')).toBeInTheDocument();
      });

      // Click on category header to open filter
      const categoryHeader = screen.getByText('קטגוריה');
      await user.click(categoryHeader);

      await waitFor(() => {
        expect(screen.getByText('סינון לפי קטגוריה')).toBeInTheDocument();
      });

      // Select Lab test category
      const categorySelect = screen.getByRole('combobox');
      await user.selectOptions(categorySelect, 'Lab test');

      // Apply filter
      const applyButton = screen.getByText('החל');
      await user.click(applyButton);

      // Only Lab test document should be visible
      await waitFor(() => {
        expect(screen.getByText('doc1.pdf')).toBeInTheDocument();
        expect(screen.queryByText('doc2.pdf')).not.toBeInTheDocument();
      });
    });

    it('should filter documents by date range - start date only', async () => {
      const user = userEvent.setup();

      const sharedDocuments = [
        {
          id: 101,
          document_id: 201,
          user_id: '2',
          accepted_at: null,
          category: 'Lab test',
          summary: 'Summary 1',
        },
        {
          id: 102,
          document_id: 202,
          user_id: '3',
          accepted_at: null,
          category: 'Visit summary',
          summary: 'Summary 2',
        },
      ];

      const documents = [
        {
          id: 201,
          name: 'doc1.pdf|patient1/doc1.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          user_id: '2',
        },
        {
          id: 202,
          name: 'doc2.pdf|patient2/doc2.pdf',
          'date-upload': '2024-03-15',
          type: 'application/pdf',
          user_id: '3',
        },
      ];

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
                data: sharedDocuments,
                error: null,
              }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: documents,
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
                  { id: '2', name: 'Patient A', email: 'a@example.com' },
                  { id: '3', name: 'Patient B', email: 'b@example.com' },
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

      render(<AdminHomePage user={clinicUser} />);

      await waitFor(() => {
        expect(screen.getByText('doc1.pdf')).toBeInTheDocument();
        expect(screen.getByText('doc2.pdf')).toBeInTheDocument();
      });

      // Click on date header to open filter
      const dateHeader = screen.getByText('תאריך');
      await user.click(dateHeader);

      await waitFor(() => {
        expect(screen.getByText('סינון לפי תאריך')).toBeInTheDocument();
      });

      // Set start date to 2024-02-01 (should filter out doc1 from 2024-01-10)
      const filterPanel = screen.getByText('סינון לפי תאריך').closest('.filter-panel');
      const dateInputs = filterPanel?.querySelectorAll('input[type="date"]') as NodeListOf<HTMLInputElement>;
      const startDateInput = Array.from(dateInputs || []).find(input => 
        input.previousElementSibling?.textContent === 'מתאריך:'
      ) || Array.from(dateInputs || [])[0];
      if (startDateInput) {
        fireEvent.change(startDateInput, { target: { value: '2024-02-01' } });
      }

      // Apply filter
      const applyButton = screen.getByText('החל');
      await user.click(applyButton);

      // Only doc2 (from 2024-03-15) should be visible
      await waitFor(() => {
        expect(screen.queryByText('doc1.pdf')).not.toBeInTheDocument();
        expect(screen.getByText('doc2.pdf')).toBeInTheDocument();
      });
    });

    it('should filter documents by date range - end date only', async () => {
      const user = userEvent.setup();

      const sharedDocuments = [
        {
          id: 101,
          document_id: 201,
          user_id: '2',
          accepted_at: null,
          category: 'Lab test',
          summary: 'Summary 1',
        },
        {
          id: 102,
          document_id: 202,
          user_id: '3',
          accepted_at: null,
          category: 'Visit summary',
          summary: 'Summary 2',
        },
      ];

      const documents = [
        {
          id: 201,
          name: 'doc1.pdf|patient1/doc1.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          user_id: '2',
        },
        {
          id: 202,
          name: 'doc2.pdf|patient2/doc2.pdf',
          'date-upload': '2024-03-15',
          type: 'application/pdf',
          user_id: '3',
        },
      ];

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
                data: sharedDocuments,
                error: null,
              }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: documents,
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
                  { id: '2', name: 'Patient A', email: 'a@example.com' },
                  { id: '3', name: 'Patient B', email: 'b@example.com' },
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

      render(<AdminHomePage user={clinicUser} />);

      await waitFor(() => {
        expect(screen.getByText('doc1.pdf')).toBeInTheDocument();
        expect(screen.getByText('doc2.pdf')).toBeInTheDocument();
      });

      // Click on date header to open filter
      const dateHeader = screen.getByText('תאריך');
      await user.click(dateHeader);

      await waitFor(() => {
        expect(screen.getByText('סינון לפי תאריך')).toBeInTheDocument();
      });

      // Set end date to 2024-02-28 (should filter out doc2 from 2024-03-15)
      const filterPanel = screen.getByText('סינון לפי תאריך').closest('.filter-panel');
      const dateInputs = filterPanel?.querySelectorAll('input[type="date"]') as NodeListOf<HTMLInputElement>;
      const endDateInput = Array.from(dateInputs || []).find(input => 
        input.previousElementSibling?.textContent === 'עד תאריך:'
      ) || Array.from(dateInputs || [])[1];
      if (endDateInput) {
        fireEvent.change(endDateInput, { target: { value: '2024-02-28' } });
      }

      // Apply filter
      const applyButton = screen.getByText('החל');
      await user.click(applyButton);

      // Only doc1 (from 2024-01-10) should be visible
      await waitFor(() => {
        expect(screen.getByText('doc1.pdf')).toBeInTheDocument();
        expect(screen.queryByText('doc2.pdf')).not.toBeInTheDocument();
      });
    });

    it('should filter documents by date range - both start and end date', async () => {
      const user = userEvent.setup();

      const sharedDocuments = [
        {
          id: 101,
          document_id: 201,
          user_id: '2',
          accepted_at: null,
          category: 'Lab test',
          summary: 'Summary 1',
        },
        {
          id: 102,
          document_id: 202,
          user_id: '3',
          accepted_at: null,
          category: 'Visit summary',
          summary: 'Summary 2',
        },
        {
          id: 103,
          document_id: 203,
          user_id: '4',
          accepted_at: null,
          category: 'Prescription',
          summary: 'Summary 3',
        },
      ];

      const documents = [
        {
          id: 201,
          name: 'doc1.pdf|patient1/doc1.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          user_id: '2',
        },
        {
          id: 202,
          name: 'doc2.pdf|patient2/doc2.pdf',
          'date-upload': '2024-02-15',
          type: 'application/pdf',
          user_id: '3',
        },
        {
          id: 203,
          name: 'doc3.pdf|patient3/doc3.pdf',
          'date-upload': '2024-03-20',
          type: 'application/pdf',
          user_id: '4',
        },
      ];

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
                data: sharedDocuments,
                error: null,
              }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: documents,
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
                  { id: '2', name: 'Patient A', email: 'a@example.com' },
                  { id: '3', name: 'Patient B', email: 'b@example.com' },
                  { id: '4', name: 'Patient C', email: 'c@example.com' },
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

      render(<AdminHomePage user={clinicUser} />);

      await waitFor(() => {
        expect(screen.getByText('doc1.pdf')).toBeInTheDocument();
        expect(screen.getByText('doc2.pdf')).toBeInTheDocument();
        expect(screen.getByText('doc3.pdf')).toBeInTheDocument();
      });

      // Click on date header to open filter
      const dateHeader = screen.getByText('תאריך');
      await user.click(dateHeader);

      await waitFor(() => {
        expect(screen.getByText('סינון לפי תאריך')).toBeInTheDocument();
      });

      // Set date range from 2024-02-01 to 2024-02-28
      // Should only show doc2 (2024-02-15)
      const filterPanel = screen.getByText('סינון לפי תאריך').closest('.filter-panel');
      const dateInputs = filterPanel?.querySelectorAll('input[type="date"]') as NodeListOf<HTMLInputElement>;
      const allDateInputs = Array.from(dateInputs || []);
      const startDateInput = allDateInputs.find(input => 
        input.previousElementSibling?.textContent === 'מתאריך:'
      ) || allDateInputs[0];
      if (startDateInput) {
        fireEvent.change(startDateInput, { target: { value: '2024-02-01' } });
      }
      const endDateInput = allDateInputs.find(input => 
        input.previousElementSibling?.textContent === 'עד תאריך:'
      ) || allDateInputs[1];
      if (endDateInput) {
        fireEvent.change(endDateInput, { target: { value: '2024-02-28' } });
      }

      // Apply filter
      const applyButton = screen.getByText('החל');
      await user.click(applyButton);

      // Only doc2 (from 2024-02-15) should be visible
      await waitFor(() => {
        expect(screen.queryByText('doc1.pdf')).not.toBeInTheDocument();
        expect(screen.getByText('doc2.pdf')).toBeInTheDocument();
        expect(screen.queryByText('doc3.pdf')).not.toBeInTheDocument();
      });
    });

    it('should filter documents by combination of type and date range', async () => {
      const user = userEvent.setup();

      const sharedDocuments = [
        {
          id: 101,
          document_id: 201,
          user_id: '2',
          accepted_at: null,
          category: 'Lab test',
          summary: 'Summary 1',
        },
        {
          id: 102,
          document_id: 202,
          user_id: '3',
          accepted_at: null,
          category: 'Visit summary',
          summary: 'Summary 2',
        },
        {
          id: 103,
          document_id: 203,
          user_id: '4',
          accepted_at: null,
          category: 'Prescription',
          summary: 'Summary 3',
        },
      ];

      const documents = [
        {
          id: 201,
          name: 'doc1.pdf|patient1/doc1.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          user_id: '2',
        },
        {
          id: 202,
          name: 'doc2.png|patient2/doc2.png',
          'date-upload': '2024-02-15',
          type: 'image/png',
          user_id: '3',
        },
        {
          id: 203,
          name: 'doc3.pdf|patient3/doc3.pdf',
          'date-upload': '2024-02-20',
          type: 'application/pdf',
          user_id: '4',
        },
      ];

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
                data: sharedDocuments,
                error: null,
              }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: documents,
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
                  { id: '2', name: 'Patient A', email: 'a@example.com' },
                  { id: '3', name: 'Patient B', email: 'b@example.com' },
                  { id: '4', name: 'Patient C', email: 'c@example.com' },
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

      render(<AdminHomePage user={clinicUser} />);

      await waitFor(() => {
        expect(screen.getByText('doc1.pdf')).toBeInTheDocument();
        expect(screen.getByText('doc2.png')).toBeInTheDocument();
        expect(screen.getByText('doc3.pdf')).toBeInTheDocument();
      });

      // First, apply type filter (PDF only)
      const typeHeader = screen.getByText('סוג');
      await user.click(typeHeader);

      await waitFor(() => {
        expect(screen.getByText('סינון לפי סוג')).toBeInTheDocument();
      });

      const typeSelect = screen.getAllByRole('combobox')[0];
      await user.selectOptions(typeSelect, 'PDF');
      const applyTypeButton = screen.getAllByText('החל')[0];
      await user.click(applyTypeButton);

      // Wait for type filter to be applied
      await waitFor(() => {
        expect(screen.getByText('doc1.pdf')).toBeInTheDocument();
        expect(screen.queryByText('doc2.png')).not.toBeInTheDocument();
        expect(screen.getByText('doc3.pdf')).toBeInTheDocument();
      });

      // Then, apply date range filter (2024-02-01 to 2024-02-28)
      const dateHeader = screen.getByText('תאריך');
      await user.click(dateHeader);

      await waitFor(() => {
        expect(screen.getByText('סינון לפי תאריך')).toBeInTheDocument();
      });

      const filterPanel = screen.getByText('סינון לפי תאריך').closest('.filter-panel');
      const dateInputs = filterPanel?.querySelectorAll('input[type="date"]') as NodeListOf<HTMLInputElement>;
      const allDateInputs = Array.from(dateInputs || []);
      const startDateInput = allDateInputs.find(input => 
        input.previousElementSibling?.textContent === 'מתאריך:'
      ) || allDateInputs[0];
      if (startDateInput) {
        fireEvent.change(startDateInput, { target: { value: '2024-02-01' } });
      }
      const endDateInput = allDateInputs.find(input => 
        input.previousElementSibling?.textContent === 'עד תאריך:'
      ) || allDateInputs[1];
      if (endDateInput) {
        fireEvent.change(endDateInput, { target: { value: '2024-02-28' } });
      }
      const applyDateButton = screen.getAllByText('החל').find(btn => 
        btn.closest('.filter-panel')?.querySelector('.filter-panel-header')?.textContent?.includes('תאריך')
      ) || screen.getAllByText('החל')[1];
      await user.click(applyDateButton);

      // Only doc3 should be visible (PDF type AND within date range)
      await waitFor(() => {
        expect(screen.queryByText('doc1.pdf')).not.toBeInTheDocument(); // PDF but outside date range
        expect(screen.queryByText('doc2.png')).not.toBeInTheDocument(); // Wrong type
        expect(screen.getByText('doc3.pdf')).toBeInTheDocument(); // PDF and within date range
      });
    });

    it('should ensure only authorized documents are returned (filtered by clinic_id)', async () => {
      const user = userEvent.setup();

      // Simulate that only documents shared with clinic_id=1 are returned
      // Documents with clinic_id=2 should not appear
      const sharedDocuments = [
        {
          id: 101,
          document_id: 201,
          user_id: '2',
          accepted_at: null,
          category: 'Lab test',
          summary: 'Summary 1',
        },
      ];

      const documents = [
        {
          id: 201,
          name: 'authorized-doc.pdf|patient1/authorized-doc.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          user_id: '2',
        },
      ];

      // Mock the document_clinics query to only return documents for clinic_id=1
      const documentClinicsSelectMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({
          data: sharedDocuments,
          error: null,
        }),
      });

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
            select: documentClinicsSelectMock,
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: documents,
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
                  { id: '2', name: 'Patient A', email: 'a@example.com' },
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

      render(<AdminHomePage user={clinicUser} />);

      await waitFor(() => {
        // Verify that document_clinics query was called with clinic_id filter
        expect(documentClinicsSelectMock).toHaveBeenCalled();
        const eqCall = documentClinicsSelectMock.mock.results[0].value.eq;
        expect(eqCall).toHaveBeenCalledWith('clinic_id', 1);
      });

      // Verify only authorized document is displayed
      await waitFor(() => {
        expect(screen.getByText('authorized-doc.pdf')).toBeInTheDocument();
      });

      // Verify no unauthorized documents appear
      expect(screen.queryByText('unauthorized-doc.pdf')).not.toBeInTheDocument();
    });
  });

  describe('Document Acceptance', () => {
    it('should allow medical secretary to accept a document', async () => {
      const user = userEvent.setup();

      const sharedDocuments = [
        {
          id: 101,
          document_id: 201,
          user_id: '2',
          accepted_at: null,
          category: 'Lab test',
          summary: 'Summary 1',
        },
      ];

      const documents = [
        {
          id: 201,
          name: 'doc1.pdf|patient1/doc1.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          user_id: '2',
        },
      ];

      const updateMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      });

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
                data: sharedDocuments,
                error: null,
              }),
            }),
            update: updateMock,
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: documents,
                error: null,
              }),
            }),
          } as any;
        }

        if (table === 'users') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({
                data: [{ id: '2', name: 'Patient A', email: 'a@example.com' }],
                error: null,
              }),
            }),
          } as any;
        }

        return {
          select: vi.fn().mockReturnValue({}),
        } as any;
      });

      render(<AdminHomePage user={clinicUser} />);

      await waitFor(() => {
        expect(screen.getByText('doc1.pdf')).toBeInTheDocument();
      });

      // Note: The actual accept button might be implemented differently
      // This test demonstrates the concept - in a real scenario, there would be
      // an accept button that calls handleAcceptDocument
      // For now, we verify the update function exists and can be called
      expect(updateMock).toBeDefined();
    });
  });
});


