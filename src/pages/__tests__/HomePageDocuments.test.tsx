import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// Mock Supabase BEFORE importing the component
const mockFrom = vi.fn();
const mockStorageFrom = vi.fn();
const mockProcessDocument = vi.fn();

vi.mock('../../supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: { user: { id: '2', email: 'patient@example.com' } } },
        error: null,
      }),
    },
    from: (...args: any[]) => mockFrom(...args),
    storage: {
      from: (...args: any[]) => mockStorageFrom(...args),
      listBuckets: vi.fn().mockResolvedValue({ data: [], error: null }),
    },
  },
}));

vi.mock('../../services/documentAnalysis', () => ({
  processDocument: (...args: any[]) => mockProcessDocument(...args),
}));

import HomePage from '../HomePage';
import type { User } from '../../types/User';
import { supabase } from '../../supabaseClient';

const mockUser: User = {
  id: 2,
  name: 'ישראל ישראלי',
  email: 'patient@example.com',
  phon: '050-9876543',
};

describe('HomePage - Documents and Upload flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default storage behavior (used by DocumentDownloadButton)
    mockStorageFrom.mockReturnValue({
      createSignedUrl: vi.fn().mockResolvedValue({
        data: { signedUrl: 'https://example.com/doc.pdf' },
        error: null,
      }),
      getPublicUrl: vi.fn().mockReturnValue({
        data: { publicUrl: 'https://example.com/doc.pdf' },
      }),
    });

    // Default from() behavior – individual tests can override by mocking
    mockFrom.mockImplementation((table: string) => {
      if (table === 'user_clinics') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        } as any;
      }

      if (table === 'documents') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        } as any;
      }

      if (table === 'document_clinics') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        } as any;
      }

      return {
        select: vi.fn().mockReturnValue({}),
      } as any;
    });
  });

  it('shows user uploaded documents when section is expanded (View Uploaded Documents)', async () => {
    const documents = [
      {
        id: 1,
        user_id: mockUser.id,
        name: 'blood-test.pdf|2/blood-test.pdf',
        'date-upload': '2024-01-10',
        type: 'application/pdf',
        category: 'Lab test / Blood test',
        summary: 'Blood test summary',
      },
      {
        id: 2,
        user_id: 999, // Different user – should be filtered out
        name: 'other-user.pdf|999/other-user.pdf',
        'date-upload': '2024-01-11',
        type: 'application/pdf',
        category: 'Other',
        summary: 'Other summary',
      },
    ];

    mockFrom.mockImplementation((table: string) => {
      if (table === 'user_clinics') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        } as any;
      }

      if (table === 'documents') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: documents, error: null }),
          }),
        } as any;
      }

      if (table === 'document_clinics') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        } as any;
      }

      return {
        select: vi.fn().mockReturnValue({}),
      } as any;
    });

    render(<HomePage user={mockUser} />);

    // Open "My Documents" accordion
    const documentsHeader = screen.getByText('המסמכים שלי');
    await userEvent.click(documentsHeader);

    // Wait for the table to render with only the current user's document
    await waitFor(() => {
      expect(screen.getByText('blood-test.pdf')).toBeInTheDocument();
    });

    expect(screen.queryByText('other-user.pdf')).not.toBeInTheDocument();

    // Total documents card should show 1 for the current user
    expect(screen.getByText('סה\"כ מסמכים')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('shows validation error when trying to upload without selecting a file (Upload Medical Document)', async () => {
    const user = userEvent.setup();

    render(<HomePage user={mockUser} />);

    const uploadButton = screen.getByRole('button', { name: 'העלאה' });
    await user.click(uploadButton);

    await waitFor(() => {
      expect(
        screen.getByText('אנא בחרו קובץ להעלאה'),
      ).toBeInTheDocument();
    });
  });

  it('uploads a document successfully and saves metadata (Upload Medical Document happy path)', async () => {
    const user = userEvent.setup();

    const mockFile = new File(['dummy-content'], 'report.pdf', {
      type: 'application/pdf',
    });

    // Mock processDocument so analysis is deterministic
    mockProcessDocument.mockResolvedValue({
      document_date: '2024-01-10',
      document_type: 'Visit summary',
      summary: 'Short summary',
    });

    const insertMock = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: { id: 123 },
          error: null,
        }),
      }),
    });

    const shareInsertMock = vi.fn().mockReturnValue({
      select: vi.fn().mockResolvedValue({
        data: [],
        error: null,
      }),
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'user_clinics') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        } as any;
      }

      if (table === 'documents') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
          insert: insertMock,
        } as any;
      }

      if (table === 'document_clinics') {
        return {
          insert: shareInsertMock,
        } as any;
      }

      return {
        select: vi.fn().mockReturnValue({}),
      } as any;
    });

    mockStorageFrom.mockReturnValue({
      upload: vi.fn().mockResolvedValue({
        data: { path: '2/report.pdf' },
        error: null,
      }),
    });

    // Auth session for upload
    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: { session: { user: { id: '2', email: 'patient@example.com' } } },
      error: null,
    } as any);

    render(<HomePage user={mockUser} />);

    const fileInput = screen.getByLabelText(/גררו קובץ לכאן או לחצו לבחירה/i)
      .closest('div')!
      .querySelector('input[type="file"]') as HTMLInputElement;

    await user.upload(fileInput, mockFile);

    const uploadButton = screen.getByRole('button', { name: 'העלאה' });
    await user.click(uploadButton);

    await waitFor(() => {
      expect(insertMock).toHaveBeenCalled();
    });
  });

  describe('Document Sharing with Clinics', () => {
    it('should allow patient to share document with joined clinics', async () => {
      const user = userEvent.setup();

      const documents = [
        {
          id: 1,
          user_id: mockUser.id,
          name: 'test.pdf|2/test.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          category: 'Lab test',
          summary: 'Test summary',
        },
      ];

      const joinedClinics = [
        { id: 1, name: 'Clinic A' },
        { id: 2, name: 'Clinic B' },
      ];

      const documentShares = [
        { document_id: 1, clinic_id: 1, accepted_at: null },
      ];

      const fetchDocumentMock = vi.fn().mockResolvedValue({
        data: { category: 'Lab test', summary: 'Test summary' },
        error: null,
      });

      const insertShareMock = vi.fn().mockReturnValue({
        select: vi.fn().mockResolvedValue({
          data: [{ id: 1, document_id: 1, clinic_id: 2 }],
          error: null,
        }),
      });

      mockFrom.mockImplementation((table: string) => {
        if (table === 'user_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                data: [
                  { clinic_id: 1, clinic: { id: 1, 'clinic-name': 'Clinic A' } },
                  { clinic_id: 2, clinic: { id: 2, 'clinic-name': 'Clinic B' } },
                ],
                error: null,
              }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: documents, error: null }),
              eq: vi.fn().mockReturnValue({
                single: fetchDocumentMock,
              }),
            }),
          } as any;
        }

        if (table === 'document_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({ data: documentShares, error: null }),
            }),
            insert: insertShareMock,
          } as any;
        }

        return {
          select: vi.fn().mockReturnValue({}),
        } as any;
      });

      render(<HomePage user={mockUser} />);

      // Open documents section
      const documentsHeader = screen.getByText('המסמכים שלי');
      await user.click(documentsHeader);

      await waitFor(() => {
        expect(screen.getByText('test.pdf')).toBeInTheDocument();
      });

      // Find and click checkbox to share with Clinic B
      const clinicBCheckbox = screen
        .getAllByRole('checkbox')
        .find((cb) => {
          const label = cb.closest('label');
          return label?.textContent?.includes('Clinic B');
        });

      if (clinicBCheckbox) {
        await user.click(clinicBCheckbox);

        await waitFor(() => {
          expect(insertShareMock).toHaveBeenCalled();
        });
      }
    });

    it('should allow patient to unshare document with clinic', async () => {
      const user = userEvent.setup();

      const documents = [
        {
          id: 1,
          user_id: mockUser.id,
          name: 'test.pdf|2/test.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          category: 'Lab test',
          summary: 'Test summary',
        },
      ];

      const documentShares = [
        { document_id: 1, clinic_id: 1, accepted_at: null },
      ];

      const deleteShareMock = vi.fn().mockResolvedValue({ error: null });

      mockFrom.mockImplementation((table: string) => {
        if (table === 'user_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                data: [
                  { clinic_id: 1, clinic: { id: 1, 'clinic-name': 'Clinic A' } },
                ],
                error: null,
              }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: documents, error: null }),
            }),
          } as any;
        }

        if (table === 'document_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({ data: documentShares, error: null }),
            }),
            delete: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: deleteShareMock,
              }),
            }),
          } as any;
        }

        return {
          select: vi.fn().mockReturnValue({}),
        } as any;
      });

      render(<HomePage user={mockUser} />);

      const documentsHeader = screen.getByText('המסמכים שלי');
      await user.click(documentsHeader);

      await waitFor(() => {
        expect(screen.getByText('test.pdf')).toBeInTheDocument();
      });

      // Find checked checkbox for Clinic A and uncheck it
      const clinicACheckbox = screen
        .getAllByRole('checkbox')
        .find((cb) => {
          const label = cb.closest('label');
          return label?.textContent?.includes('Clinic A') && cb.checked;
        });

      if (clinicACheckbox) {
        await user.click(clinicACheckbox);

        await waitFor(() => {
          expect(deleteShareMock).toHaveBeenCalled();
        });
      }
    });

    it('should show acceptance status for shared documents', async () => {
      const user = userEvent.setup();

      const documents = [
        {
          id: 1,
          user_id: mockUser.id,
          name: 'test.pdf|2/test.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          category: 'Lab test',
          summary: 'Test summary',
        },
      ];

      const documentShares = [
        {
          document_id: 1,
          clinic_id: 1,
          accepted_at: '2024-01-15T10:00:00Z',
        },
      ];

      mockFrom.mockImplementation((table: string) => {
        if (table === 'user_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                data: [
                  { clinic_id: 1, clinic: { id: 1, 'clinic-name': 'Clinic A' } },
                ],
                error: null,
              }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: documents, error: null }),
            }),
          } as any;
        }

        if (table === 'document_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({ data: documentShares, error: null }),
            }),
          } as any;
        }

        return {
          select: vi.fn().mockReturnValue({}),
        } as any;
      });

      render(<HomePage user={mockUser} />);

      const documentsHeader = screen.getByText('המסמכים שלי');
      await user.click(documentsHeader);

      await waitFor(() => {
        expect(screen.getByText('test.pdf')).toBeInTheDocument();
      });

      // Should show acceptance indicator (✓) for accepted documents
      // The acceptance indicator is shown in the label title
      const acceptedLabel = screen
        .getAllByRole('checkbox')
        .find((cb) => {
          const label = cb.closest('label');
          return label?.getAttribute('title')?.includes('אושר');
        });

      expect(acceptedLabel).toBeTruthy();
    });
  });

  describe('Filter Documents - Category, Date Range, Authorization', () => {
    it('should filter documents by category', async () => {
      const user = userEvent.setup();

      const documents = [
        {
          id: 1,
          user_id: mockUser.id,
          name: 'lab-test.pdf|2/lab-test.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          category: 'Lab test',
          summary: 'Lab test summary',
        },
        {
          id: 2,
          user_id: mockUser.id,
          name: 'visit-summary.pdf|2/visit-summary.pdf',
          'date-upload': '2024-01-15',
          type: 'application/pdf',
          category: 'Visit summary',
          summary: 'Visit summary',
        },
      ];

      mockFrom.mockImplementation((table: string) => {
        if (table === 'user_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: documents, error: null }),
            }),
          } as any;
        }

        if (table === 'document_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        return {
          select: vi.fn().mockReturnValue({}),
        } as any;
      });

      render(<HomePage user={mockUser} />);

      // Open documents section
      const documentsHeader = screen.getByText('המסמכים שלי');
      await user.click(documentsHeader);

      await waitFor(() => {
        expect(screen.getByText('lab-test.pdf')).toBeInTheDocument();
        expect(screen.getByText('visit-summary.pdf')).toBeInTheDocument();
      });

      // Select category filter
      const categorySelect = screen.getByRole('combobox');
      await user.selectOptions(categorySelect, 'Lab test');

      // Only Lab test document should be visible
      await waitFor(() => {
        expect(screen.getByText('lab-test.pdf')).toBeInTheDocument();
        expect(screen.queryByText('visit-summary.pdf')).not.toBeInTheDocument();
      });
    });

    it('should filter documents by date range - both start and end date', async () => {
      const user = userEvent.setup();

      const documents = [
        {
          id: 1,
          user_id: mockUser.id,
          name: 'doc1.pdf|2/doc1.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          category: 'Lab test',
          summary: 'Summary 1',
        },
        {
          id: 2,
          user_id: mockUser.id,
          name: 'doc2.pdf|2/doc2.pdf',
          'date-upload': '2024-02-15',
          type: 'application/pdf',
          category: 'Visit summary',
          summary: 'Summary 2',
        },
        {
          id: 3,
          user_id: mockUser.id,
          name: 'doc3.pdf|2/doc3.pdf',
          'date-upload': '2024-03-20',
          type: 'application/pdf',
          category: 'Prescription',
          summary: 'Summary 3',
        },
      ];

      mockFrom.mockImplementation((table: string) => {
        if (table === 'user_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: documents, error: null }),
            }),
          } as any;
        }

        if (table === 'document_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        return {
          select: vi.fn().mockReturnValue({}),
        } as any;
      });

      render(<HomePage user={mockUser} />);

      // Open documents section
      const documentsHeader = screen.getByText('המסמכים שלי');
      await user.click(documentsHeader);

      await waitFor(() => {
        expect(screen.getByText('doc1.pdf')).toBeInTheDocument();
        expect(screen.getByText('doc2.pdf')).toBeInTheDocument();
        expect(screen.getByText('doc3.pdf')).toBeInTheDocument();
      });

      // Set date range from 2024-02-01 to 2024-02-28
      // Should only show doc2 (2024-02-15)
      // Find date inputs by their labels
      const dateFilterItems = document.querySelectorAll('.date-filter-item');
      let startDateInput: HTMLInputElement | null = null;
      let endDateInput: HTMLInputElement | null = null;
      
      dateFilterItems.forEach(item => {
        const label = item.querySelector('.date-filter-label');
        const input = item.querySelector('input[type="date"]') as HTMLInputElement;
        if (label?.textContent?.includes('מתאריך:')) {
          startDateInput = input;
        } else if (label?.textContent?.includes('עד תאריך:')) {
          endDateInput = input;
        }
      });

      if (startDateInput) {
        fireEvent.change(startDateInput, { target: { value: '2024-02-01' } });
      }
      if (endDateInput) {
        fireEvent.change(endDateInput, { target: { value: '2024-02-28' } });
      }

      // Only doc2 (from 2024-02-15) should be visible
      await waitFor(() => {
        expect(screen.queryByText('doc1.pdf')).not.toBeInTheDocument();
        expect(screen.getByText('doc2.pdf')).toBeInTheDocument();
        expect(screen.queryByText('doc3.pdf')).not.toBeInTheDocument();
      }, { timeout: 3000 });
    });

    it('should filter documents by combination of category and date range', async () => {
      const user = userEvent.setup();

      const documents = [
        {
          id: 1,
          user_id: mockUser.id,
          name: 'lab1.pdf|2/lab1.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          category: 'Lab test',
          summary: 'Summary 1',
        },
        {
          id: 2,
          user_id: mockUser.id,
          name: 'visit1.pdf|2/visit1.pdf',
          'date-upload': '2024-02-15',
          type: 'application/pdf',
          category: 'Visit summary',
          summary: 'Summary 2',
        },
        {
          id: 3,
          user_id: mockUser.id,
          name: 'lab2.pdf|2/lab2.pdf',
          'date-upload': '2024-02-20',
          type: 'application/pdf',
          category: 'Lab test',
          summary: 'Summary 3',
        },
      ];

      mockFrom.mockImplementation((table: string) => {
        if (table === 'user_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: documents, error: null }),
            }),
          } as any;
        }

        if (table === 'document_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        return {
          select: vi.fn().mockReturnValue({}),
        } as any;
      });

      render(<HomePage user={mockUser} />);

      // Open documents section
      const documentsHeader = screen.getByText('המסמכים שלי');
      await user.click(documentsHeader);

      await waitFor(() => {
        expect(screen.getByText('lab1.pdf')).toBeInTheDocument();
        expect(screen.getByText('visit1.pdf')).toBeInTheDocument();
        expect(screen.getByText('lab2.pdf')).toBeInTheDocument();
      });

      // First, apply category filter (Lab test only)
      const categorySelect = screen.getByRole('combobox');
      await user.selectOptions(categorySelect, 'Lab test');

      await waitFor(() => {
        expect(screen.getByText('lab1.pdf')).toBeInTheDocument();
        expect(screen.queryByText('visit1.pdf')).not.toBeInTheDocument();
        expect(screen.getByText('lab2.pdf')).toBeInTheDocument();
      });

      // Then, apply date range filter (2024-02-01 to 2024-02-28)
      const dateFilterItems = document.querySelectorAll('.date-filter-item');
      let startDateInput: HTMLInputElement | null = null;
      let endDateInput: HTMLInputElement | null = null;
      
      dateFilterItems.forEach(item => {
        const label = item.querySelector('.date-filter-label');
        const input = item.querySelector('input[type="date"]') as HTMLInputElement;
        if (label?.textContent?.includes('מתאריך:')) {
          startDateInput = input;
        } else if (label?.textContent?.includes('עד תאריך:')) {
          endDateInput = input;
        }
      });

      if (startDateInput) {
        fireEvent.change(startDateInput, { target: { value: '2024-02-01' } });
      }
      if (endDateInput) {
        fireEvent.change(endDateInput, { target: { value: '2024-02-28' } });
      }

      // Only lab2 should be visible (Lab test category AND within date range)
      await waitFor(() => {
        expect(screen.queryByText('lab1.pdf')).not.toBeInTheDocument(); // Lab test but outside date range
        expect(screen.queryByText('visit1.pdf')).not.toBeInTheDocument(); // Wrong category
        expect(screen.getByText('lab2.pdf')).toBeInTheDocument(); // Lab test and within date range
      }, { timeout: 3000 });
    });

    it('should ensure only authorized documents are returned (filtered by user_id)', async () => {
      const user = userEvent.setup();

      // Documents from different users
      const documents = [
        {
          id: 1,
          user_id: mockUser.id, // Current user
          name: 'authorized-doc.pdf|2/authorized-doc.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          category: 'Lab test',
          summary: 'Authorized document',
        },
        {
          id: 2,
          user_id: 999, // Different user - should be filtered out
          name: 'unauthorized-doc.pdf|999/unauthorized-doc.pdf',
          'date-upload': '2024-01-15',
          type: 'application/pdf',
          category: 'Visit summary',
          summary: 'Unauthorized document',
        },
        {
          id: 3,
          user_id: mockUser.id, // Current user
          name: 'another-authorized.pdf|2/another-authorized.pdf',
          'date-upload': '2024-01-20',
          type: 'application/pdf',
          category: 'Prescription',
          summary: 'Another authorized document',
        },
      ];

      mockFrom.mockImplementation((table: string) => {
        if (table === 'user_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: documents, error: null }),
            }),
          } as any;
        }

        if (table === 'document_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        return {
          select: vi.fn().mockReturnValue({}),
        } as any;
      });

      render(<HomePage user={mockUser} />);

      // Open documents section
      const documentsHeader = screen.getByText('המסמכים שלי');
      await user.click(documentsHeader);

      // Only authorized documents (user_id matches) should be visible
      await waitFor(() => {
        expect(screen.getByText('authorized-doc.pdf')).toBeInTheDocument();
        expect(screen.queryByText('unauthorized-doc.pdf')).not.toBeInTheDocument();
        expect(screen.getByText('another-authorized.pdf')).toBeInTheDocument();
      });

      // Total documents should show only authorized count
      expect(screen.getByText('2')).toBeInTheDocument(); // Only 2 authorized documents
    });

    it('should sort documents by upload_date in descending order (newest first)', async () => {
      const user = userEvent.setup();

      // Documents with different upload dates - should be sorted by date-upload descending
      const documents = [
        {
          id: 1,
          user_id: mockUser.id,
          name: 'old-doc.pdf|2/old-doc.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          category: 'Lab test',
          summary: 'Old document',
        },
        {
          id: 2,
          user_id: mockUser.id,
          name: 'newest-doc.pdf|2/newest-doc.pdf',
          'date-upload': '2024-03-20',
          type: 'application/pdf',
          category: 'Visit summary',
          summary: 'Newest document',
        },
        {
          id: 3,
          user_id: mockUser.id,
          name: 'middle-doc.pdf|2/middle-doc.pdf',
          'date-upload': '2024-02-15',
          type: 'application/pdf',
          category: 'Prescription',
          summary: 'Middle document',
        },
      ];

      const orderMock = vi.fn().mockResolvedValue({ data: documents, error: null });
      const selectMock = vi.fn().mockReturnValue({ order: orderMock });

      mockFrom.mockImplementation((table: string) => {
        if (table === 'user_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: selectMock,
          } as any;
        }

        if (table === 'document_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        return {
          select: vi.fn().mockReturnValue({}),
        } as any;
      });

      render(<HomePage user={mockUser} />);

      // Open documents section
      const documentsHeader = screen.getByText('המסמכים שלי');
      await user.click(documentsHeader);

      // Verify that order was called with 'date-upload' and ascending: false
      await waitFor(() => {
        expect(selectMock).toHaveBeenCalled();
        expect(orderMock).toHaveBeenCalledWith('date-upload', { ascending: false });
      });

      // Verify all documents are displayed (they should be sorted by date)
      await waitFor(() => {
        expect(screen.getByText('old-doc.pdf')).toBeInTheDocument();
        expect(screen.getByText('newest-doc.pdf')).toBeInTheDocument();
        expect(screen.getByText('middle-doc.pdf')).toBeInTheDocument();
      });
    });

    it('should return correct fields (file_name, upload_date) for documents', async () => {
      const user = userEvent.setup();

      const documents = [
        {
          id: 1,
          user_id: mockUser.id,
          name: 'test-document.pdf|2/test-document.pdf',
          'date-upload': '2024-01-15',
          type: 'application/pdf',
          category: 'Lab test',
          summary: 'Test summary',
        },
      ];

      mockFrom.mockImplementation((table: string) => {
        if (table === 'user_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: documents, error: null }),
            }),
          } as any;
        }

        if (table === 'document_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        return {
          select: vi.fn().mockReturnValue({}),
        } as any;
      });

      render(<HomePage user={mockUser} />);

      // Open documents section
      const documentsHeader = screen.getByText('המסמכים שלי');
      await user.click(documentsHeader);

      // Verify file_name is displayed
      await waitFor(() => {
        expect(screen.getByText('test-document.pdf')).toBeInTheDocument();
      });

      // Verify upload_date is accessible and displayed
      // The date should be formatted and displayed in the UI (he-IL format: DD/MM/YYYY)
      const documentCard = screen.getByText('test-document.pdf').closest('.document-card');
      expect(documentCard).toBeInTheDocument();
      
      // Verify the date is actually rendered (formatted as DD.MM.YYYY in Hebrew locale)
      // The date '2024-01-15' should be displayed as '15.01.2024' in he-IL format
      const dateDisplay = documentCard?.querySelector('.document-date-display');
      expect(dateDisplay).toBeInTheDocument();
      // Check for the date format (with or without emoji prefix)
      expect(dateDisplay?.textContent).toMatch(/15\.01\.2024/);
    });

    it('should fail to access documents of another patient (unauthorized access attempt)', async () => {
      const user = userEvent.setup();

      // Create a different user attempting to access documents
      const otherUser: User = {
        id: 999,
        name: 'Other User',
        email: 'other@example.com',
        phon: '050-1111111',
      };

      // Documents that belong to mockUser (id: 2), not otherUser (id: 999)
      const documents = [
        {
          id: 1,
          user_id: mockUser.id, // Belongs to mockUser, not otherUser
          name: 'patient-doc.pdf|2/patient-doc.pdf',
          'date-upload': '2024-01-10',
          type: 'application/pdf',
          category: 'Lab test',
          summary: 'Patient document',
        },
        {
          id: 2,
          user_id: mockUser.id, // Belongs to mockUser, not otherUser
          name: 'another-patient-doc.pdf|2/another-patient-doc.pdf',
          'date-upload': '2024-01-15',
          type: 'application/pdf',
          category: 'Visit summary',
          summary: 'Another patient document',
        },
      ];

      mockFrom.mockImplementation((table: string) => {
        if (table === 'user_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        if (table === 'documents') {
          return {
            select: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: documents, error: null }),
            }),
          } as any;
        }

        if (table === 'document_clinics') {
          return {
            select: vi.fn().mockReturnValue({
              in: vi.fn().mockResolvedValue({ data: [], error: null }),
            }),
          } as any;
        }

        return {
          select: vi.fn().mockReturnValue({}),
        } as any;
      });

      // Render with otherUser (id: 999) attempting to access documents
      render(<HomePage user={otherUser} />);

      // Open documents section
      const documentsHeader = screen.getByText('המסמכים שלי');
      await user.click(documentsHeader);

      // Verify that documents belonging to another patient are NOT accessible
      await waitFor(() => {
        expect(screen.queryByText('patient-doc.pdf')).not.toBeInTheDocument();
        expect(screen.queryByText('another-patient-doc.pdf')).not.toBeInTheDocument();
      });

      // Verify total documents count is 0 for unauthorized user
      expect(screen.getByText('0')).toBeInTheDocument();
    });
  });
});


