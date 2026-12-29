import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import SettingsToggle from './SettingsToggle';
import EarlySupporterBadge from './EarlySupporterBadge';
import ExpandableBio from './ExpandableBio';
import {
  currentLocationPermission,
  onAppResume,
  readLocationCoordinates,
  requestLocationAccess,
  type LocationCoordinates,
} from '../lib/locationPermission';
import { pickProfilePhoto } from '../lib/profilePhoto';
import {
  PROFILE_SAVE_ERROR, fetchProfileDetails, fetchProfilePhoto, saveProfileDetails, uploadProfilePhoto,
  type ProfileDetails, type ProfileVisibility, type RelationshipStatus,
} from '../services/profileApi';

const visibilityFields: { key: string; label: string }[] = [
  { key: 'bio', label: 'About' },
  { key: 'school_attended', label: 'School attended' },
  { key: 'relationship_status', label: 'Relationship status' },
  { key: 'city', label: 'City / Area' },
  { key: 'state_name', label: 'State' },
  { key: 'photo', label: 'Profile photo' },
];
const relationshipOptions: { value: RelationshipStatus; label: string }[] = [
  { value: 'single', label: 'Single' },
  { value: 'in_a_relationship', label: 'In a relationship' },
  { value: 'engaged', label: 'Engaged' },
  { value: 'married', label: 'Married' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];
const visibilityOptions: { value: ProfileVisibility; label: string }[] = [
  { value: 'public', label: 'Public' },
  { value: 'community', label: 'Community' },
  { value: 'only_me', label: 'Only me' },
];

type LocationStatus = 'idle' | 'checking' | 'granted' | 'denied' | 'error';
type Feedback = { tone: 'success' | 'error' | 'info'; text: string };

const LOCATION_ENABLED_COPY = 'Location enabled. Your public profile shows city or area only.';
const LOCATION_DENIED_COPY = 'Location is off. You can still enter your city manually.';
const LOCATION_ERROR_COPY = 'Location could not be checked. You can still enter your city manually.';
const LOCATION_PRIVACY_COPY = 'Your exact location stays private. Your profile only shows your city or area.';

export function ProfileVisibilityEditor() {
  const [details, setDetails] = useState<ProfileDetails | null>(null);
  const [visibility, setVisibility] = useState<Record<string, ProfileVisibility>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const mountedRef = useRef(true);

  const load = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const profile = await fetchProfileDetails();
      if (!mountedRef.current) return;
      setDetails(profile);
      setVisibility(profile.visibility ?? {});
    } catch (cause) {
      if (!mountedRef.current) return;
      setFeedback({ tone: 'error', text: !navigator.onLine ? "You're offline. Check your connection and try again." : cause instanceof Error ? cause.message : 'Your profile could not be loaded.' });
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    void load();
    return () => { mountedRef.current = false; };
  }, []);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !details) return;
    setBusy(true); setFeedback(null);
    try {
      // Visibility is saved through the profile RPC. When location is enabled,
      // confirm the current private coordinates so saving visibility never
      // clears the stored city/area coordinates.
      let latitude: number | null = null;
      let longitude: number | null = null;
      if (details.locationPermission) {
        const permission = await currentLocationPermission();
        const position = permission === 'granted' ? await readLocationCoordinates() : null;
        if (!position) {
          setFeedback({ tone: 'error', text: 'Location could not be confirmed. Update your location in Edit profile and try again.' });
          return;
        }
        latitude = position.latitude;
        longitude = position.longitude;
      }
      const saved = await saveProfileDetails({
        displayName: details.displayName,
        username: details.username,
        bio: details.bio,
        schoolAttended: details.schoolAttended,
        relationshipStatus: details.relationshipStatus,
        city: details.city,
        stateName: details.stateName,
        country: details.country || 'Nigeria',
        visibility,
        locationPermission: details.locationPermission,
        latitude,
        longitude,
      }, details.earlySupporter);
      if (!mountedRef.current) return;
      setDetails(saved);
      setVisibility(saved.visibility ?? {});
      setFeedback({ tone: 'success', text: 'Visibility saved.' });
    } catch (cause) {
      if (!mountedRef.current) return;
      setFeedback({ tone: 'error', text: cause instanceof Error ? cause.message : PROFILE_SAVE_ERROR });
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  };

  return <section className="settings-detail-card profile-editor profile-visibility-editor">
    {loading ? <p className="profile-editor-loading" role="status">Loading your privacy choices…</p> : !details && feedback ? <p className="profile-editor-feedback error" role="alert">{feedback.text} <button type="button" className="text-button" onClick={() => void load()}>Try again</button></p> : details ? <form className="product-workspace-form profile-editor-form profile-visibility-form" onSubmit={event => void save(event)}>
      <p className="profile-visibility-intro">Choose who can see each detail on your profile.</p>
      <div className="profile-visibility" role="group" aria-labelledby="profile-visibility-title">
        <p className="profile-visibility-title" id="profile-visibility-title">Who can see these details?</p>
        {visibilityFields.map(field => <div className="profile-visibility-row" key={field.key}>
          <label htmlFor={`profile-visibility-${field.key}`}>{field.label}</label>
          <select id={`profile-visibility-${field.key}`} value={visibility[field.key] ?? 'public'} disabled={busy} onChange={event => setVisibility(current => ({ ...current, [field.key]: event.target.value as ProfileVisibility }))}>{visibilityOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
        </div>)}
      </div>
      {feedback && <p className={`profile-editor-feedback ${feedback.tone}`} role={feedback.tone === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}
      <button type="submit" className="primary-button profile-editor-save" disabled={busy}>{busy ? 'Saving…' : 'Save visibility'}</button>
    </form> : null}
  </section>;
}

export default function ProfileEditor({ userId, fallbackName = '' }: { userId: string; fallbackName?: string }) {
  const [details, setDetails] = useState<ProfileDetails | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState(fallbackName);
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [schoolAttended, setSchoolAttended] = useState('');
  const [relationshipStatus, setRelationshipStatus] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [country, setCountry] = useState('Nigeria');
  const [visibility, setVisibility] = useState<Record<string, ProfileVisibility>>({});
  const [locationPermission, setLocationPermission] = useState(false);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>('idle');
  const [coordinates, setCoordinates] = useState<LocationCoordinates | null>(null);
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false);
  const [photoPreviewFailed, setPhotoPreviewFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const mountedRef = useRef(true);
  const loadRequestRef = useRef(0);
  const resumeCheckRef = useRef(false);
  const locationPermissionRef = useRef(false);
  const locationStatusRef = useRef<LocationStatus>('idle');
  const locationIntentRef = useRef(false);

  const applyLocationPermission = (next: boolean) => {
    locationPermissionRef.current = next;
    setLocationPermission(next);
  };
  const applyLocationStatus = (next: LocationStatus) => {
    locationStatusRef.current = next;
    setLocationStatus(next);
  };

  const load = async () => {
    const request = ++loadRequestRef.current;
    const isCurrent = () => mountedRef.current && request === loadRequestRef.current;
    setLoading(true);
    setFeedback(null);
    applyLocationPermission(false);
    applyLocationStatus('idle');
    locationIntentRef.current = false;
    setCoordinates(null);
    try {
      const [profile, photo] = await Promise.all([fetchProfileDetails(), fetchProfilePhoto()]);
      if (!isCurrent()) return;
      setDetails(profile);
      setDisplayName(profile.displayName ?? fallbackName);
      setUsername(profile.username ?? '');
      setBio(profile.bio ?? '');
      setSchoolAttended(profile.schoolAttended ?? '');
      setRelationshipStatus(profile.relationshipStatus ?? '');
      setCity(profile.city ?? '');
      setStateName(profile.stateName ?? '');
      setCountry(profile.country || 'Nigeria');
      setVisibility(profile.visibility ?? {});
      applyLocationPermission(profile.locationPermission);
      locationIntentRef.current = profile.locationPermission;
      setPhotoUrl(photo);
      if (profile.locationPermission) {
        applyLocationStatus('checking');
        const permission = await currentLocationPermission();
        if (!isCurrent()) return;
        if (permission === 'granted') {
          const position = await readLocationCoordinates();
          if (!isCurrent()) return;
          if (position) {
            setCoordinates(position);
            applyLocationStatus('granted');
          } else {
            applyLocationPermission(false);
            applyLocationStatus('error');
            setFeedback({ tone: 'error', text: LOCATION_ERROR_COPY });
          }
        } else {
          applyLocationPermission(false);
          applyLocationStatus('denied');
          setFeedback({ tone: 'error', text: LOCATION_DENIED_COPY });
        }
      } else {
        applyLocationStatus('idle');
      }
    } catch (cause) {
      if (!isCurrent()) return;
      setFeedback({ tone: 'error', text: !navigator.onLine ? "You're offline. Check your connection and try again." : cause instanceof Error ? cause.message : 'Your profile could not be loaded.' });
    } finally {
      if (isCurrent()) setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    return () => { loadRequestRef.current += 1; };
  }, [userId]);

  useEffect(() => {
    // Refresh only the server-backed badge flag so unsaved profile edits stay intact.
    const refreshBadge = () => {
      void fetchProfileDetails()
        .then((profile) => {
          if (!mountedRef.current) return;
          setDetails(current => current ? { ...current, earlySupporter: profile.earlySupporter === true } : current);
        })
        .catch(() => {});
    };
    window.addEventListener('signal:early-access-updated', refreshBadge);
    return () => window.removeEventListener('signal:early-access-updated', refreshBadge);
  }, []);

  useEffect(() => { setPhotoPreviewFailed(false); }, [photoUrl]);

  const syncLocationOnResume = async () => {
    if (!mountedRef.current || resumeCheckRef.current || locationStatusRef.current === 'checking') return;
    resumeCheckRef.current = true;
    try {
      const permission = await currentLocationPermission();
      if (!mountedRef.current) return;
      if (permission === 'granted') {
        if (!locationIntentRef.current) return;
        if (locationPermissionRef.current && locationStatusRef.current === 'granted') return;
        applyLocationStatus('checking');
        const position = await readLocationCoordinates();
        if (!mountedRef.current) return;
        if (position) {
          setCoordinates(position);
          applyLocationPermission(true);
          applyLocationStatus('granted');
          setFeedback({ tone: 'success', text: LOCATION_ENABLED_COPY });
        } else {
          applyLocationPermission(false);
          applyLocationStatus('error');
          setFeedback({ tone: 'error', text: LOCATION_ERROR_COPY });
        }
        return;
      }
      if (locationPermissionRef.current || locationStatusRef.current === 'granted') {
        applyLocationPermission(false);
        setCoordinates(null);
        applyLocationStatus('denied');
        setFeedback({ tone: 'error', text: LOCATION_DENIED_COPY });
      }
    } finally {
      resumeCheckRef.current = false;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    const stop = onAppResume(() => { void syncLocationOnResume(); });
    return () => {
      mountedRef.current = false;
      stop();
    };
  }, []);

  const replacePhotoUrl = (next: string | null) => {
    setPhotoUrl(current => {
      if (current && current !== next && current.startsWith('blob:')) URL.revokeObjectURL(current);
      return next;
    });
  };

  const handlePhoto = async (file: File | null) => {
    if (!file) return;
    setBusy(true); setFeedback(null);
    // Show the picked photo immediately while the upload is confirmed.
    replacePhotoUrl(URL.createObjectURL(file));
    setPhotoPreviewFailed(false);
    try {
      await uploadProfilePhoto(file, userId);
      replacePhotoUrl(await fetchProfilePhoto() ?? URL.createObjectURL(file));
      setDetails(current => current ? { ...current, hasPhoto: true } : current);
      // The top-bar avatar refreshes from the server after a successful upload.
      window.dispatchEvent(new Event('signal:profile-photo-updated'));
      setFeedback({ tone: 'success', text: 'Profile photo saved.' });
    } catch (cause) {
      replacePhotoUrl(null);
      setDetails(current => current ? { ...current, hasPhoto: false } : current);
      setFeedback({ tone: 'error', text: cause instanceof Error ? cause.message : "Couldn't save your changes. Try again." });
    } finally { setBusy(false); }
  };

  const chooseNativePhoto = async (source: 'gallery' | 'camera') => {
    setPhotoMenuOpen(false);
    setFeedback(null);
    const result = await pickProfilePhoto(source);
    if (!mountedRef.current) return;
    if (result.status === 'picked') {
      await handlePhoto(result.file);
      return;
    }
    if (result.status === 'cancelled') setFeedback({ tone: 'info', text: 'Photo not changed.' });
    else if (result.status === 'denied') setFeedback({ tone: 'error', text: source === 'camera' ? 'Camera permission is needed to take a photo.' : 'Photo access is needed to choose a photo.' });
    else if (result.status === 'unavailable') setFeedback({ tone: 'error', text: 'No camera is available on this device.' });
    else setFeedback({ tone: 'error', text: 'The selected photo could not be opened. Try a different photo.' });
  };
  const nativePhotoPicker = Capacitor.getPlatform() !== 'web';

  const handleLocationToggle = async (enabled: boolean) => {
    setFeedback(null);
    if (!enabled) {
      locationIntentRef.current = false;
      applyLocationPermission(false);
      applyLocationStatus('idle');
      setCoordinates(null);
      return;
    }
    locationIntentRef.current = true;
    applyLocationPermission(false);
    applyLocationStatus('checking');
    const result = await requestLocationAccess();
    if (!mountedRef.current) return;
    if (result.status === 'granted') {
      setCoordinates(result.coordinates);
      applyLocationPermission(true);
      applyLocationStatus('granted');
      setFeedback({ tone: 'success', text: LOCATION_ENABLED_COPY });
    } else if (result.status === 'denied') {
      setCoordinates(null);
      applyLocationPermission(false);
      applyLocationStatus('denied');
      setFeedback({ tone: 'error', text: LOCATION_DENIED_COPY });
    } else {
      setCoordinates(null);
      applyLocationPermission(false);
      applyLocationStatus('error');
      setFeedback({ tone: 'error', text: LOCATION_ERROR_COPY });
    }
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setFeedback(null);
    try {
      // The full name is saved through the same server-side profile RPC as the
      // other fields; direct table writes are not allowed for browser roles.
      const saved = await saveProfileDetails({
        displayName: displayName.trim() || null,
        username: username.trim() || null,
        bio: bio.trim() || null,
        schoolAttended: schoolAttended.trim() || null,
        relationshipStatus: (relationshipStatus || null) as RelationshipStatus | null,
        city: city.trim() || null,
        stateName: stateName.trim() || null,
        country: country.trim() || 'Nigeria',
        visibility,
        locationPermission,
        latitude: locationPermission ? coordinates?.latitude ?? null : null,
        longitude: locationPermission ? coordinates?.longitude ?? null : null,
      }, details?.earlySupporter ?? false);
      setDetails(saved);
      setFeedback({ tone: 'success', text: 'Profile saved.' });
    } catch (cause) {
      setFeedback({ tone: 'error', text: cause instanceof Error ? cause.message : PROFILE_SAVE_ERROR });
    } finally { setBusy(false); }
  };

  const initials = (displayName || fallbackName || 'P').slice(0, 2).toUpperCase();
  const locationChecking = locationStatus === 'checking';

  return <section className="settings-detail-card profile-editor">
    {loading ? <p className="profile-editor-loading" role="status">Loading your profile…</p> : <form className="product-workspace-form profile-editor-form" onSubmit={event => void save(event)}>
      <div className="profile-editor-avatar-row">
        <span className="profile-editor-avatar" aria-hidden="true">{photoUrl && !photoPreviewFailed ? <img src={photoUrl} alt="" loading="lazy" onError={() => setPhotoPreviewFailed(true)}/> : initials}</span>
        <div className="profile-editor-photo-actions">
          {nativePhotoPicker ? <>
            <button type="button" className="outline-button profile-editor-change-photo" disabled={busy}
              aria-expanded={photoMenuOpen} onClick={() => setPhotoMenuOpen(open => !open)}>Change photo</button>
            {photoMenuOpen && <div className="profile-editor-photo-menu" role="group" aria-label="Photo source">
              <button type="button" className="outline-button" disabled={busy} onClick={() => void chooseNativePhoto('gallery')}>Choose from gallery</button>
              <button type="button" className="outline-button" disabled={busy} onClick={() => void chooseNativePhoto('camera')}>Take photo</button>
            </div>}
          </> : <label className="outline-button profile-editor-file">Change photo
            <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Change photo" disabled={busy}
              onChange={event => void handlePhoto(event.target.files?.[0] ?? null)}/>
          </label>}
        </div>
      </div>
      {details?.earlySupporter === true && <div className="profile-editor-badge-row">
        <EarlySupporterBadge />
        <small>Saved to your account.</small>
      </div>}
      <div className="profile-editor-field"><label htmlFor="profile-display-name">Full name</label><input id="profile-display-name" type="text" autoComplete="name" maxLength={80} required value={displayName} disabled={busy} onChange={event => setDisplayName(event.target.value)}/></div>
      <div className="profile-editor-field"><label htmlFor="profile-username">Username or handle (optional)</label><input id="profile-username" type="text" autoComplete="username" minLength={3} maxLength={30} pattern="[a-zA-Z0-9_]{3,30}" value={username} disabled={busy} onChange={event => setUsername(event.target.value)} placeholder="letters, numbers or underscores"/></div>
      <div className="profile-editor-field"><label htmlFor="profile-bio">Bio / About (optional)</label><textarea id="profile-bio" maxLength={300} rows={3} value={bio} disabled={busy} onChange={event => setBio(event.target.value)} placeholder="A short introduction"/>{bio.trim() && <div className="profile-editor-bio-preview"><span>Profile preview</span><ExpandableBio text={bio.trim()} moreLabel="Read more" /></div>}</div>
      <div className="profile-editor-field"><label htmlFor="profile-school">School attended (optional)</label><input id="profile-school" type="text" maxLength={160} value={schoolAttended} disabled={busy} onChange={event => setSchoolAttended(event.target.value)} placeholder="Secondary school, college or university"/></div>
      <div className="profile-editor-field"><label htmlFor="profile-relationship">Relationship status</label><select id="profile-relationship" value={relationshipStatus} disabled={busy} onChange={event => setRelationshipStatus(event.target.value)}><option value="">Choose an option</option>{relationshipOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
      <div className="profile-editor-field"><label htmlFor="profile-city">City / Area</label><input id="profile-city" type="text" maxLength={80} value={city} disabled={busy} onChange={event => setCity(event.target.value)} placeholder="e.g. Ikeja"/></div>
      <div className="profile-editor-field"><label htmlFor="profile-state">State</label><input id="profile-state" type="text" maxLength={60} value={stateName} disabled={busy} onChange={event => setStateName(event.target.value)} placeholder="e.g. Lagos"/></div>
      <div className="profile-editor-field"><label htmlFor="profile-country">Country</label><input id="profile-country" type="text" maxLength={80} required value={country} disabled={busy} onChange={event => setCountry(event.target.value)}/></div>
      <div className="preference-row profile-location-row" data-location-status={locationStatus}>
        <span><b>Allow Project Signal to use your location</b><small>{LOCATION_PRIVACY_COPY}</small></span>
        <SettingsToggle checked={locationPermission} disabled={busy || locationChecking} label="Allow Project Signal to use your location" onChange={next => void handleLocationToggle(next)}/>
      </div>
      {feedback && <p className={`profile-editor-feedback ${feedback.tone}`} role={feedback.tone === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}
      <button type="submit" className="primary-button profile-editor-save" disabled={busy || locationChecking}>{busy ? 'Saving…' : 'Save changes'}</button>
    </form>}
  </section>;
}
