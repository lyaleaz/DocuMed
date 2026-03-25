import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mockFrom = vi.fn();
const mockStorageFrom = vi.fn();
const mockProcessDocument = vi.fn();

vi.mock('../../supabaseClient', () => ({
  supabase: {
    from: (...args: any[]) => mockFrom(...args),
    storage: {
      from: (...args: any[]) => mockStorageFrom(...args),
      createBucket: vi.fn().mockResolvedValue({ error: null }),
    },
  },
}));

vi.mock('../../services/documentAnalysis', () => ({
  processDocument: (...args: any[]) => mockProcessDocument(...args),
}));

import UploadPage from '../UploadPage';
import type { User } from '../../types/User';

const mockUser: User = {
  id: 2,
  name: 'ישראל ישראלי',
  email: 'patient@example.com',
  phon: '050-9876543',
};

describe('UploadPage - Upload Medical Document', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockFrom.mockImplementation((table: string) => {
      if (table === 'clinic') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({
              data: [
                { id: 1, 'clinic-name': 'מרפאה א', address: 'תל אביב' },
              ],
              error: null,
            }),
          }),
        } as any;
      }

      if (table === 'documents') {
        return {
          insert: vi.fn().mockResolvedValue({ error: null }),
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
      getPublicUrl: vi.fn().mockReturnValue({
        data: { publicUrl: 'https://example.com/doc.pdf' },
      }),
    });

    mockProcessDocument.mockResolvedValue({
      document_date: '2024-01-10',
      document_type: 'Visit summary',
      summary: 'Short summary',
    });
  });

  it('shows validation error when trying to upload without selecting a file', async () => {
    const mockOnBack = vi.fn();

    render(<UploadPage user={mockUser} onBack={mockOnBack} />);
    const user = userEvent.setup();

    // Wait for clinics to load
    await waitFor(() => {
      const clinicSelect = screen.getByRole('combobox') as HTMLSelectElement;
      const options = Array.from(clinicSelect.options);
      const clinicOption = options.find(opt => opt.textContent?.includes('מרפאה א'));
      expect(clinicOption).toBeTruthy();
    });

    // Select a clinic
    const clinicSelect = screen.getByRole('combobox');
    await user.selectOptions(clinicSelect, '1');

    // Try to upload without selecting a file
    const uploadButton = screen.getByRole('button', { name: 'העלה מסמך' });
    await user.click(uploadButton);

    await waitFor(() => {
      expect(
        screen.getByText('אנא בחרו קובץ להעלאה'),
      ).toBeInTheDocument();
    });
  });

  it('shows validation error when trying to upload without selecting a clinic', async () => {
    const mockOnBack = vi.fn();

    const mockFile = new File(['dummy-content'], 'report.pdf', {
      type: 'application/pdf',
    });

    render(<UploadPage user={mockUser} onBack={mockOnBack} />);
    const user = userEvent.setup();

    // Wait for clinics to load
    await waitFor(() => {
      const clinicSelect = screen.getByRole('combobox') as HTMLSelectElement;
      const options = Array.from(clinicSelect.options);
      const clinicOption = options.find(opt => opt.textContent?.includes('מרפאה א'));
      expect(clinicOption).toBeTruthy();
    });

    // Select a file
    const fileInput = screen.getByLabelText(/גררו קובץ לכאן או לחצו לבחירה/i)
      .closest('div')!
      .querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, mockFile);

    // Try to upload without selecting a clinic
    const uploadButton = screen.getByRole('button', { name: 'העלה מסמך' });
    await user.click(uploadButton);

    await waitFor(() => {
      expect(
        screen.getByText('אנא בחרו מרפאה'),
      ).toBeInTheDocument();
    });
  });

  it('uploads a document successfully and saves metadata (happy path)', async () => {
    const mockOnBack = vi.fn();

    const mockFile = new File(['dummy-content'], 'report.pdf', {
      type: 'application/pdf',
    });

    const insertMock = vi.fn().mockResolvedValue({
      error: null,
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'clinic') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({
              data: [
                { id: 1, 'clinic-name': 'מרפאה א', address: 'תל אביב' },
              ],
              error: null,
            }),
          }),
        } as any;
      }

      if (table === 'documents') {
        return {
          insert: insertMock,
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
      getPublicUrl: vi.fn().mockReturnValue({
        data: { publicUrl: 'https://example.com/doc.pdf' },
      }),
    });

    render(<UploadPage user={mockUser} onBack={mockOnBack} />);
    const user = userEvent.setup();

    // Wait for clinics to load
    await waitFor(() => {
      const clinicSelect = screen.getByRole('combobox') as HTMLSelectElement;
      const options = Array.from(clinicSelect.options);
      const clinicOption = options.find(opt => opt.textContent?.includes('מרפאה א'));
      expect(clinicOption).toBeTruthy();
    });

    // Select a clinic
    const clinicSelect = screen.getByRole('combobox');
    await user.selectOptions(clinicSelect, '1');

    // Select a file
    const fileInput = screen.getByLabelText(/גררו קובץ לכאן או לחצו לבחירה/i)
      .closest('div')!
      .querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, mockFile);

    // Click upload button
    const uploadButton = screen.getByRole('button', { name: 'העלה מסמך' });
    await user.click(uploadButton);

    // Wait for upload to complete
    await waitFor(() => {
      expect(insertMock).toHaveBeenCalled();
    }, { timeout: 5000 });
  });
});


