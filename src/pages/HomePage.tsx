import { useState, useEffect, useRef } from 'react';
import './HomePage.css';
import logoImage from '../assets/logo.jpeg';
import type { User } from '../types/User';
import type { DocumentWithClinic } from '../types/Document';
import { supabase } from '../supabaseClient';
import { processDocument, type DocumentAnalysis } from '../services/documentAnalysis';

// Component for downloading documents with signed URLs
function DocumentDownloadButton({ filePath }: { filePath: string }) {
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const getDownloadUrl = async () => {
      try {
        // Try to get signed URL (for private buckets)
        const { data, error } = await supabase.storage
          .from('documents')
          .createSignedUrl(filePath, 3600); // 1 hour expiry

        if (error) {
          // Fallback to public URL if signed URL fails
          const { data: publicData } = supabase.storage
            .from('documents')
            .getPublicUrl(filePath);
          setDownloadUrl(publicData.publicUrl);
        } else {
          setDownloadUrl(data.signedUrl);
        }
      } catch (err) {
        console.error('Error getting download URL:', err);
        // Fallback to public URL
        const { data: publicData } = supabase.storage
          .from('documents')
          .getPublicUrl(filePath);
        setDownloadUrl(publicData.publicUrl);
      } finally {
        setLoading(false);
      }
    };

    getDownloadUrl();
  }, [filePath]);

  if (loading || !downloadUrl) {
    return (
      <button className="document-download-btn" disabled>
        ⏳
      </button>
    );
  }

  return (
    <a
      href={downloadUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="document-download-btn"
      title="הורדה"
    >
      ⬇️
    </a>
  );
}

interface HomePageProps {
  user: User;
  onLogout?: () => void;
  onNavigateToJoinClinic?: () => void;
}

export default function HomePage({ user, onLogout, onNavigateToJoinClinic }: HomePageProps) {
  const [showDocuments, setShowDocuments] = useState(false);
  const [showNotification, setShowNotification] = useState(true);
  const [documents, setDocuments] = useState<DocumentWithClinic[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [totalDocuments, setTotalDocuments] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [documentAnalysis, setDocumentAnalysis] = useState<DocumentAnalysis | null>(null);
  const [documentDate, setDocumentDate] = useState<string>('');
  const [documentCategory, setDocumentCategory] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [joinedClinics, setJoinedClinics] = useState<Array<{ id: number | string; name: string }>>([]);
  const [selectedClinicIds, setSelectedClinicIds] = useState<Set<number | string>>(new Set());
  const [documentClinicShares, setDocumentClinicShares] = useState<Map<number, Set<number | string>>>(new Map());
  const [documentClinicAccepted, setDocumentClinicAccepted] = useState<Map<number, Map<number | string, boolean>>>(new Map());
  const [savingShares, setSavingShares] = useState<Set<number>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Auto-hide notification after 5 seconds
    const timer = setTimeout(() => {
      setShowNotification(false);
    }, 5000);
    return () => clearTimeout(timer);
  }, []);

  // Fetch user's joined clinics
  useEffect(() => {
    const fetchJoinedClinics = async () => {
      try {
        // Fetch clinics the user has joined
        const { data: joinedData, error: joinedError } = await supabase
          .from('user_clinics')
          .select('clinic_id, clinic:clinic_id(id, "clinic-name")')
          .eq('user_id', user.id);

        if (joinedError) {
          console.error('Error fetching joined clinics:', joinedError);
          // If table doesn't exist, silently fail - user just won't see clinic options
          return;
        }

        if (joinedData) {
          // Map the data to get clinic info
          const clinics: Array<{ id: number | string; name: string }> = joinedData
            .map((row: any) => {
              const clinic = row.clinic;
              if (clinic) {
                return {
                  id: clinic.id,
                  name: clinic['clinic-name'] || 'Clinic',
                };
              }
              return null;
            })
            .filter((clinic): clinic is { id: number | string; name: string } => clinic !== null)
            .sort((a, b) => a.name.localeCompare(b.name)); // Sort alphabetically

          setJoinedClinics(clinics);
        }
      } catch (err) {
        console.error('Error fetching joined clinics:', err);
      }
    };

    fetchJoinedClinics();
  }, [user.id]);


  const fetchDocuments = async () => {
    try {
      setDocumentsLoading(true);
      // Fetch documents using the existing schema: id, name, date-upload, type
      const { data, error } = await supabase
        .from('documents')
        .select('*')
        .order('date-upload', { ascending: false });

      if (error) {
        console.error('Error fetching documents:', error);
        // Don't throw - set empty array instead to prevent crash
        setDocuments([]);
        setTotalDocuments(0);
        setDocumentsLoading(false);
        return;
      }

      if (data) {
        // Map to the expected format using existing columns
        // Parse name field: "filename|storage_path" or just "filename" for old records
        // Filter by user ID: check if storage path starts with user.id
        const mapped: DocumentWithClinic[] = data
          .map((doc: any) => {
            const nameParts = (doc.name || 'Unknown').split('|');
            const fileName = nameParts[0];
            const storagePath = nameParts[1] || null; // New format has path, old doesn't
            
            return {
              id: doc.id,
              user_id: doc.user_id || user.id, // Use user_id from database if available
              clinic_id: null, // No clinic_id column
              file_name: fileName,
              file_path: storagePath || `documents/${doc.id}`, // Use stored path or generate one
              file_size: null, // No file_size column
              file_type: doc.type || 'unknown',
              uploaded_at: doc['date-upload'] ? new Date(doc['date-upload']).toISOString() : new Date().toISOString(),
              created_at: doc['date-upload'] ? new Date(doc['date-upload']).toISOString() : new Date().toISOString(),
              clinic_name: undefined,
              clinic_address: undefined,
              category: doc.category || null, // Document category
              summary: doc.summary || null, // Document summary
            };
          })
          // Filter by user ID: use user_id column if available, otherwise check storage path
          .filter((doc) => {
            // First try to filter by user_id column if it exists and matches
            if (doc.user_id) {
              return String(doc.user_id) === String(user.id);
            }
            // Fallback: check if storage path starts with user.id
            if (!doc.file_path) return false;
            return doc.file_path.startsWith(`${user.id}/`) || doc.file_path.startsWith(`${user.id}_`);
          });
        
        setDocuments(mapped);
        
        // Count total documents for this user
        setTotalDocuments(mapped.length);

        // Fetch existing document-clinic shares with acceptance status
        if (mapped.length > 0) {
          const documentIds = mapped.map(doc => doc.id);
          try {
            // Try to fetch with accepted_at, but handle gracefully if column doesn't exist
            const { data: sharesData, error: sharesError } = await supabase
              .from('document_clinics')
              .select('document_id, clinic_id, accepted_at')
              .in('document_id', documentIds);

            if (sharesError) {
              // If error is about missing column, try without accepted_at
              const errorMsg = sharesError.message || sharesError.toString() || '';
              if (errorMsg.includes('accepted_at') || errorMsg.includes('column') || errorMsg.includes('does not exist')) {
                console.warn('accepted_at column not found, fetching without it:', errorMsg);
                try {
                  const { data: sharesDataFallback, error: sharesErrorFallback } = await supabase
                    .from('document_clinics')
                    .select('document_id, clinic_id')
                    .in('document_id', documentIds);
                  
                  if (!sharesErrorFallback && sharesDataFallback) {
                    const sharesMap = new Map<number, Set<number | string>>();
                    sharesDataFallback.forEach((share: any) => {
                      const docId = share.document_id;
                      const clinicId = share.clinic_id;
                      if (!sharesMap.has(docId)) {
                        sharesMap.set(docId, new Set());
                      }
                      sharesMap.get(docId)!.add(clinicId);
                    });
                    setDocumentClinicShares(sharesMap);
                    // Initialize empty accepted map
                    setDocumentClinicAccepted(new Map());
                  }
                } catch (fallbackErr) {
                  console.error('Error in fallback query:', fallbackErr);
                }
              } else {
                console.error('Error fetching document shares:', sharesError);
              }
            } else if (sharesData) {
              const sharesMap = new Map<number, Set<number | string>>();
              const acceptedMap = new Map<number, Map<number | string, boolean>>();
              sharesData.forEach((share: any) => {
                const docId = share.document_id;
                const clinicId = share.clinic_id;
                if (!sharesMap.has(docId)) {
                  sharesMap.set(docId, new Set());
                  acceptedMap.set(docId, new Map());
                }
                sharesMap.get(docId)!.add(clinicId);
                // Handle case where accepted_at might not exist in response
                acceptedMap.get(docId)!.set(clinicId, share.accepted_at !== null && share.accepted_at !== undefined);
              });
              setDocumentClinicShares(sharesMap);
              // Store acceptance status in a separate state
              setDocumentClinicAccepted(acceptedMap);
            }
          } catch (err) {
            console.error('Error processing document shares:', err);
            // Don't crash the component, just log the error
          }
        }
      }
    } catch (err: any) {
      console.error('Error fetching documents:', err);
    } finally {
      setDocumentsLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [user.id]);

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    }
  };

  const handleDocumentClinicShare = async (documentId: number, clinicId: number | string, shouldShare: boolean) => {
    try {
      if (shouldShare) {
        // Add share - insert into document_clinics table
        // First, fetch the document's category and summary from the documents table
        // First, fetch the document's category and summary from the documents table
        const { data: documentData, error: docError } = await supabase
          .from('documents')
          .select('category, summary')
          .eq('id', documentId)
          .single();

        if (docError) {
          console.error('Error fetching document data:', docError);
          // Continue anyway, just use null values
        }

        const documentCategory = documentData?.category || null;
        const documentSummary = documentData?.summary || null;

        console.log('Saving clinic selection to database:', { 
          documentId, 
          clinicId, 
          category: documentCategory,
          summary: documentSummary ? (documentSummary.substring(0, 50) + '...') : null
        });
        
        const { data, error } = await supabase
          .from('document_clinics')
          .insert({
            document_id: documentId,
            clinic_id: clinicId,
            user_id: user.id, // Track which user shared the document
            category: documentCategory, // Document category from documents table
            summary: documentSummary, // Summary from documents table
          })
          .select();

        if (error) {
          console.error('Error sharing document with clinic:', error);
          alert(`שגיאה בשמירת הבחירה: ${error.message || 'שגיאה לא ידועה'}`);
          // Revert local state on error
          const newSharesMap = new Map(documentClinicShares);
          const currentShares = newSharesMap.get(documentId) || new Set();
          const revertedShares = new Set(currentShares);
          revertedShares.delete(clinicId);
          newSharesMap.set(documentId, revertedShares);
          setDocumentClinicShares(newSharesMap);
        } else {
          console.log('Successfully saved clinic selection to database:', data);
        }
      } else {
        // Remove share - delete from document_clinics table
        console.log('Removing clinic selection from database:', { documentId, clinicId });
        const { error } = await supabase
          .from('document_clinics')
          .delete()
          .eq('document_id', documentId)
          .eq('clinic_id', clinicId);

        if (error) {
          console.error('Error removing document share:', error);
          alert(`שגיאה בהסרת הבחירה: ${error.message || 'שגיאה לא ידועה'}`);
          // Revert local state on error
          const newSharesMap = new Map(documentClinicShares);
          const currentShares = newSharesMap.get(documentId) || new Set();
          const revertedShares = new Set(currentShares);
          revertedShares.add(clinicId);
          newSharesMap.set(documentId, revertedShares);
          setDocumentClinicShares(newSharesMap);
        } else {
          console.log('Successfully removed clinic selection from database');
        }
      }
    } catch (err: any) {
      console.error('Error handling document clinic share:', err);
      alert(`שגיאה: ${err.message || 'שגיאה לא ידועה'}`);
    }
  };

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const maxSize = 100 * 1024 * 1024; // 100MB
      if (file.size > maxSize) {
        setUploadError('הקובץ גדול מדי. גודל מקסימלי: 100MB');
        return;
      }
      setSelectedFile(file);
      setUploadError(null);
      setUploadSuccess(false);
      setDocumentAnalysis(null);
      setDocumentDate('');
      setDocumentCategory('');
      setNotes('');
      setSelectedClinicIds(new Set()); // Reset clinic selection when new file is selected

      // Automatically analyze the document
      try {
        setAnalyzing(true);
        setUploadError(null); // Clear any previous errors
        console.log('Starting document analysis for:', file.name);
        const analysis = await processDocument(file);
        console.log('Document analysis completed:', analysis);
        setDocumentAnalysis(analysis);
        // Set date if found, otherwise leave empty for user to fill
        if (analysis.document_date && analysis.document_date !== 'Not found') {
          // Normalize detected date into strict YYYY-MM-DD format for the date input
          const rawDate = analysis.document_date.trim();
          let formattedDate = rawDate;

          // If input looks like DD/MM/YYYY or D/M/YYYY – convert explicitly
          const ddmmyyyyMatch = rawDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
          if (ddmmyyyyMatch) {
            const day = ddmmyyyyMatch[1].padStart(2, '0');
            const month = ddmmyyyyMatch[2].padStart(2, '0');
            const year = ddmmyyyyMatch[3];
            formattedDate = `${year}-${month}-${day}`; // YYYY-MM-DD
          } else if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
            // Already in YYYY-MM-DD – keep as is
            formattedDate = rawDate;
          } else {
            // Fallback: let JS Date try to parse and then normalize
            try {
              const dateObj = new Date(rawDate);
              if (!isNaN(dateObj.getTime())) {
                formattedDate = dateObj.toISOString().split('T')[0];
              }
            } catch (e) {
              console.warn('Could not parse date:', rawDate);
            }
          }

          setDocumentDate(formattedDate);
          console.log('Document date extracted:', formattedDate, '(raw:', rawDate, ')');
        } else {
          setDocumentDate(''); // Let user fill it manually
        }
        // Set category/type - show any detected category (including "Unidentified" for low confidence)
        if (analysis.document_type && 
            analysis.document_type.trim().length > 0) {
          setDocumentCategory(analysis.document_type);
          console.log('Document category extracted:', analysis.document_type);
        } else {
          setDocumentCategory(''); // Let user fill it manually
        }
      } catch (error: any) {
        console.error('Error analyzing document:', error);
        // Show error to user for debugging
        setUploadError(`שגיאה בניתוח המסמך: ${error?.message || 'שגיאה לא ידועה'}. אנא נסו שוב או מלאו את הפרטים ידנית.`);
        // Set empty values so user can fill manually
        setDocumentDate('');
        setDocumentCategory('');
        setDocumentAnalysis(null);
      } finally {
        setAnalyzing(false);
      }
    }
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    if (file) {
      const maxSize = 100 * 1024 * 1024;
      if (file.size > maxSize) {
        setUploadError('הקובץ גדול מדי. גודל מקסימלי: 100MB');
        return;
      }
      setSelectedFile(file);
      setUploadError(null);
      setUploadSuccess(false);
      setDocumentAnalysis(null);
      setDocumentDate('');
      setDocumentCategory('');
      setNotes('');
      setSelectedClinicIds(new Set()); // Reset clinic selection when new file is selected

      // Automatically analyze the document
      try {
        setAnalyzing(true);
        setUploadError(null); // Clear any previous errors
        console.log('Starting document analysis for:', file.name);
        const analysis = await processDocument(file);
        console.log('Document analysis completed:', analysis);
        setDocumentAnalysis(analysis);
        // Set date if found, otherwise leave empty for user to fill
        if (analysis.document_date && analysis.document_date !== 'Not found') {
          // Normalize detected date into strict YYYY-MM-DD format for the date input
          const rawDate = analysis.document_date.trim();
          let formattedDate = rawDate;

          // If input looks like DD/MM/YYYY or D/M/YYYY – convert explicitly
          const ddmmyyyyMatch = rawDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
          if (ddmmyyyyMatch) {
            const day = ddmmyyyyMatch[1].padStart(2, '0');
            const month = ddmmyyyyMatch[2].padStart(2, '0');
            const year = ddmmyyyyMatch[3];
            formattedDate = `${year}-${month}-${day}`; // YYYY-MM-DD
          } else if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
            // Already in YYYY-MM-DD – keep as is
            formattedDate = rawDate;
          } else {
            // Fallback: let JS Date try to parse and then normalize
            try {
              const dateObj = new Date(rawDate);
              if (!isNaN(dateObj.getTime())) {
                formattedDate = dateObj.toISOString().split('T')[0];
              }
            } catch (e) {
              console.warn('Could not parse date:', rawDate);
            }
          }

          setDocumentDate(formattedDate);
          console.log('Document date extracted:', formattedDate, '(raw:', rawDate, ')');
        } else {
          setDocumentDate(''); // Let user fill it manually
        }
        // Set category/type - show any detected category (including "Unidentified" for low confidence)
        if (analysis.document_type && 
            analysis.document_type.trim().length > 0) {
          setDocumentCategory(analysis.document_type);
          console.log('Document category extracted:', analysis.document_type);
        } else {
          setDocumentCategory(''); // Let user fill it manually
        }
      } catch (error: any) {
        console.error('Error analyzing document:', error);
        // Show error to user for debugging
        setUploadError(`שגיאה בניתוח המסמך: ${error?.message || 'שגיאה לא ידועה'}. אנא נסו שוב או מלאו את הפרטים ידנית.`);
        // Set empty values so user can fill manually
        setDocumentDate('');
        setDocumentCategory('');
        setDocumentAnalysis(null);
      } finally {
        setAnalyzing(false);
      }
    }
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setUploadError('אנא בחרו קובץ להעלאה');
      return;
    }

    // Check if user is authenticated
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !session) {
      setUploadError('אינכם מחוברים למערכת. אנא התחברו מחדש.');
      return;
    }

    console.log('User authenticated:', session.user.email);
    console.log('User ID from session:', session.user.id);

    setUploading(true);
    setUploadError(null);

    try {
      // Generate unique file path
      const fileExt = selectedFile.name.split('.').pop();
      const fileName = `${user.id}_${Date.now()}.${fileExt}`;
      const filePath = `${user.id}/${fileName}`;

      // Upload file to Supabase Storage
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('documents')
        .upload(filePath, selectedFile, {
          cacheControl: '3600',
          upsert: false
        });

      if (uploadError) {
        // Provide detailed error information
        console.error('Upload error details:', uploadError);
        console.error('Error message:', uploadError.message);
        console.error('Full error object:', JSON.stringify(uploadError, null, 2));
        
        // Check for specific error types
        const errorMsg = uploadError.message.toLowerCase();
        
        if (errorMsg.includes('not found') || 
            errorMsg.includes('bucket') || 
            errorMsg.includes('does not exist')) {
          // Try to list buckets to verify
          const { data: buckets, error: listError } = await supabase.storage.listBuckets();
          console.log('Available buckets:', buckets);
          
          if (listError) {
            console.error('Error listing buckets:', listError);
            throw new Error('שגיאה בגישה ל-Storage. אנא ודאו שהחיבור ל-Supabase תקין.');
          }
          
          const documentsBucket = buckets?.find(b => b.id === 'documents');
          if (!documentsBucket) {
            throw new Error('תיקיית המסמכים לא קיימת. אנא צרו את ה-bucket "documents" ב-Supabase Dashboard → Storage → New bucket');
          } else {
            throw new Error('תיקיית המסמכים קיימת אך אין הרשאות. אנא הרצו את setup_storage_policies.sql ב-SQL Editor');
          }
        } else if (errorMsg.includes('new row violates row-level security') ||
                   errorMsg.includes('permission denied') ||
                   errorMsg.includes('policy') ||
                   errorMsg.includes('forbidden') ||
                   errorMsg.includes('unauthorized')) {
          throw new Error('שגיאת הרשאות. אנא הרצו את setup_storage_policies.sql ב-SQL Editor כדי להוסיף מדיניות Storage.');
        } else if (errorMsg.includes('file size exceeds') || errorMsg.includes('too large')) {
          throw new Error('הקובץ גדול מדי. גודל מקסימלי: 100MB');
        } else {
          throw new Error(`שגיאה בהעלאת הקובץ: ${uploadError.message}`);
        }
      }
      
      console.log('File uploaded successfully:', uploadData);

      // Save document metadata to database
      // Using the existing table schema: id, name, date-upload, type, summary
      // Store the storage path in the name field: "original_filename|storage_path"
      const nameWithPath = `${selectedFile.name}|${filePath}`;
      
      // Use the date extracted from the document scan (OCR/NLP), not the upload date
      // This is the date that appears in the document content itself
      // If no date was found in the document, save as null (not today's date)
      const documentDateToSave = documentDate && documentDate.trim() !== '' 
        ? documentDate  // Date found in document content
        : null; // No date found in document - save as null instead of upload date
      
      // Prepare file type and document category
      // type = the file type (e.g., "pdf", "png", "application/pdf", "image/png")
      // category = the document category from analysis (e.g., "Lab test / Blood test", "Medical referral")
      const fileTypeToSave = selectedFile.type || selectedFile.name.split('.').pop() || 'unknown';
      const documentCategoryToSave = documentCategory || null;
      
      // Get the summary from analysis, combine with notes if provided
      const summaryText = documentAnalysis?.summary || '';
      const fullSummary = notes 
        ? `${summaryText}${summaryText ? '\n\n' : ''}הערות: ${notes}`
        : summaryText;
      
      // Prepare insert data using only columns that exist in the database
      // Schema: id, name, date-upload, type, user_id, category, summary
      const insertData: any = {
        user_id: user.id, // Link document to user
        name: nameWithPath, // Store filename and path: "original_filename|storage_path"
        type: fileTypeToSave, // File type (e.g., "pdf", "png", "application/pdf")
        'date-upload': documentDateToSave, // Date extracted from document content (not upload date)
        category: documentCategoryToSave, // Document category from analysis (e.g., "Lab test / Blood test")
        summary: fullSummary || null, // Summary from analysis, combined with notes if provided
      };

      const { data: documentData, error: dbError } = await supabase
        .from('documents')
        .insert(insertData)
        .select('id')
        .single();

      if (dbError) {
        console.error('Database error details:', dbError);
        console.error('Full error:', JSON.stringify(dbError, null, 2));
        
        // Check if it's a schema mismatch error
        if (dbError.message.includes('column') && dbError.message.includes('does not exist')) {
          throw new Error(`שגיאה במבנה הטבלה: ${dbError.message}. אנא ודאו שהטבלה מכילה את העמודות: name, type, date-upload`);
        } else if (dbError.message.includes('row-level security') || dbError.message.includes('policy')) {
          throw new Error('שגיאת הרשאות. אנא הרצו את fix_rls_simple.sql ב-SQL Editor כדי לתקן את מדיניות ה-RLS.');
        } else {
          throw new Error(`שגיאה בשמירת המסמך במסד הנתונים: ${dbError.message}`);
        }
      }

      // Share document with selected clinics - save to document_clinics table
      if (documentData && documentData.id && selectedClinicIds.size > 0) {
        console.log('Saving clinic selections to document_clinics table:', {
          documentId: documentData.id,
          clinicIds: Array.from(selectedClinicIds)
        });
        
        const shareRecords = Array.from(selectedClinicIds).map(clinicId => ({
          document_id: documentData.id,
          clinic_id: clinicId,
          user_id: user.id, // Track which user shared the document
          category: documentCategoryToSave, // Document category from analysis
          summary: fullSummary || null, // Summary from analysis, combined with notes if provided
        }));

        const { data: shareData, error: shareError } = await supabase
          .from('document_clinics')
          .insert(shareRecords)
          .select();

        if (shareError) {
          console.error('Error sharing document with clinics:', shareError);
          alert(`שגיאה בשמירת בחירת המרפאות: ${shareError.message || 'שגיאה לא ידועה'}`);
          // Don't throw - document is already saved, sharing is optional
          // Just log the error
        } else {
          console.log('Successfully saved clinic selections to document_clinics table:', shareData);
        }
      }

      setUploadSuccess(true);
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Refresh documents list to update counts
      await fetchDocuments();

      // Clear success message after 3 seconds
      setTimeout(() => {
        setUploadSuccess(false);
      }, 3000);
    } catch (err: any) {
      console.error('Upload error:', err);
      setUploadError(err.message || 'שגיאה בהעלאת הקובץ. אנא נסו שוב.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="homepage-container" dir="rtl">
      {/* Top Header */}
      <header className="homepage-header-nav">
        <div className="header-logo-section">
          <img src={logoImage} alt="DocuMed Logo" className="header-logo" />
          <div className="header-branding">
            <h1 className="header-title">DocuMed</h1>
            <p className="header-tagline">ניהול מסמכים רפואיים</p>
          </div>
        </div>
        <div className="header-user-section">
          <div className="user-profile">
            <span className="user-icon">👤</span>
            <div className="user-info">
              <div className="user-name">{user.name}</div>
              <div className="user-type">מטופל</div>
            </div>
          </div>
          {onLogout && (
            <button className="nav-arrow" onClick={handleLogout}>←</button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="homepage-main">
        {/* Welcome Section */}
        <div className="welcome-section">
          <h2 className="welcome-title">שלום, {user.name}</h2>
          <p className="welcome-subtitle">
            העלו מסמך רפואי באמצעות האזור למטה
          </p>
        </div>

        {/* Summary Cards */}
        <div className="summary-cards">
          <div className="summary-card">
            <div className="card-icon">📄</div>
            <div className="card-content">
              <div className="card-label">סה"כ מסמכים</div>
              <div className="card-value">{totalDocuments}</div>
            </div>
          </div>
          {onNavigateToJoinClinic && (
            <div className="summary-card join-clinic-card-button" onClick={onNavigateToJoinClinic}>
              <div className="card-icon">🏥</div>
              <div className="card-content">
                <div className="card-label">הצטרף למרפאה</div>
                <div className="card-value">Join</div>
              </div>
            </div>
          )}
        </div>

        {/* Content Grid */}
        <div className="content-grid">
          {/* Left Side - My Documents */}
          <div className="documents-section">
            <div 
              className="documents-header"
              onClick={() => setShowDocuments(!showDocuments)}
            >
              <span className="documents-icon">📁</span>
              <span className="documents-title">המסמכים שלי</span>
              <span className={`documents-chevron ${showDocuments ? 'open' : ''}`}>▼</span>
            </div>
            {showDocuments && (
              <div className="documents-list">
                {documentsLoading ? (
                  <p className="empty-state">טוען מסמכים...</p>
                ) : documents.length === 0 ? (
                  <p className="empty-state">אין מסמכים להצגה</p>
                ) : (
                  <div className="documents-table-container">
                    <table className="documents-table">
                      <thead>
                        <tr>
                          <th className="table-header-name">שם המסמך</th>
                          <th className="table-header-type">סוג</th>
                          <th className="table-header-date">תאריך</th>
                          <th className="table-header-category">קטגוריה</th>
                          <th className="table-header-summary">סיכום</th>
                          <th className="table-header-share">שתף עם מרפאות</th>
                          <th className="table-header-download">הורדה</th>
                        </tr>
                      </thead>
                      <tbody>
                        {documents.map((doc) => {
                          try {
                            // Extract file extension and format it
                            let fileExtension = 'FILE';
                            if (doc?.file_type && typeof doc.file_type === 'string') {
                              // Handle MIME types like "application/pdf" or "image/png"
                              if (doc.file_type.includes('/')) {
                                const mimePart = doc.file_type.split('/')[1];
                                if (mimePart) {
                                  // Handle cases like "vnd.openxmlformats-officedocument.wordprocessingml.document"
                                  if (mimePart.includes('.')) {
                                    fileExtension = mimePart.split('.')[0].toUpperCase();
                                  } else {
                                    fileExtension = mimePart.toUpperCase();
                                  }
                                }
                              } else {
                                // Already an extension like "pdf" or "png"
                                fileExtension = doc.file_type.toUpperCase();
                              }
                            } else if (doc?.file_name && typeof doc.file_name === 'string') {
                              // Fallback to filename extension
                              const ext = doc.file_name.split('.').pop();
                              fileExtension = ext ? ext.toUpperCase() : 'FILE';
                            }
                            
                            // Format date
                            let formattedDate = 'לא זמין';
                            try {
                              if (doc?.uploaded_at) {
                                const date = new Date(doc.uploaded_at);
                                if (!isNaN(date.getTime())) {
                                  formattedDate = date.toLocaleDateString('he-IL', {
                                    day: '2-digit',
                                    month: '2-digit',
                                    year: 'numeric'
                                  });
                                }
                              }
                            } catch (dateError) {
                              console.warn('Error formatting date:', dateError);
                            }
                            
                            // Check if file path is valid for download
                            const canDownload = doc?.file_path && typeof doc.file_path === 'string' &&
                              (doc.file_path.startsWith(`${user.id}/`) || doc.file_path.includes('/'));
                            
                            // Get clinics this document is shared with
                            const documentSharedClinics = documentClinicShares.get(doc.id) || new Set<number | string>();
                            const documentAcceptedStatus = documentClinicAccepted.get(doc.id) || new Map<number | string, boolean>();
                            const isSaving = savingShares.has(doc.id);
                          
                          return (
                            <tr key={doc.id} className="document-table-row">
                              <td className="table-cell-name">
                                <div className="document-name-cell">
                                  <span className="document-icon-small">📄</span>
                                  <span className="document-name-text">{doc.file_name}</span>
                                </div>
                              </td>
                              <td className="table-cell-type">
                                <span className="file-type-badge">{fileExtension}</span>
                              </td>
                              <td className="table-cell-date">{formattedDate}</td>
                              <td className="table-cell-category">
                                {doc.category ? (
                                  <span className="category-badge" title={doc.category}>
                                    {doc.category}
                                  </span>
                                ) : (
                                  <span className="category-empty">—</span>
                                )}
                              </td>
                              <td className="table-cell-summary">
                                {doc.summary ? (
                                  <span className="summary-text" title={doc.summary}>
                                    {doc.summary.length > 50 ? `${doc.summary.substring(0, 50)}...` : doc.summary}
                                  </span>
                                ) : (
                                  <span className="summary-empty">—</span>
                                )}
                              </td>
                              <td className="table-cell-share">
                                {joinedClinics.length > 0 ? (
                                  <div className="document-clinic-selection">
                                    {/* Selected Clinics List */}
                                    {documentSharedClinics.size > 0 && (
                                      <div className="document-clinic-selected-section">
                                        <div className="document-clinic-section-title">נבחרו ({documentSharedClinics.size})</div>
                                        <div className="document-clinic-checkboxes selected">
                                          {joinedClinics
                                            .filter(clinic => documentSharedClinics.has(clinic.id))
                                            .map((clinic) => {
                                              const isAccepted = documentAcceptedStatus.get(clinic.id) || false;
                                              return (
                                                <label 
                                                  key={clinic.id} 
                                                  className="document-clinic-checkbox-label checked"
                                                  title={isSaving ? 'שומר...' : isAccepted ? 'אושר על ידי המרפאה' : 'הסר שיתוף'}
                                                >
                                                  <input
                                                    type="checkbox"
                                                    checked={true}
                                                    disabled={isSaving}
                                                    onChange={async () => {
                                                      const shouldShare = false;
                                                      
                                                      // Update local state immediately
                                                      const newSharedClinics = new Set(documentSharedClinics);
                                                      newSharedClinics.delete(clinic.id);
                                                      
                                                      const newSharesMap = new Map(documentClinicShares);
                                                      newSharesMap.set(doc.id, newSharedClinics);
                                                      setDocumentClinicShares(newSharesMap);
                                                      
                                                      // Remove from accepted map
                                                      const newAcceptedMap = new Map(documentClinicAccepted);
                                                      const docAccepted = new Map(newAcceptedMap.get(doc.id) || new Map());
                                                      docAccepted.delete(clinic.id);
                                                      newAcceptedMap.set(doc.id, docAccepted);
                                                      setDocumentClinicAccepted(newAcceptedMap);
                                                      
                                                      // Save to database
                                                      setSavingShares(prev => new Set([...prev, doc.id]));
                                                      await handleDocumentClinicShare(doc.id, clinic.id, shouldShare);
                                                      setSavingShares(prev => {
                                                        const newSet = new Set(prev);
                                                        newSet.delete(doc.id);
                                                        return newSet;
                                                      });
                                                    }}
                                                    className="document-clinic-checkbox-input"
                                                  />
                                                  <span className="document-clinic-checkbox-text">
                                                    {clinic.name}
                                                    {isAccepted && (
                                                      <span className="accepted-indicator" title="אושר על ידי המרפאה">
                                                        ✓
                                                      </span>
                                                    )}
                                                  </span>
                                                </label>
                                              );
                                            })}
                                        </div>
                                      </div>
                                    )}
                                    
                                    {/* Available Clinics List */}
                                    {joinedClinics.filter(clinic => !documentSharedClinics.has(clinic.id)).length > 0 && (
                                      <div className="document-clinic-available-section">
                                        <div className="document-clinic-section-title">זמין</div>
                                        <div className="document-clinic-checkboxes available">
                                          {joinedClinics
                                            .filter(clinic => !documentSharedClinics.has(clinic.id))
                                            .map((clinic) => (
                                              <label 
                                                key={clinic.id} 
                                                className="document-clinic-checkbox-label"
                                                title={isSaving ? 'שומר...' : 'שתף עם מרפאה זו'}
                                              >
                                                <input
                                                  type="checkbox"
                                                  checked={false}
                                                  disabled={isSaving}
                                                  onChange={async () => {
                                                    const shouldShare = true;
                                                    
                                                    // Update local state immediately
                                                    const newSharedClinics = new Set(documentSharedClinics);
                                                    newSharedClinics.add(clinic.id);
                                                    
                                                    const newSharesMap = new Map(documentClinicShares);
                                                    newSharesMap.set(doc.id, newSharedClinics);
                                                    setDocumentClinicShares(newSharesMap);
                                                    
                                                    // Remove from accepted map
                                                    const newAcceptedMap = new Map(documentClinicAccepted);
                                                    const docAccepted = new Map(newAcceptedMap.get(doc.id) || new Map());
                                                    docAccepted.delete(clinic.id);
                                                    newAcceptedMap.set(doc.id, docAccepted);
                                                    setDocumentClinicAccepted(newAcceptedMap);
                                                    
                                                    // Save to database
                                                    setSavingShares(prev => new Set([...prev, doc.id]));
                                                    await handleDocumentClinicShare(doc.id, clinic.id, shouldShare);
                                                    setSavingShares(prev => {
                                                      const newSet = new Set(prev);
                                                      newSet.delete(doc.id);
                                                      return newSet;
                                                    });
                                                  }}
                                                  className="document-clinic-checkbox-input"
                                                />
                                                <span className="document-clinic-checkbox-text">
                                                  {clinic.name}
                                                </span>
                                              </label>
                                            ))}
                                        </div>
                                      </div>
                                    )}
                                    
                                    {isSaving && (
                                      <div className="document-clinic-saving">שומר...</div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="no-clinics-message">אין מרפאות</span>
                                )}
                              </td>
                              <td className="table-cell-download">
                                {canDownload ? (
                                  <DocumentDownloadButton filePath={doc.file_path} />
                                ) : (
                                  <span className="document-download-btn-disabled" title="קובץ ישן - אין קישור להורדה">
                                    ⬇️
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                          } catch (error) {
                            console.error('Error rendering document:', error, doc);
                            // Return a safe fallback row
                            return (
                              <tr key={doc?.id || 'error'} className="document-table-row">
                                <td colSpan={7} className="table-cell-name" style={{ color: '#ef4444', padding: '12px' }}>
                                  שגיאה בטעינת המסמך: {doc?.file_name || 'לא ידוע'}
                                </td>
                              </tr>
                            );
                          }
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Side - Upload Zone */}
          <div className="upload-section">
            <div className="upload-card">
              <h3 className="upload-title">
                <span className="upload-icon">📤</span>
                העלאת מסמך רפואי
              </h3>
              <div
                className="upload-zone"
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={handleFileSelect}
                  className="upload-input-hidden"
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.txt"
                  aria-label="גררו קובץ לכאן או לחצו לבחירה"
                />
                {selectedFile ? (
                  <div className="upload-file-info">
                    <span className="upload-file-icon">📄</span>
                    <div className="upload-file-details">
                      <div className="upload-file-name">{selectedFile.name}</div>
                      <div className="upload-file-size">
                        {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                      </div>
                    </div>
                    <button
                      className="upload-remove-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedFile(null);
                        if (fileInputRef.current) {
                          fileInputRef.current.value = '';
                        }
                      }}
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="upload-icon-large">📤</div>
                    <div className="upload-text">גררו קובץ לכאן או לחצו לבחירה</div>
                    <div className="upload-formats">PDF, DOC, DOCX, JPG, PNG, TXT</div>
                    <div className="upload-size">
                      <span className="upload-size-label">גודל קובץ מקסימלי</span>
                      <span className="upload-size-value">100MB</span>
                    </div>
                  </>
                )}
              </div>

              {/* Document Analysis Section */}
              {(analyzing || documentAnalysis) && (
                <div className="document-analysis-section">
                  <div className="analysis-header">
                    <span className="analysis-icon">✨</span>
                    <span className="analysis-title">
                      {analyzing ? 'זיהוי אוטומטי מנתח...' : 'זיהוי אוטומטי'}
                    </span>
                  </div>
                  
                  {analyzing && (
                    <div className="analysis-loading">
                      <div className="loading-spinner"></div>
                      <span>מנתח מסמך...</span>
                    </div>
                  )}

                  {documentAnalysis && !analyzing && (
                    <>
                      <div className="analysis-fields">
                        <div className="analysis-field">
                          <label className="analysis-label">
                            <span className="field-icon">📅</span>
                            תאריך המסמך
                          </label>
                          <input
                            type="date"
                            lang="en-GB"
                            className="analysis-input"
                            value={documentDate}
                            onChange={(e) => setDocumentDate(e.target.value)}
                            placeholder="תאריך המסמך"
                          />
                        </div>
                        <div className="analysis-field">
                          <label className="analysis-label">
                            <span className="field-icon">🏷️</span>
                            קטגוריה
                          </label>
                          <input
                            type="text"
                            className="analysis-input"
                            value={documentCategory}
                            onChange={(e) => setDocumentCategory(e.target.value)}
                            placeholder="קטגוריה"
                          />
                        </div>
                      </div>
                      
                      {documentAnalysis.summary && (
                        <div className="analysis-summary">
                          <p>{documentAnalysis.summary}</p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Notes Section */}
              {selectedFile && (
                <div className="notes-section">
                  <label className="notes-label">הערות (אופציונלי)</label>
                  <textarea
                    className="notes-input"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="הוסיפו הערות או תיאור..."
                    rows={3}
                  />
                </div>
              )}

              {/* Share with Clinics Section */}
              {selectedFile && joinedClinics.length > 0 && (
                <div className="share-clinics-section">
                  <label className="share-clinics-label">
                    <span className="field-icon">🏥</span>
                    שתף עם מרפאות (אופציונלי)
                  </label>
                  <div className="share-clinics-list">
                    {joinedClinics.map((clinic) => (
                      <label key={clinic.id} className="share-clinic-item">
                        <input
                          type="checkbox"
                          checked={selectedClinicIds.has(clinic.id)}
                          onChange={(e) => {
                            const newSet = new Set(selectedClinicIds);
                            if (e.target.checked) {
                              newSet.add(clinic.id);
                            } else {
                              newSet.delete(clinic.id);
                            }
                            setSelectedClinicIds(newSet);
                          }}
                          className="share-clinic-checkbox"
                        />
                        <span className="share-clinic-name">{clinic.name}</span>
                      </label>
                    ))}
                  </div>
                  {selectedClinicIds.size > 0 && (
                    <div className="share-clinics-selected">
                      נבחרו {selectedClinicIds.size} מרפאות
                    </div>
                  )}
                </div>
              )}

              {uploadError && (
                <div className="upload-error-message">
                  {uploadError}
                </div>
              )}
              {uploadSuccess && (
                <div className="upload-success-message">
                  הקובץ הועלה בהצלחה!
                </div>
              )}
              <button
                className="upload-submit-btn"
                onClick={handleUpload}
                // Allow clicking even when no file is selected so validation
                // messages are shown instead of silently disabling the action.
                disabled={uploading || uploadSuccess}
              >
                {uploading ? 'מעלה...' : uploadSuccess ? 'הועלה בהצלחה!' : 'העלאה'}
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Success Notification */}
      {showNotification && (
        <div className="success-notification">
          <div className="notification-content">
            <span className="notification-text">התחברת בהצלחה</span>
            <span className="notification-welcome">ברוך הבא!</span>
          </div>
          <button 
            className="notification-close"
            onClick={() => setShowNotification(false)}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

