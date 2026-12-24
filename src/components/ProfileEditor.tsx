import { useEffect, useState, type FormEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import SettingsToggle from './SettingsToggle';
import { supabase } from '../lib/supabase';
import { currentLocationPermission, readLocationCoordinates, requestLocationCoordinates } from '../lib/locationPermission';
import { pickProfilePhoto } from '../lib/profilePhoto';
import {
  fetchProfileDetails, fetchProfilePhoto, saveProfileDetails, uploadProfilePhoto,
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
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try {
      const [profile, photo] = await Promise.all([fetchProfileDetails(), fetchProfilePhoto()]);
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
      setLocationPermission(profile.locationPermission);
      setPhotoUrl(photo);
      if (profile.locationPermission) setCoordinates(await readLocationCoordinates());
    } catch (cause) {
      setError(!navigator.onLine ? "You're offline. Check your connection and try again." : cause instanceof Error ? cause.message : 'Your profile could not be loaded.');
    } finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [userId]);

  const handlePhoto = async (file: File | null) => {
    if (!file) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await uploadProfilePhoto(file);
      setPhotoUrl(await fetchProfilePhoto());
      setDetails(current => current ? { ...current, hasPhoto: true } : current);
      setMessage('Profile photo saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your profile photo could not be saved.');
    } finally { setBusy(false); }
  };

  const chooseNativePhoto = async (source: 'gallery' | 'camera') => {
    setPhotoMenuOpen(false);
    const file = await pickProfilePhoto(source);
    if (file) await handlePhoto(file);
    else { setError(''); setMessage(''); }
  };
  const nativePhotoPicker = Capacitor.getPlatform() !== 'web';

  const handleLocationToggle = async (enabled: boolean) => {
    setError(''); setMessage('');
    if (!enabled) { setLocationPermission(false); setCoordinates(null); return; }
    if (await currentLocationPermission() === 'granted') {
      const position = await readLocationCoordinates();
      if (position) { setCoordinates(position); setLocationPermission(true); setMessage('Location enabled. Your public profile shows only your city or area.'); return; }
    }
    const position = await requestLocationCoordinates();
    if (position) { setCoordinates(position); setLocationPermission(true); setMessage('Location enabled. Your public profile shows only your city or area.'); }
    else setError('Location access was not granted. Your precise location is not stored.');
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const cleanName = displayName.trim();
      if (cleanName && cleanName !== (details?.displayName ?? fallbackName)) {
        const { error: nameError } = await supabase.from('profiles').update({ display_name: cleanName }).eq('id', userId).select('id').maybeSingle();
        if (nameError) throw new Error('Your full name could not be saved. Try again.');
      }
      const saved = await saveProfileDetails({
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
      });
      setDetails(saved);
      setMessage('Profile saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your profile could not be saved. Try again.');
    } finally { setBusy(false); }
  };

  const initials = (displayName || fallbackName || 'P').slice(0, 2).toUpperCase();

  return <section className="settings-detail-card profile-editor">
    {loading ? <p className="profile-editor-loading" role="status">Loading your profile…</p> : <form className="product-workspace-form profile-editor-form" onSubmit={event => void save(event)}>
      <div className="profile-editor-avatar-row">
        <span className="profile-editor-avatar" aria-hidden="true">{photoUrl ? <img src={photoUrl} alt="" loading="lazy"/> : initials}</span>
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
      <div className="profile-editor-field"><label htmlFor="profile-display-name">Full name</label><input id="profile-display-name" type="text" autoComplete="name" maxLength={80} required value={displayName} disabled={busy} onChange={event => setDisplayName(event.target.value)}/></div>
      <div className="profile-editor-field"><label htmlFor="profile-username">Username or handle (optional)</label><input id="profile-username" type="text" autoComplete="username" minLength={3} maxLength={30} pattern="[a-zA-Z0-9_]{3,30}" value={username} disabled={busy} onChange={event => setUsername(event.target.value)} placeholder="letters, numbers or underscores"/></div>
      <div className="profile-editor-field"><label htmlFor="profile-bio">Bio / About (optional)</label><textarea id="profile-bio" maxLength={300} rows={3} value={bio} disabled={busy} onChange={event => setBio(event.target.value)} placeholder="A short introduction"/></div>
      <div className="profile-editor-field"><label htmlFor="profile-school">School attended (optional)</label><input id="profile-school" type="text" maxLength={160} value={schoolAttended} disabled={busy} onChange={event => setSchoolAttended(event.target.value)} placeholder="Secondary school, college or university"/></div>
      <div className="profile-editor-field"><label htmlFor="profile-relationship">Relationship status</label><select id="profile-relationship" value={relationshipStatus} disabled={busy} onChange={event => setRelationshipStatus(event.target.value)}><option value="">Choose an option</option>{relationshipOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
      <div className="profile-editor-field"><label htmlFor="profile-city">City / Area</label><input id="profile-city" type="text" maxLength={80} value={city} disabled={busy} onChange={event => setCity(event.target.value)} placeholder="e.g. Ikeja"/></div>
      <div className="profile-editor-field"><label htmlFor="profile-state">State</label><input id="profile-state" type="text" maxLength={60} value={stateName} disabled={busy} onChange={event => setStateName(event.target.value)} placeholder="e.g. Lagos"/></div>
      <div className="profile-editor-field"><label htmlFor="profile-country">Country</label><input id="profile-country" type="text" maxLength={80} required value={country} disabled={busy} onChange={event => setCountry(event.target.value)}/></div>
      <div className="preference-row profile-location-row">
        <span><b>Allow Project Signal to use your location</b><small>Coordinates stay private. Your public profile shows city or area only.</small></span>
        <SettingsToggle checked={locationPermission} disabled={busy} label="Allow Project Signal to use your location" onChange={next => void handleLocationToggle(next)}/>
      </div>
      <fieldset className="profile-visibility"><legend>Who can see these details?</legend>{visibilityFields.map(field => <div className="profile-visibility-row" key={field.key}><label htmlFor={`profile-visibility-${field.key}`}>{field.label}</label><select id={`profile-visibility-${field.key}`} value={visibility[field.key] ?? 'public'} disabled={busy} onChange={event => setVisibility(current => ({ ...current, [field.key]: event.target.value as ProfileVisibility }))}>{visibilityOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>)}</fieldset>
      {error && <p className="profile-editor-feedback error" role="alert">{error}</p>}
      {message && <p className="profile-editor-feedback success" role="status">{message}</p>}
      <button type="submit" className="primary-button profile-editor-save" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
    </form>}
  </section>;
}
