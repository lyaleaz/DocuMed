export interface Document {
  id: number;
  user_id: number;
  clinic_id: number | null;
  file_name: string;
  file_path: string;
  file_size: number | null;
  file_type: string | null;
  uploaded_at: string;
  created_at: string;
}

export interface DocumentWithClinic extends Document {
  clinic_name?: string;
  clinic_address?: string | null;
  category?: string | null;
  summary?: string | null;
}
