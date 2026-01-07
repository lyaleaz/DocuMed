import { useState, useEffect } from 'react';
import './JoinClinicPage.css';
import logoImage from '../assets/logo.jpeg';
import { supabase } from '../supabaseClient';

interface Clinic {
  id: number | string;
  name: string;
  address?: string | null;
}

interface JoinClinicPageProps {
  onBack?: () => void;
}

export default function JoinClinicPage({ onBack }: JoinClinicPageProps) {
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [clinicsLoading, setClinicsLoading] = useState(true);
  const [clinicsError, setClinicsError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const fetchClinics = async () => {
      try {
        setClinicsLoading(true);
        const { data, error } = await supabase
          .from('clinic')
          .select('id, "clinic-name", address')
          .order('clinic-name', { ascending: true });

        if (error) {
          throw error;
        }

        if (data) {
          const mapped: Clinic[] = data.map((row: any) => ({
            id: row.id,
            name: row['clinic-name'] ?? 'Clinic',
            address: row.address ?? null,
          }));
          setClinics(mapped);
        }
      } catch (err: any) {
        console.error('Error fetching clinics:', err);
        setClinicsError(err.message || 'Error loading clinics');
      } finally {
        setClinicsLoading(false);
      }
    };

    fetchClinics();
  }, []);

  // Client-side filtering
  const filteredClinics = clinics.filter((clinic) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      clinic.name.toLowerCase().includes(term) ||
      (clinic.address ?? '').toLowerCase().includes(term)
    );
  });

  const handleJoin = (clinicId: number | string) => {
    // UI only - no backend logic
    console.log('Join clicked for clinic:', clinicId);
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

          {/* Clinic List */}
          <div className="join-clinic-list">
            {clinicsLoading && (
              <p className="join-clinic-loading">Loading clinics...</p>
            )}
            {clinicsError && !clinicsLoading && (
              <p className="join-clinic-error">{clinicsError}</p>
            )}
            {!clinicsLoading && !clinicsError && filteredClinics.length === 0 && (
              <p className="join-clinic-empty">No clinics found</p>
            )}
            {!clinicsLoading && !clinicsError && filteredClinics.length > 0 && (
              <div className="join-clinic-list-items">
                {filteredClinics.map((clinic) => (
                  <div key={clinic.id} className="join-clinic-item">
                    <div className="join-clinic-item-info">
                      <span className="join-clinic-item-name">{clinic.name}</span>
                      {clinic.address && (
                        <span className="join-clinic-item-address">{clinic.address}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="join-clinic-join-btn"
                      onClick={() => handleJoin(clinic.id)}
                    >
                      Join
                    </button>
                  </div>
                ))}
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

