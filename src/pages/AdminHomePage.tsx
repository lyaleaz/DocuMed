import { useState, useEffect, useRef } from 'react';
import './AdminHomePage.css';
import logoImage from '../assets/logo.jpeg';
import { supabase } from '../supabaseClient';
import type { User } from '../types/User';
import { processDocument } from '../services/documentAnalysis';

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

    if (filePath) {
      getDownloadUrl();
    }
  }, [filePath]);

  if (loading || !downloadUrl) {
    return (
      <button className="shared-document-download" disabled>
        ⏳
      </button>
    );
  }

  return (
    <a
      href={downloadUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="shared-document-download"
      title="הורדה"
    >
      ⬇️
    </a>
  );
}

interface AdminHomePageProps {
  user: User;
  onLogout?: () => void;
}

interface Patient {
  id: string;
  name: string;
  phone: string;
  email: string;
}

interface SharedDocument {
  id: number;
  document_id: number;
  file_name: string;
  file_path: string;
  file_type: string;
  uploaded_at: string | Date | number; // Can be string (ISO), Date object, or timestamp
  user_id: string | null; // UUID from document_clinics.user_id
  user_name: string;
  user_email: string;
  accepted_at: string | null;
  category: string | null;
  summary: string | null;
}

export default function AdminHomePage({ user, onLogout }: AdminHomePageProps) {
  const [selectedPatient, setSelectedPatient] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [documentSearchQuery, setDocumentSearchQuery] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sharedDocuments, setSharedDocuments] = useState<SharedDocument[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [acceptingDocuments, setAcceptingDocuments] = useState<Set<number>>(new Set());
  const [dateFilterStart, setDateFilterStart] = useState<string>('');
  const [dateFilterEnd, setDateFilterEnd] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [showTypeFilter, setShowTypeFilter] = useState(false);
  const [showCategoryFilter, setShowCategoryFilter] = useState(false);
  const dateFilterRef = useRef<HTMLDivElement>(null);
  const typeFilterRef = useRef<HTMLDivElement>(null);
  const categoryFilterRef = useRef<HTMLDivElement>(null);
  
  // Upload state
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedPatientForUpload, setSelectedPatientForUpload] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    if (onLogout) {
      onLogout();
    }
  };

  // Fetch shared documents for this clinic
  const fetchSharedDocuments = async () => {
    try {
      setDocumentsLoading(true);

      // Step 1: Find clinic ID by matching clinic user's email with clinic.email
      let clinicId: number | null = null;
      try {
        console.log('🔍 Looking up clinic for email:', user.email);
          const { data: clinicData, error: clinicError } = await supabase
            .from('clinic')
            .select('id')
            .eq('email', user.email)
            .maybeSingle();

          if (clinicError) {
            console.error('❌ Error fetching clinic for shared documents:', clinicError);
        console.error('Error details:', {
          message: clinicError?.message,
          code: clinicError?.code,
          details: clinicError?.details,
          hint: clinicError?.hint
        });
        setSharedDocuments([]);
        setDocumentsLoading(false);
        return;
      }

      if (!clinicData || !clinicData.id) {
        console.error('❌ No clinic found for email when fetching documents:', user.email);
        setSharedDocuments([]);
        setDocumentsLoading(false);
        return;
      }

      clinicId = clinicData.id;
      console.log('✅ Found clinic ID:', clinicId, 'for email:', user.email);
    } catch (clinicErr: any) {
      console.error('❌ Unexpected error while resolving clinic ID:', clinicErr);
      console.error('Error details:', {
        message: clinicErr?.message,
        code: clinicErr?.code,
        details: clinicErr?.details
      });
      setSharedDocuments([]);
      setDocumentsLoading(false);
      return;
    }

    // Step 2: Fetch documents shared with this clinic from document_clinics
    console.log('🔍 Querying document_clinics for clinic_id:', clinicId);
    const { data: sharesData, error: sharesError } = await supabase
      .from('document_clinics')
      .select(`
        id,
        document_id,
        user_id,
        accepted_at,
        category,
        summary
      `)
      .eq('clinic_id', clinicId);

    if (sharesError) {
      console.error('❌ Error fetching shared documents from document_clinics:', sharesError);
      console.error('Error details:', {
        message: sharesError?.message,
        code: sharesError?.code,
        details: sharesError?.details,
        hint: sharesError?.hint
      });
      setSharedDocuments([]);
      setDocumentsLoading(false);
      return;
    }

    console.log('✅ Raw shares data from document_clinics:', sharesData);
    console.log('📊 Number of shares found:', sharesData?.length || 0);

    if (sharesData && sharesData.length > 0) {
      // Get document IDs from shares and validate them
      const rawDocumentIds = sharesData.map((share: any) => share.document_id);
      console.log('📄 Raw document IDs from shares:', rawDocumentIds);
      console.log('📄 Document ID types:', rawDocumentIds.map(id => typeof id));
      
      // Filter and validate document IDs: ensure they are numbers, not null/undefined/NaN
      const documentIds = rawDocumentIds
        .filter((id: any) => id != null && id !== '' && !isNaN(Number(id)))
        .map((id: any) => Number(id))
        .filter((id: number) => id > 0); // Ensure positive integers
      
      console.log('📄 Validated document IDs to fetch:', documentIds);
      console.log('📄 Document IDs count:', documentIds.length);
      
      // Early return if no valid document IDs
      if (documentIds.length === 0) {
        console.warn('⚠️ No valid document IDs found after validation');
        setSharedDocuments([]);
        setDocumentsLoading(false);
        return;
      }

      // Step 3: Fetch document details for all shared document IDs
      // Use the actual column names from the documents table schema
      // Schema: id, name, date-upload, type, user_id, summary, category
      const selectColumns = 'id, name, "date-upload", type, user_id';
      console.log('🔍 Fetching documents with query:');
      console.log('  Table: documents');
      console.log('  Select:', selectColumns);
      console.log('  Filter: .in("id",', documentIds, ')');
      
      const { data: documentsData, error: documentsError } = await supabase
        .from('documents')
        .select(selectColumns)
        .in('id', documentIds);

      if (documentsError) {
        console.error('❌ Error fetching documents:', documentsError);
        console.error('Error details:', {
          message: documentsError?.message,
          code: documentsError?.code,
          details: documentsError?.details,
          hint: documentsError?.hint
        });
        setSharedDocuments([]);
        setDocumentsLoading(false);
        return;
      }

      console.log('✅ Documents fetched:', documentsData?.length || 0, documentsData);

      // Create a map of document_id -> document
      const documentsMap = new Map();
      if (documentsData) {
        documentsData.forEach((doc: any) => {
          documentsMap.set(doc.id, doc);
        });
      }

      // Step 4: Fetch user (patient) information from document_clinics.user_id
      // document_clinics.user_id is UUID, and users.id is UUID
      // Collect all unique user_ids from document_clinics (not from documents)
      const userIds = [...new Set(sharesData
        .map((share: any) => share.user_id)
        .filter((uid: any) => uid != null && uid !== '') // Filter out null/empty
      )];
      console.log('🔍 User IDs to fetch from document_clinics (UUIDs):', userIds);
      console.log('📊 Number of unique user IDs:', userIds.length);

      let usersMap = new Map<string, any>();
      if (userIds.length > 0) {
        const { data: usersData, error: usersError } = await supabase
          .from('users')
          .select('id, name, email')
          .in('id', userIds);

        if (usersError) {
          console.error('❌ Error fetching users:', usersError);
          console.error('Error details:', {
            message: usersError?.message,
            code: usersError?.code,
            details: usersError?.details
          });
        } else if (usersData) {
          // Map users by UUID (users.id is UUID)
          usersData.forEach((u: any) => {
            const uid = u.id; // This is a UUID from users table
            // Map by UUID (as string for consistent lookup)
            const uidString = String(uid);
            usersMap.set(uidString, u);
            // Also map by the UUID object itself if it's stored differently
            if (uid) {
              usersMap.set(uid, u);
            }
          });
          console.log('✅ Users map created with', usersData.length, 'users');
          console.log('📋 Available user IDs in map:', Array.from(usersMap.keys()));
          if (usersData.length > 0) {
            console.log('📋 Sample user:', { id: usersData[0].id, name: usersData[0].name });
          }
        }
      } else {
        console.warn('⚠️ No user IDs found in document_clinics shares');
      }

      const mappedDocuments: SharedDocument[] = sharesData
        .map((share: any) => {
          const doc = documentsMap.get(share.document_id);
          if (!doc) {
            console.warn('Document not found for share:', share);
            return null;
          }

          // Parse the name field which contains "filename|storage_path" format
          // Example: "Image20260111150332.jpg|b1dc7f09-e8d5-468b-af05-f8f30c0639fd"
          const nameParts = (doc.name || 'Unknown').split('|');
          const fileName = nameParts[0] || 'Unknown';
          const filePath = nameParts[1] || `documents/${doc.id}`; // Fallback path if not in name

          // Get date from date-upload column
          let dateValue = doc['date-upload'];
          if (dateValue) {
            // Convert date to ISO string format
            if (typeof dateValue === 'string' && !dateValue.includes('T')) {
              // If it's just a date string (YYYY-MM-DD), convert to ISO
              dateValue = dateValue + 'T00:00:00Z';
            } else if (dateValue instanceof Date) {
              dateValue = dateValue.toISOString();
            }
          }
          const uploadDate = dateValue || new Date().toISOString();

          // Get file type from type column
          const fileType = doc.type || 'unknown';

          // Get user info from document_clinics.user_id (UUID)
          // document_clinics.user_id represents the selected patient when clinic uploads
          // This is the correct source of truth for which patient the document belongs to
          const userId = share.user_id; // This is UUID from document_clinics table
          console.log('🔍 Looking up user for document:', {
            documentId: doc.id,
            shareId: share.id,
            userId: userId,
            userIdType: typeof userId
          });
          
          // Try to get user info - userId is UUID (could be string or UUID object)
          let userInfo: any = null;
          if (userId) {
            // Try as string first (most common)
            userInfo = usersMap.get(String(userId));
            // If not found, try the UUID directly
            if (!userInfo) {
              userInfo = usersMap.get(userId);
            }
          }
          
          // Log if user not found for debugging
          if (!userInfo || Object.keys(userInfo).length === 0) {
            console.warn('⚠️ User not found for user_id:', userId, 'Document ID:', doc.id, 'Share ID:', share.id);
            console.warn('Available user IDs in map:', Array.from(usersMap.keys()).slice(0, 10));
          } else {
            console.log('✅ Found user:', userInfo.name, 'for document:', doc.id);
          }
          
          // Use found user info or fallback to empty object
          const finalUserInfo = userInfo || {};

          return {
            id: share.id,
            document_id: doc.id,
            file_name: fileName,
            file_path: filePath,
            file_type: fileType,
            uploaded_at: uploadDate,
            user_id: userId || null,
            user_name: finalUserInfo.name || 'ללא שם',
            user_email: finalUserInfo.email || 'ללא אימייל',
            accepted_at: share.accepted_at || null,
            category: share.category || null,
            summary: share.summary || null,
          };
        })
        .filter((doc: SharedDocument | null) => doc !== null) as SharedDocument[];

      console.log('✅ Mapped documents:', mappedDocuments);
      console.log('📊 Final count of mapped documents:', mappedDocuments.length);
      
      // Sort by uploaded_at date (newest first), handling null values
      const sortedDocuments = mappedDocuments.sort((a, b) => {
        const dateA = a.uploaded_at ? new Date(a.uploaded_at).getTime() : 0;
        const dateB = b.uploaded_at ? new Date(b.uploaded_at).getTime() : 0;
        return dateB - dateA; // Descending order (newest first)
      });
      
      setSharedDocuments(sortedDocuments);
    } else {
      console.log('⚠️ No shared documents found in document_clinics for clinic_id:', clinicId);
      setSharedDocuments([]);
    }
  } catch (err: any) {
    console.error('❌ Error fetching shared documents:', err);
    console.error('Error details:', {
      message: err?.message,
      code: err?.code,
      details: err?.details,
      hint: err?.hint
    });
    setSharedDocuments([]);
  } finally {
    setDocumentsLoading(false);
  }
  };

  useEffect(() => {
    fetchSharedDocuments();
  }, [user.id, user.email]);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        setLoading(true);
        setError(null);
        
        // Step 1: Get clinic ID by matching the clinic user's email with clinic.email
        let clinicId: number | null = null;
        try {
          const { data: clinicData, error: clinicError } = await supabase
            .from('clinic')
            .select('id')
            .eq('email', user.email)
            .single();

          if (clinicError) {
            console.error('❌ [DEBUG] Error fetching clinic:', clinicError);
            setError('שגיאה במציאת המרפאה. אנא ודאו שאתם מחוברים כמרפאה.');
            setLoading(false);
            return;
          }

          if (clinicData) {
            clinicId = clinicData.id;
            console.log('✅ [DEBUG] Found clinic ID:', clinicId, 'for email:', user.email);
          } else {
            console.error('❌ [DEBUG] No clinic found for email:', user.email);
            setError('לא נמצאה מרפאה עבור המשתמש הנוכחי.');
            setLoading(false);
            return;
          }
        } catch (err: any) {
          console.error('❌ [DEBUG] Error in clinic lookup:', err);
          setError('שגיאה במציאת המרפאה.');
          setLoading(false);
          return;
        }

        if (!clinicId) {
          setError('לא נמצאה מרפאה עבור המשתמש הנוכחי.');
          setLoading(false);
          return;
        }

        // Step 2: Try RPC function first (handles UUID/INTEGER mismatch server-side)
        let usersData: any[] | null = null;
        
        try {
          const { data: rpcData, error: rpcError } = await supabase
            .rpc('get_clinic_patients', { clinic_id_param: clinicId });
          
          console.log('🔍 [DEBUG] RPC function result:', { 
            data: rpcData, 
            error: rpcError,
            count: rpcData?.length || 0,
            clinicId: clinicId
          });
          
          if (rpcError) {
            // Check if it's a "function does not exist" error (more specific check)
            const errorMsg = rpcError.message.toLowerCase();
            const isFunctionNotFound = 
              errorMsg.includes('function') && errorMsg.includes('does not exist') ||
              errorMsg.includes('function') && errorMsg.includes('not found') ||
              rpcError.code === '42883' ||
              rpcError.code === 'P0001';
            
            if (isFunctionNotFound) {
              console.error('❌ [DEBUG] RPC function not found:', rpcError);
              setError('הפונקציה get_clinic_patients לא זמינה. אנא הרצו את CREATE_GET_CLINIC_PATIENTS_FUNCTION.sql ב-SQL Editor של Supabase.');
              setPatients([]);
              setLoading(false);
              return;
            } else {
              // Other errors (permissions, etc.) - function exists but has issues
              console.error('❌ [DEBUG] RPC function error (function exists but error occurred):', rpcError);
              setError(`שגיאה בקריאה לפונקציה: ${rpcError.message}. אנא בדקו את הרשאות הפונקציה.`);
              setPatients([]);
              setLoading(false);
              return;
            }
          } else {
            // Function exists and was called successfully (even if no data)
            usersData = Array.isArray(rpcData) ? rpcData : [];
            console.log('✅ [DEBUG] RPC function succeeded, found', usersData.length, 'patients');
          }
        } catch (rpcErr: any) {
          // Catch any unexpected exceptions
          console.error('❌ [DEBUG] RPC function exception:', rpcErr);
          const errorMsg = rpcErr?.message?.toLowerCase() || '';
          
          // Check if it's a function not found exception
          if (errorMsg.includes('function') && (errorMsg.includes('does not exist') || errorMsg.includes('not found'))) {
            setError('הפונקציה get_clinic_patients לא זמינה. אנא הרצו את CREATE_GET_CLINIC_PATIENTS_FUNCTION.sql ב-SQL Editor של Supabase.');
          } else {
            setError(`שגיאה בלתי צפויה: ${rpcErr?.message || 'Unknown error'}`);
          }
          setPatients([]);
          setLoading(false);
          return;
        }

        // If we got here, usersData should be set (even if empty array)
        if (usersData === null) {
          usersData = [];
        }

        // Map and set patients
        if (usersData && usersData.length > 0) {
          const mappedPatients: Patient[] = usersData.map((user: any) => ({
            id: user.id.toString(),
            name: user.name || 'ללא שם',
            phone: user.phon || 'ללא טלפון',
            email: user.email || 'ללא אימייל'
          }));
          console.log('✅ [DEBUG] Final mapped patients:', mappedPatients.length);
          setPatients(mappedPatients);
        } else {
          console.log('⚠️ [DEBUG] No users data found');
          setPatients([]);
        }
      } catch (err: any) {
        console.error('❌ [DEBUG] Error fetching users:', err);
        setError(err.message || 'שגיאה בטעינת המשתמשים');
      } finally {
        setLoading(false);
      }
    };

    fetchUsers();
  }, [user.id, user.email]);

  // Close filter panels when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dateFilterRef.current && !dateFilterRef.current.contains(event.target as Node)) {
        // Check if click is not on the date header
        const target = event.target as HTMLElement;
        if (!target.closest('.filterable-header')) {
          setShowDateFilter(false);
        }
      }
      if (typeFilterRef.current && !typeFilterRef.current.contains(event.target as Node)) {
        // Check if click is not on the type header
        const target = event.target as HTMLElement;
        if (!target.closest('.filterable-header')) {
          setShowTypeFilter(false);
        }
      }
      if (categoryFilterRef.current && !categoryFilterRef.current.contains(event.target as Node)) {
        // Check if click is not on the category header
        const target = event.target as HTMLElement;
        if (!target.closest('.filterable-header')) {
          setShowCategoryFilter(false);
        }
      }
    };

    if (showDateFilter || showTypeFilter || showCategoryFilter) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [showDateFilter, showTypeFilter, showCategoryFilter]);

  const filteredPatients = patients.filter(patient => 
    patient.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    patient.phone.includes(searchQuery) ||
    patient.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Documents for the selected patient (shared with this clinic)
  const selectedPatientDocuments = selectedPatient
    ? sharedDocuments.filter(doc => doc.user_id && String(doc.user_id) === selectedPatient)
    : [];

  // Get unique document types for filter dropdown
  const uniqueTypes = Array.from(new Set(
    sharedDocuments
      .map(doc => {
        if (!doc.file_type) return null;
        // Normalize type: remove "application/" or "image/" prefix
        return doc.file_type.replace(/^(application|image)\//, '').toUpperCase();
      })
      .filter((type): type is string => type !== null)
  )).sort();

  // Get unique document categories for filter dropdown
  const uniqueCategories = Array.from(new Set(
    sharedDocuments
      .map(doc => doc.category)
      .filter((category): category is string => category !== null && category.trim() !== '')
  )).sort();

  // Filter documents by category, date search, date range, and type
  const filteredDocuments = sharedDocuments.filter(doc => {
    // Apply date range filter
    if (dateFilterStart || dateFilterEnd) {
      if (!doc.uploaded_at) {
        return false; // Exclude documents without date if date filter is active
      }
      
      // Convert document date to Date object - handles string (ISO), timestamp, or Date
      // uploaded_at is stored as ISO string from the database mapping
      let docDate: Date;
      if (doc.uploaded_at instanceof Date) {
        docDate = doc.uploaded_at;
      } else if (typeof doc.uploaded_at === 'string') {
        docDate = new Date(doc.uploaded_at);
      } else if (typeof doc.uploaded_at === 'number') {
        docDate = new Date(doc.uploaded_at);
      } else {
        return false; // Invalid date type
      }
      
      // Validate the date conversion
      if (isNaN(docDate.getTime())) {
        return false; // Invalid date
      }
      
      if (dateFilterStart) {
        // Normalize startDate to 00:00:00.000 (start of day)
        const startDate = new Date(dateFilterStart);
        startDate.setHours(0, 0, 0, 0);
        // Inclusive comparison: doc date must be >= start date
        const isAfterOrEqualStart = docDate.getTime() >= startDate.getTime();
        if (!isAfterOrEqualStart) {
          return false;
        }
      }
      
      if (dateFilterEnd) {
        // Normalize endDate to 23:59:59.999 (end of day)
        const endDate = new Date(dateFilterEnd);
        endDate.setHours(23, 59, 59, 999);
        // Inclusive comparison: doc date must be <= end date
        const isBeforeOrEqualEnd = docDate.getTime() <= endDate.getTime();
        if (!isBeforeOrEqualEnd) {
          return false;
        }
      }
    }
    
    // Apply type filter
    if (typeFilter) {
      const docType = doc.file_type
        ? doc.file_type.replace(/^(application|image)\//, '').toUpperCase()
        : '';
      if (docType !== typeFilter) {
        return false;
      }
    }
    
    // Apply category filter
    if (categoryFilter) {
      if (!doc.category || doc.category !== categoryFilter) {
        return false;
      }
    }
    
    // Apply text search filter (category or date search)
    if (!documentSearchQuery.trim()) {
      return true; // Show all if search is empty
    }

    const searchQuery = documentSearchQuery.trim();
    const searchLower = searchQuery.toLowerCase();
    
    // Search by category
    if (doc.category && doc.category.toLowerCase().includes(searchLower)) {
      return true;
    }
    
    // Search by date - try multiple formats
    try {
      if (!doc.uploaded_at) {
        return false;
      }
      
      const dateObj = new Date(doc.uploaded_at);
      if (isNaN(dateObj.getTime())) {
        return false; // Invalid date
      }
      
      const year = dateObj.getFullYear().toString();
      const month = (dateObj.getMonth() + 1).toString().padStart(2, '0');
      const day = dateObj.getDate().toString().padStart(2, '0');
      const monthNoZero = (dateObj.getMonth() + 1).toString();
      const dayNoZero = dateObj.getDate().toString();
      
      // Get the formatted date as displayed in the table
      const formattedDate = new Date(doc.uploaded_at).toLocaleDateString('he-IL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
      
      // Normalize search query - replace common separators
      const normalizedSearch = searchQuery.replace(/[-\s]/g, '/');
      
      // Create all possible date format strings
      const dateFormats = [
        formattedDate, // As displayed in table (e.g., "13/01/2024")
        `${day}/${month}/${year}`, // DD/MM/YYYY
        `${day}-${month}-${year}`, // DD-MM-YYYY
        `${year}-${month}-${day}`, // YYYY-MM-DD
        `${year}/${month}/${day}`, // YYYY/MM/DD
        `${dayNoZero}/${monthNoZero}/${year}`, // D/M/YYYY
        `${dayNoZero}-${monthNoZero}-${year}`, // D-M-YYYY
        year, // Just year
        month, // Just month (with zero)
        monthNoZero, // Just month (without zero)
        day, // Just day (with zero)
        dayNoZero, // Just day (without zero)
        `${day}/${month}`, // DD/MM
        `${dayNoZero}/${monthNoZero}`, // D/M
        `${month}/${year}`, // MM/YYYY
        `${monthNoZero}/${year}`, // M/YYYY
      ];
      
      // Check if search query matches any date format (try both original and normalized)
      for (const dateFormat of dateFormats) {
        // Direct match
        if (dateFormat.includes(searchQuery)) {
          return true;
        }
        // Normalized match
        if (normalizedSearch !== searchQuery && dateFormat.includes(normalizedSearch)) {
          return true;
        }
        // Also try with normalized date format
        const normalizedDateFormat = dateFormat.replace(/[-\s]/g, '/');
        if (normalizedDateFormat.includes(searchQuery)) {
          return true;
        }
        if (normalizedSearch !== searchQuery && normalizedDateFormat.includes(normalizedSearch)) {
          return true;
        }
      }
      
      // Also check if search query is purely numeric and matches date components
      if (/^\d+$/.test(searchQuery)) {
        // If it's just numbers, check if it matches year, month, or day
        if (year === searchQuery || 
            month === searchQuery || 
            day === searchQuery ||
            monthNoZero === searchQuery ||
            dayNoZero === searchQuery) {
          return true;
        }
        // Check if it's part of a date component (e.g., "202" matches "2024")
        if (year.includes(searchQuery) || 
            month.includes(searchQuery) || 
            day.includes(searchQuery)) {
          return true;
        }
      }
      
    } catch (e) {
      console.error('Error parsing date:', e, doc);
    }
    
    return false;
  });

  const handlePatientSelect = (patientId: string) => {
    setSelectedPatient(patientId);
  };

  const handleAcceptDocument = async (shareId: number, _documentId: number) => {
    try {
      setAcceptingDocuments(prev => new Set([...prev, shareId]));
      
      const { error } = await supabase
        .from('document_clinics')
        .update({ accepted_at: new Date().toISOString() })
        .eq('id', shareId);

      if (error) {
        console.error('Error accepting document:', error);
        alert('שגיאה באישור המסמך. אנא נסו שוב.');
        return;
      }

      // Update local state
      setSharedDocuments(prev => 
        prev.map(doc => 
          doc.id === shareId 
            ? { ...doc, accepted_at: new Date().toISOString() }
            : doc
        )
      );
    } catch (err) {
      console.error('Error accepting document:', err);
      alert('שגיאה באישור המסמך. אנא נסו שוב.');
    } finally {
      setAcceptingDocuments(prev => {
        const newSet = new Set(prev);
        newSet.delete(shareId);
        return newSet;
      });
    }
  };

  // Upload document handler for clinic
  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const maxSize = 100 * 1024 * 1024; // 100MB
      if (file.size > maxSize) {
        setUploadError('הקובץ גדול מדי. גודל מקסימלי: 100MB');
        return;
      }
      setSelectedFile(file);
      setUploadError(null);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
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

    if (!selectedPatientForUpload) {
      setUploadError('אנא בחרו מטופל');
      return;
    }

    setUploading(true);
    setUploadError(null);
    setAnalyzing(true);

    try {
      // Step 1: Analyze document to extract category, patient name, and summary
      console.log('Starting document analysis...');
      let documentAnalysis = null;
      try {
        documentAnalysis = await processDocument(selectedFile);
        console.log('Document analysis complete:', {
          date: documentAnalysis.document_date,
          type: documentAnalysis.document_type,
          patientName: documentAnalysis.patient_name,
          summaryLength: documentAnalysis.summary?.length || 0
        });
      } catch (analysisError: any) {
        console.error('Error during document analysis:', analysisError);
        console.warn('Continuing with upload despite analysis error');
      }
      setAnalyzing(false);

      // Step 2: Get clinic ID
      const { data: clinicData, error: clinicError } = await supabase
        .from('clinic')
        .select('id')
        .eq('email', user.email)
        .single();

      if (clinicError || !clinicData) {
        throw new Error('שגיאה במציאת המרפאה');
      }

      const clinicId = clinicData.id;

      // Step 3: Generate unique file path
      const fileExt = selectedFile.name.split('.').pop();
      const fileName = `clinic_${clinicId}_${Date.now()}.${fileExt}`;
      const filePath = `clinic_${clinicId}/${fileName}`;

      // Step 4: Upload file to Supabase Storage
      console.log('Uploading file to storage...');
      const { error: uploadError } = await supabase.storage
        .from('documents')
        .upload(filePath, selectedFile, {
          cacheControl: '3600',
          upsert: false
        });

      if (uploadError) {
        throw uploadError;
      }
      console.log('File uploaded to storage successfully');

      // Step 5: Prepare data for database insertion
      const documentDateToSave = documentAnalysis?.document_date && documentAnalysis.document_date !== 'Not found'
        ? documentAnalysis.document_date
        : null;

      const fileTypeToSave = selectedFile.type || selectedFile.name.split('.').pop() || 'unknown';
      const documentCategoryToSave = documentAnalysis?.document_type || null;
      const summaryText = documentAnalysis?.summary || '';

      // Step 6: Get selected patient info to verify
      const selectedPatientInfo = patients.find(p => p.id === selectedPatientForUpload);
      if (!selectedPatientInfo) {
        throw new Error('מטופל לא נמצא. אנא בחרו מטופל מהרשימה.');
      }
      console.log('Selected patient for upload:', {
        id: selectedPatientForUpload,
        name: selectedPatientInfo.name,
        email: selectedPatientInfo.email
      });

      // Step 7: Save document metadata to database FIRST
      // IMPORTANT: Document MUST be saved to documents table before creating document_clinics entry
      // Save the selected patient's ID - this is the user who owns the document
      // documents.user_id is TEXT type, so convert to string
      // This user_id will be used to display the patient name (not extracted from document)
      const patientUserId = String(selectedPatientForUpload);
      console.log('Saving document to documents table:');
      console.log('  - Patient user_id (selected):', patientUserId);
      console.log('  - Patient name (from selection):', selectedPatientInfo.name);
      console.log('  - Document will be linked to this patient, name will come from users table');
      
      const insertData: any = {
        user_id: patientUserId, // Save selected patient's ID as string (documents.user_id is TEXT)
        name: `${selectedFile.name}|${filePath}`,
        'date-upload': documentDateToSave,
        type: fileTypeToSave,
        category: documentCategoryToSave,
        summary: summaryText || null,
      };

      // CRITICAL: Save to documents table first - this is the primary storage
      // document_clinics should ONLY store the relationship, not the actual document data
      // The actual document record MUST exist in documents table
      console.log('🔵 STEP 1: Inserting document into documents table...');
      console.log('Insert data:', insertData);
      
      const { data: documentData, error: dbError } = await supabase
        .from('documents')
        .insert(insertData)
        .select()
        .single();

      // CRITICAL: If there's any error, we MUST stop here and NOT proceed to document_clinics
      if (dbError) {
        console.error('❌ CRITICAL ERROR: Failed to save document to documents table:', dbError);
        console.error('Error details:', {
          message: dbError.message,
          details: dbError.details,
          hint: dbError.hint,
          code: dbError.code
        });
        throw new Error(`שגיאה בשמירת המסמך במסד הנתונים: ${dbError.message || 'שגיאה לא ידועה'}. המסמך לא נשמר ולא יווצר קשר למרפאה.`);
      }

      // CRITICAL: Validate that document was actually saved and has an ID
      if (!documentData) {
        console.error('❌ CRITICAL ERROR: Document insert returned no data');
        throw new Error('שגיאה בשמירת המסמך: המסמך לא נשמר במסד הנתונים - אין נתונים שהוחזרו');
      }

      if (!documentData.id) {
        console.error('❌ CRITICAL ERROR: Document insert succeeded but no ID returned');
        console.error('Document data received:', documentData);
        throw new Error('שגיאה בשמירת המסמך: המסמך לא נשמר במסד הנתונים - אין מזהה מסמך');
      }

      const documentId = documentData.id;
      console.log('✅ Document saved to documents table successfully, ID:', documentId);

      // CRITICAL: Verify the document exists in the database before proceeding
      // This ensures RLS policies didn't silently block the insert
      console.log('🔵 STEP 2: Verifying document exists in documents table...');
      const { data: verifyDocument, error: verifyError } = await supabase
        .from('documents')
        .select('id')
        .eq('id', documentId)
        .single();

      if (verifyError) {
        console.error('❌ CRITICAL ERROR: Document was inserted but cannot be verified:', verifyError);
        console.error('This might indicate an RLS policy issue. Document ID:', documentId);
        throw new Error(`שגיאה: לא ניתן לאמת את שמירת המסמך במסד הנתונים. ${verifyError.message || 'ייתכן שיש בעיה בהרשאות.'}`);
      }

      if (!verifyDocument || !verifyDocument.id) {
        console.error('❌ CRITICAL ERROR: Document verification returned no data');
        console.error('This indicates the document was not actually saved despite insert success');
        throw new Error('שגיאה: המסמך לא נמצא במסד הנתונים לאחר ההכנסה. ייתכן שיש בעיה בהרשאות (RLS).');
      }

      console.log('✅ Document verified in documents table (ID: ' + verifyDocument.id + '), proceeding to create clinic relationship');

      // Step 8: Create document_clinics entry with category, summary, and user_id
      // This is a secondary relationship table - document must exist in documents table first
      // document_clinics ONLY stores the relationship between document and clinic
      // CRITICAL: We use the verified document ID to ensure the document actually exists
      const verifiedDocumentId = verifyDocument.id;
      
      if (!verifiedDocumentId) {
        console.error('❌ CRITICAL ERROR: No verified document ID available');
        throw new Error('שגיאה: לא ניתן ליצור קשר למרפאה - המסמך לא אומת במסד הנתונים');
      }

      console.log('🔵 STEP 3: Creating document_clinics relationship entry...');
      console.log('Using verified document ID:', verifiedDocumentId);
      
      // document_clinics.user_id is UUID type, matching users.id (UUID)
      // selectedPatientForUpload is a string representation of the UUID
      // This represents the selected patient who owns this document
      const documentClinicsData: any = {
        document_id: verifiedDocumentId, // Use verified ID to ensure document exists
        clinic_id: clinicId,
        user_id: selectedPatientForUpload, // UUID string - Supabase will handle conversion
        category: documentCategoryToSave,
        summary: summaryText || null,
        accepted_at: new Date().toISOString(), // Auto-accept clinic's own uploads
      };
      
      console.log('Creating document_clinics entry:', {
        document_id: verifiedDocumentId,
        clinic_id: clinicId,
        user_id: selectedPatientForUpload,
        patient_name: selectedPatientInfo.name
      });
      
      // Only insert into document_clinics if document exists in documents table
      // document_clinics is ONLY for storing the relationship, not the document itself
      const { error: shareError } = await supabase
        .from('document_clinics')
        .insert(documentClinicsData);

      if (shareError) {
        // Document is already saved in documents table, so this is a warning, not a critical error
        // The document exists in documents table (primary storage), which is the most important part
        console.error('⚠️ WARNING: Document saved to documents table, but failed to link to clinic:', shareError);
        console.error('Share error details:', {
          message: shareError.message,
          details: shareError.details,
          hint: shareError.hint,
          code: shareError.code
        });
        // Don't throw - document is still saved in documents table which is the primary storage
        // User can still access the document, it just won't appear in clinic's shared documents view
        console.log('✅ Document is saved in documents table (ID: ' + verifiedDocumentId + ') but clinic link failed');
        // Note: The document_clinics insert failure does NOT affect the document in documents table
      } else {
        console.log('✅ Document relationship created in document_clinics table successfully');
        console.log('✅ Document exists in documents table (ID: ' + verifiedDocumentId + ') and is linked to clinic');
      }

      setUploadSuccess(true);
      setSelectedFile(null);
      setSelectedPatientForUpload(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Refresh document list
      await fetchSharedDocuments();

      // Close modal after delay
      setTimeout(() => {
        setShowUploadModal(false);
        setUploadSuccess(false);
      }, 2000);
    } catch (err: any) {
      console.error('Upload error:', err);
      setUploadError(err.message || 'שגיאה בהעלאת הקובץ. אנא נסו שוב.');
    } finally {
      setUploading(false);
      setAnalyzing(false);
    }
  };

  return (
    <div className="admin-homepage-container" dir="rtl">
      {}
      <header className="admin-header-nav">
        <div className="admin-header-left">
          <button className="back-arrow-btn">←</button>
          <div className="clinic-info">
            <span className="clinic-name">כללית</span>
            <span className="clinic-type">מרפאה</span>
            <span className="clinic-icon">📄</span>
          </div>
        </div>
        <div className="admin-header-right">
          <img src={logoImage} alt="DocuMed Logo" className="admin-header-logo" />
          <div className="admin-header-branding">
            <h1 className="admin-header-title">DocuMed</h1>
            <p className="admin-header-tagline">ניהול מסמכים רפואיים</p>
          </div>
          <button className="admin-logout-btn" onClick={handleLogout} title="התנתק">
            התנתק
          </button>
        </div>
      </header>

      {}
      <main className="admin-main-content">
          {/* Left Side - Shared Documents Viewer */}
        <div className="admin-document-viewer">
          <div className="shared-documents-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 className="shared-documents-title" style={{ margin: 0 }}>מסמכים משותפים</h2>
              <button
                className="admin-logout-btn"
                onClick={() => setShowUploadModal(true)}
                style={{ marginLeft: '20px', padding: '10px 20px' }}
                title="העלה מסמך"
              >
                📤 העלה מסמך
              </button>
            </div>
            {documentsLoading ? (
              <p className="empty-state">טוען מסמכים...</p>
            ) : sharedDocuments.length === 0 ? (
              <div className="select-patient-card">
                <div className="select-patient-icon">📄</div>
                <h2 className="select-patient-title">אין מסמכים משותפים</h2>
                <p className="select-patient-text">
                  מטופלים עדיין לא שיתפו מסמכים עם המרפאה
                </p>
              </div>
            ) : (
              <>
                <div className="document-search-section">
                  <div className="search-input-wrapper">
                    <span className="search-icon">🔍</span>
                    <input
                      type="text"
                      className="document-search-input"
                      placeholder="חיפוש לפי קטגוריה או תאריך..."
                      value={documentSearchQuery}
                      onChange={(e) => setDocumentSearchQuery(e.target.value)}
                    />
                    {documentSearchQuery && (
                      <button
                        className="clear-search-btn"
                        onClick={() => setDocumentSearchQuery('')}
                        title="נקה חיפוש"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  {documentSearchQuery && (
                    <div className="search-results-count">
                      נמצאו {filteredDocuments.length} מסמכים
                    </div>
                  )}
                </div>
                
                {/* Date Range Filter */}
                {showDateFilter && (
                  <div className="filter-panel" ref={dateFilterRef}>
                    <div className="filter-panel-header">
                      <span>סינון לפי תאריך</span>
                      <button 
                        className="filter-close-btn"
                        onClick={() => setShowDateFilter(false)}
                      >
                        ✕
                      </button>
                    </div>
                    <div className="filter-panel-content">
                      <div className="date-range-inputs">
                        <div className="date-input-group">
                          <label>מתאריך:</label>
                          <input
                            type="date"
                            value={dateFilterStart}
                            onChange={(e) => setDateFilterStart(e.target.value)}
                            className="date-filter-input"
                          />
                        </div>
                        <div className="date-input-group">
                          <label>עד תאריך:</label>
                          <input
                            type="date"
                            value={dateFilterEnd}
                            onChange={(e) => setDateFilterEnd(e.target.value)}
                            className="date-filter-input"
                            min={dateFilterStart || undefined}
                          />
                        </div>
                      </div>
                      <div className="filter-actions">
                        <button
                          className="filter-clear-btn"
                          onClick={() => {
                            setDateFilterStart('');
                            setDateFilterEnd('');
                          }}
                        >
                          נקה
                        </button>
                        <button
                          className="filter-apply-btn"
                          onClick={() => setShowDateFilter(false)}
                        >
                          החל
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Type Filter */}
                {showTypeFilter && (
                  <div className="filter-panel" ref={typeFilterRef}>
                    <div className="filter-panel-header">
                      <span>סינון לפי סוג</span>
                      <button 
                        className="filter-close-btn"
                        onClick={() => setShowTypeFilter(false)}
                      >
                        ✕
                      </button>
                    </div>
                    <div className="filter-panel-content">
                      <select
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value)}
                        className="type-filter-select"
                      >
                        <option value="">כל הסוגים</option>
                        {uniqueTypes.map(type => (
                          <option key={type} value={type}>{type}</option>
                        ))}
                      </select>
                      <div className="filter-actions">
                        <button
                          className="filter-clear-btn"
                          onClick={() => {
                            setTypeFilter('');
                          }}
                        >
                          נקה
                        </button>
                        <button
                          className="filter-apply-btn"
                          onClick={() => setShowTypeFilter(false)}
                        >
                          החל
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Category Filter */}
                {showCategoryFilter && (
                  <div className="filter-panel" ref={categoryFilterRef}>
                    <div className="filter-panel-header">
                      <span>סינון לפי קטגוריה</span>
                      <button 
                        className="filter-close-btn"
                        onClick={() => setShowCategoryFilter(false)}
                      >
                        ✕
                      </button>
                    </div>
                    <div className="filter-panel-content">
                      <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="type-filter-select"
                      >
                        <option value="">כל הקטגוריות</option>
                        {uniqueCategories.map(category => (
                          <option key={category} value={category}>{category}</option>
                        ))}
                      </select>
                      <div className="filter-actions">
                        <button
                          className="filter-clear-btn"
                          onClick={() => {
                            setCategoryFilter('');
                          }}
                        >
                          נקה
                        </button>
                        <button
                          className="filter-apply-btn"
                          onClick={() => setShowCategoryFilter(false)}
                        >
                          החל
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                
                {/* Active Filters Display */}
                {(dateFilterStart || dateFilterEnd || typeFilter || categoryFilter) && (
                  <div className="active-filters">
                    <span className="active-filters-label">סינונים פעילים:</span>
                    {dateFilterStart || dateFilterEnd ? (
                      <span className="active-filter-badge">
                        תאריך: {
                          dateFilterStart 
                            ? new Date(dateFilterStart).toLocaleDateString('he-IL', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric'
                              })
                            : 'כל התאריכים'
                        } - {
                          dateFilterEnd
                            ? new Date(dateFilterEnd).toLocaleDateString('he-IL', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric'
                              })
                            : 'כל התאריכים'
                        }
                        <button
                          className="remove-filter-btn"
                          onClick={() => {
                            setDateFilterStart('');
                            setDateFilterEnd('');
                          }}
                        >
                          ✕
                        </button>
                      </span>
                    ) : null}
                    {typeFilter ? (
                      <span className="active-filter-badge">
                        סוג: {typeFilter}
                        <button
                          className="remove-filter-btn"
                          onClick={() => setTypeFilter('')}
                        >
                          ✕
                        </button>
                      </span>
                    ) : null}
                    {categoryFilter ? (
                      <span className="active-filter-badge">
                        קטגוריה: {categoryFilter}
                        <button
                          className="remove-filter-btn"
                          onClick={() => setCategoryFilter('')}
                        >
                          ✕
                        </button>
                      </span>
                    ) : null}
                  </div>
                )}
                
                <div className="shared-documents-table-container">
                <table className="shared-documents-table">
                  <thead>
                    <tr>
                      <th>שם מטופל</th>
                      <th>שם המסמך</th>
                      <th 
                        className="filterable-header"
                        onClick={() => {
                          setShowTypeFilter(!showTypeFilter);
                          setShowDateFilter(false);
                          setShowCategoryFilter(false);
                        }}
                        style={{ cursor: 'pointer', position: 'relative' }}
                      >
                        סוג
                        {typeFilter && <span className="filter-indicator">🔽</span>}
                      </th>
                      <th 
                        className="filterable-header"
                        onClick={() => {
                          setShowDateFilter(!showDateFilter);
                          setShowTypeFilter(false);
                          setShowCategoryFilter(false);
                        }}
                        style={{ cursor: 'pointer', position: 'relative' }}
                      >
                        תאריך
                        {(dateFilterStart || dateFilterEnd) && <span className="filter-indicator">🔽</span>}
                      </th>
                      <th 
                        className="filterable-header"
                        onClick={() => {
                          setShowCategoryFilter(!showCategoryFilter);
                          setShowDateFilter(false);
                          setShowTypeFilter(false);
                        }}
                        style={{ cursor: 'pointer', position: 'relative' }}
                      >
                        קטגוריה
                        {categoryFilter && <span className="filter-indicator">🔽</span>}
                      </th>
                      <th>סיכום</th>
                      <th>הורדה</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDocuments.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: '40px' }}>
                          <p className="empty-state">לא נמצאו מסמכים התואמים לחיפוש</p>
                        </td>
                      </tr>
                    ) : (
                      filteredDocuments.map((doc) => {
                      const formattedDate = new Date(doc.uploaded_at).toLocaleDateString('he-IL', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric'
                      });
                      
                      // Format file type for display (remove "application/" or "image/" prefix if present)
                      const displayType = doc.file_type
                        ? doc.file_type.replace(/^(application|image)\//, '').toUpperCase()
                        : 'לא ידוע';
                      
                      return (
                        <tr key={doc.id}>
                          <td>{doc.user_name}</td>
                          <td>{doc.file_name}</td>
                          <td>{displayType}</td>
                          <td>{formattedDate}</td>
                          <td>{doc.category || '-'}</td>
                          <td>{doc.summary || '-'}</td>
                          <td>
                            <DocumentDownloadButton filePath={doc.file_path} />
                          </td>
                        </tr>
                      );
                    }))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>
        </div>

        {}
        <div className="admin-sidebar">
          {}
          <div className="admin-welcome-section">
            <h2 className="admin-welcome-title">שלום, {user.name}</h2>
            <p className="admin-welcome-subtitle">צפו ונהלו מסמכי מטופלים</p>
          </div>

          {}
          <div className="admin-card">
            <div className="admin-card-header">
              <span className="admin-card-icon">👥</span>
              <span className="admin-card-title">מטופלים ({filteredPatients.length})</span>
            </div>
            <div className="patient-search-section">
              <div className="search-input-wrapper">
                <span className="search-icon">🔍</span>
                <input
                  type="text"
                  className="patient-search-input"
                  placeholder="חיפוש לפי אימייל, שם או טלפון"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
            <div className="patient-list">
              {loading ? (
                <p className="empty-state">טוען משתמשים...</p>
              ) : error ? (
                <p className="empty-state" style={{ color: '#ef4444' }}>{error}</p>
              ) : filteredPatients.length === 0 ? (
                <p className="empty-state">לא נמצאו משתמשים</p>
              ) : (
                filteredPatients.map(patient => (
                  <div
                    key={patient.id}
                    className={`patient-item ${selectedPatient === patient.id ? 'selected' : ''}`}
                    onClick={() => handlePatientSelect(patient.id)}
                  >
                    <div className="patient-item-info">
                      <div className="patient-item-name">{patient.name}</div>
                      <div className="patient-item-phone">{patient.phone}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {}
          <div className="admin-card">
            <div className="admin-card-header">
              <span className="admin-card-icon">📄</span>
              <span className="admin-card-title">מסמכים של המטופל הנבחר</span>
            </div>
            <div className="patient-documents-list">
              {!selectedPatient ? (
                <p className="empty-state">בחרו מטופל כדי לראות מסמכים</p>
              ) : selectedPatientDocuments.length === 0 ? (
                <div className="documents-empty">
                  <div className="documents-divider">─</div>
                  <p className="empty-state">אין מסמכים להצגה למטופל זה</p>
                </div>
              ) : (
                <ul className="patient-documents-items">
                  {selectedPatientDocuments.map(doc => (
                    <li key={doc.id} className="patient-document-item">
                      <span className="patient-document-name">{doc.file_name}</span>
                      <DocumentDownloadButton filePath={doc.file_path} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="upload-modal-overlay" onClick={() => !uploading && !analyzing && setShowUploadModal(false)}>
          <div className="upload-modal-content" onClick={(e) => e.stopPropagation()} dir="rtl">
            <div className="upload-modal-header">
              <h2>העלאת מסמך רפואי</h2>
              <button
                className="upload-modal-close"
                onClick={() => {
                  if (!uploading && !analyzing) {
                    setShowUploadModal(false);
                    setSelectedFile(null);
                    setSelectedPatientForUpload(null);
                    setUploadError(null);
                    setUploadSuccess(false);
                    if (fileInputRef.current) {
                      fileInputRef.current.value = '';
                    }
                  }
                }}
                disabled={uploading || analyzing}
              >
                ✕
              </button>
            </div>

            <div className="upload-modal-body">
              {/* Patient Selection */}
              <div className="upload-form-section">
                <label className="upload-label">בחרו מטופל</label>
                <select
                  className="upload-select"
                  value={selectedPatientForUpload || ''}
                  onChange={(e) => setSelectedPatientForUpload(e.target.value)}
                  disabled={uploading || analyzing}
                >
                  <option value="">-- בחרו מטופל --</option>
                  {patients.map((patient) => (
                    <option key={patient.id} value={patient.id}>
                      {patient.name} - {patient.email}
                    </option>
                  ))}
                </select>
              </div>

              {/* File Upload Zone */}
              <div className="upload-form-section">
                <label className="upload-label">בחרו קובץ להעלאה</label>
                <div
                  className="upload-zone"
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                  onClick={() => !uploading && !analyzing && fileInputRef.current?.click()}
                  style={{ cursor: uploading || analyzing ? 'not-allowed' : 'pointer' }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={handleFileSelect}
                    className="upload-input-hidden"
                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.txt"
                    disabled={uploading || analyzing}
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
                          if (!uploading && !analyzing) {
                            setSelectedFile(null);
                            if (fileInputRef.current) {
                              fileInputRef.current.value = '';
                            }
                          }
                        }}
                        disabled={uploading || analyzing}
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
              </div>

              {/* Error Message */}
              {uploadError && (
                <div className="upload-error-message">
                  {uploadError}
                </div>
              )}

              {/* Success Message */}
              {uploadSuccess && (
                <div className="upload-success-message">
                  הקובץ הועלה בהצלחה! המסמך נסרק והמידע נשמר.
                </div>
              )}

              {/* Upload Button */}
              <button
                className="upload-submit-btn"
                onClick={handleUpload}
                disabled={uploading || analyzing || uploadSuccess || !selectedFile || !selectedPatientForUpload}
                style={{ width: '100%', marginTop: '20px' }}
              >
                {analyzing ? 'סורק ומנתח...' : uploading ? 'מעלה...' : uploadSuccess ? 'הועלה בהצלחה!' : 'העלה מסמך'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
