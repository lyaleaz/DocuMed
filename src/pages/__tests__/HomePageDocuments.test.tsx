import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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
});


