import { useState, useEffect } from 'react';
import './JoinClinicPage.css';
import logoImage from '../assets/logo.jpeg';
import { supabase } from '../supabaseClient';
import type { User } from '../types/User';

interface Clinic {
  id: number | string;
  name: string;
  address?: string | null;
}

interface JoinClinicPageProps {
  user: User;
  onBack?: () => void;
}

export default function JoinClinicPage({ user, onBack }: JoinClinicPageProps) {
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [clinicsLoading, setClinicsLoading] = useState(true);
  const [clinicsError, setClinicsError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [joinedClinicIds, setJoinedClinicIds] = useState<Set<number | string>>(new Set());
  const [joiningClinicId, setJoiningClinicId] = useState<number | string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<string | null>(null);
  const [joinedClinicsError, setJoinedClinicsError] = useState<string | null>(null);

  // Fetch clinics and user's joined clinics
  useEffect(() => {
    const fetchData = async () => {
      try {
        setClinicsLoading(true);
        setClinicsError(null);
        setJoinedClinicsError(null);
        
        // Fetch all clinics - this is critical, always show clinics
        const { data: clinicsData, error: clinicsError } = await supabase
          .from('clinic')
          .select('id, "clinic-name", address')
          .order('clinic-name', { ascending: true });

        if (clinicsError) {
          throw clinicsError;
        }

        if (clinicsData) {
          const mapped: Clinic[] = clinicsData.map((row: any) => ({
            id: row.id,
            name: row['clinic-name'] ?? 'Clinic',
            address: row.address ?? null,
          }));
          setClinics(mapped);
        }

        // Fetch user's joined clinics - this is optional, don't block clinic display
        const { data: joinedData, error: joinedError } = await supabase
          .from('user_clinics')
          .select('clinic_id')
          .eq('user_id', user.id);

        if (joinedError) {
          console.error('Error fetching joined clinics:', joinedError);
          // If table doesn't exist, show warning but don't prevent clinic display
          if (joinedError.message.includes('does not exist') || joinedError.message.includes('schema cache')) {
            setJoinedClinicsError('Note: Unable to check joined clinics. Please run the SQL from FIX_JOIN_CLINIC_ERROR.sql in Supabase SQL Editor.');
          }
          // Don't throw - this is not critical, just means we can't check joined status
          // Clinics will still be displayed, but buttons won't be disabled for joined clinics
        } else if (joinedData) {
          const joinedIds = new Set(joinedData.map((row: any) => row.clinic_id));
          setJoinedClinicIds(joinedIds);
        }
      } catch (err: any) {
        console.error('Error fetching clinics:', err);
        setClinicsError(err.message || 'Error loading clinics');
      } finally {
        setClinicsLoading(false);
      }
    };

    fetchData();
  }, [user.id]);

  // Client-side filtering
  const filteredClinics = clinics.filter((clinic) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      clinic.name.toLowerCase().includes(term) ||
      (clinic.address ?? '').toLowerCase().includes(term)
    );
  });

  const handleJoin = async (clinicId: number | string) => {
    // Check if already joined
    if (joinedClinicIds.has(clinicId)) {
      return;
    }

    setJoiningClinicId(clinicId);
    setJoinError(null);
    setJoinSuccess(null);

    try {
      // Insert into user_clinics junction table
      const { error } = await supabase
        .from('user_clinics')
        .insert({
          user_id: user.id,
          clinic_id: clinicId,
        });

      if (error) {
        // Check if table doesn't exist
        if (error.message.includes('does not exist') || 
            error.message.includes('schema cache') ||
            error.message.includes('relation') && error.message.includes('user_clinics')) {
          setJoinError('Database table not found. Please create the user_clinics table first. See instructions below.');
          setJoinedClinicsError('⚠️ IMPORTANT: You must create the user_clinics table in your database. Copy and run the SQL from FIX_JOIN_CLINIC_ERROR.sql in Supabase SQL Editor.');
          return;
        }
        // Check if it's a duplicate key error (user already joined)
        if (error.code === '23505' || error.message.includes('duplicate') || error.message.includes('unique')) {
          setJoinError('You have already joined this clinic.');
          // Update state to reflect this
          setJoinedClinicIds(prev => new Set([...prev, clinicId]));
          return;
        }
        // Check for foreign key constraint violation (missing institution)
        if (error.code === '23503' || error.message.includes('foreign key constraint')) {
          setJoinError('Error joining clinic');
          return;
        }
        // Check for RLS policy violation (unauthorized access)
        if (error.code === '42501' || error.message.includes('row-level security policy')) {
          setJoinError('Error joining clinic');
          return;
        }
        // For other errors, throw to be caught by catch block
        throw error;
      } else {
        // Successfully joined
        setJoinedClinicIds(prev => new Set([...prev, clinicId]));
        setJoinSuccess('Successfully joined the clinic!');
        
        // Clear success message after 3 seconds
        setTimeout(() => {
          setJoinSuccess(null);
        }, 3000);
      }
    } catch (err: any) {
      console.error('Error joining clinic:', err);
      const errorMessage = err.message || '';
      
      // Check for table not found error
      if (errorMessage.includes('does not exist') || 
          errorMessage.includes('schema cache') ||
          (errorMessage.includes('relation') && errorMessage.includes('user_clinics'))) {
        setJoinError('Database table not found. Please create the user_clinics table first.');
        setJoinedClinicsError('⚠️ IMPORTANT: You must create the user_clinics table in your database. Copy and run the SQL from create_user_clinics_table.sql in Supabase SQL Editor.');
      } else {
        // Generic error message for any other errors
        setJoinError('Error joining clinic');
      }
    } finally {
      setJoiningClinicId(null);
    }
  };

  const handleBack = () => {
    if (onBack) {
      onBack();
    }
  };

  return (
    <div className="join-clinic-container">
      <div className="join-clinic-card">
        {/* Header with Logo and Branding */}
        <div className="join-clinic-header">
          <div className="join-clinic-logo-section">
            <img src={logoImage} alt="DocuMed Logo" className="join-clinic-logo" />
            <div className="join-clinic-branding">
              <h1 className="join-clinic-app-name">docuMed</h1>
              <p className="join-clinic-tagline">Secure medical document management</p>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="join-clinic-content">
          <h2 className="join-clinic-title">Join a Clinic</h2>
          <div className="join-clinic-instructions">
            <p>Select a clinic to join.</p>
            <p>Your medical documents will be shared securely with this clinic.</p>
          </div>

          {/* Search Section */}
          <div className="join-clinic-search-section">
            <label className="join-clinic-search-label">Search Clinics:</label>
            <div className="join-clinic-search-input-wrapper">
              <span className="join-clinic-search-icon">🔍</span>
              <input
                type="text"
                className="join-clinic-search-input"
                placeholder="Search Clinics"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          {/* Warning Message for Joined Clinics Status */}
          {joinedClinicsError && (
            <div className="join-clinic-message join-clinic-warning-message">
              <strong>{joinedClinicsError}</strong>
              <div style={{ marginTop: '12px', fontSize: '13px', textAlign: 'left', padding: '12px', backgroundColor: '#fff', borderRadius: '6px', border: '1px solid #fde68a' }}>
                <strong>Quick Fix:</strong>
                <ol style={{ margin: '8px 0', paddingLeft: '20px' }}>
                  <li>Open Supabase Dashboard → SQL Editor</li>
                  <li>Click "New query"</li>
                  <li>Copy the SQL from <code>FIX_JOIN_CLINIC_ERROR.sql</code> file</li>
                  <li>Paste and click "Run"</li>
                  <li>Refresh this page</li>
                </ol>
              </div>
            </div>
          )}

          {/* Error/Success Messages */}
          {joinError && (
            <div className="join-clinic-message join-clinic-error-message">
              {joinError}
            </div>
          )}
          {joinSuccess && (
            <div className="join-clinic-message join-clinic-success-message">
              {joinSuccess}
            </div>
          )}

          {/* Clinic List */}
          <div className="join-clinic-list">
            {clinicsLoading && (
              <p className="join-clinic-loading">Loading clinics...</p>
            )}
            {clinicsError && !clinicsLoading && (
              <p className="join-clinic-error">{clinicsError}</p>
            )}
            {!clinicsLoading && clinics.length === 0 && !clinicsError && (
              <p className="join-clinic-empty">No clinics found</p>
            )}
            {!clinicsLoading && filteredClinics.length === 0 && clinics.length > 0 && (
              <p className="join-clinic-empty">No clinics match your search</p>
            )}
            {!clinicsLoading && filteredClinics.length > 0 && (
              <div className="join-clinic-list-items">
                {filteredClinics.map((clinic) => {
                  const isJoined = joinedClinicIds.has(clinic.id);
                  const isJoining = joiningClinicId === clinic.id;
                  
                  return (
                    <div key={clinic.id} className="join-clinic-item">
                      <div className="join-clinic-item-info">
                        <span className="join-clinic-item-name">{clinic.name}</span>
                        {clinic.address && (
                          <span className="join-clinic-item-address">{clinic.address}</span>
                        )}
                      </div>
                      <button
                        type="button"
                        className={`join-clinic-join-btn ${isJoined ? 'joined' : ''}`}
                        onClick={() => handleJoin(clinic.id)}
                        disabled={isJoined || isJoining}
                      >
                        {isJoining ? 'Joining...' : isJoined ? 'Joined' : 'Join'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Back to Dashboard Link */}
          <div className="join-clinic-back-section">
            <button
              type="button"
              className="join-clinic-back-link"
              onClick={handleBack}
            >
              ← Back to Dashboard
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

