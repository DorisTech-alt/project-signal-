import { feedback } from '../lib/feedback';
import { supabase } from '../lib/supabase';

export const PROFILE_SAVE_ERROR = "Couldn't save your changes. Try again.";
const PHOTO_TYPE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export type ProfileVisibility = 'public' | 'community' | 'only_me';
export type RelationshipStatus = 'single' | 'in_a_relationship' | 'engaged' | 'married' | 'prefer_not_to_say';
export type ProfileDetails = {
  userId: string;
  displayName: string | null;
  username: string | null;
  bio: string | null;
  schoolAttended: string | null;
  relationshipStatus: RelationshipStatus | null;
  city: string | null;
  stateName: string | null;
  country: string;
  visibility: Record<string, ProfileVisibility>;
  locationPermission: boolean;
  hasPhoto: boolean;
  earlySupporter: boolean;
};

function normalizeProfileDetails(value: unknown, fallbackEarlySupporter = false): ProfileDetails {
  const raw = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Partial<ProfileDetails>
    : {};
  const earlySupporter = typeof raw.earlySupporter === 'boolean'
    ? raw.earlySupporter === true
    : fallbackEarlySupporter === true;
  return { ...(raw as ProfileDetails), earlySupporter };
}

async function profileAction<T>(payload: Record<string, unknown>, actionError = 'Your profile could not be updated. Check your connection and try again.'): Promise<T> {
  if (!supabase) throw new Error('Online services are unavailable. Please try again later.');
  const { data, error } = await supabase.functions.invoke('product-api', { body: payload, timeout: 20000 });
  if (error) {
    // Surface one honest, friendly message instead of the raw backend error.
    throw new Error(actionError);
  }
  if (data?.error) throw new Error(actionError);
  if (!data || typeof data !== 'object' || !Object.prototype.hasOwnProperty.call(data, 'data')) {
    throw new Error('Your profile could not be confirmed. Please try again.');
  }
  return data as T;
}

export async function fetchProfileDetails(): Promise<ProfileDetails> {
  const result = await profileAction<{ data: ProfileDetails }>({ action: 'get_profile_details' }, 'Your profile could not be loaded. Try again.');
  return normalizeProfileDetails(result.data);
}

export async function saveProfileDetails(payload: {
  displayName: string | null;
  username: string | null; bio: string | null; schoolAttended: string | null;
  relationshipStatus: RelationshipStatus | null; city: string | null;
  stateName: string | null; country: string; visibility: Record<string, ProfileVisibility>;
  locationPermission: boolean; latitude: number | null; longitude: number | null;
}, fallbackEarlySupporter = false): Promise<ProfileDetails> {
  const result = await profileAction<{ data: ProfileDetails }>({ action: 'save_profile_details', ...payload }, PROFILE_SAVE_ERROR);
  feedback('success');
  return normalizeProfileDetails(result.data, fallbackEarlySupporter);
}

export async function uploadProfilePhoto(file: File, userId: string): Promise<void> {
  if (!supabase) throw new Error('Online services are unavailable.');
  const extension = PHOTO_TYPE_EXTENSIONS[file.type];
  if (!extension || file.size < 1 || file.size > 2097152) {
    throw new Error('Choose a JPEG, PNG or WebP photo up to 2 MB.');
  }
  try {
    // Upload straight into the caller's private folder; the server then binds the
    // object path to the profile after confirming ownership.
    const objectPath = `${userId}/${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage
      .from('profile-photos')
      .upload(objectPath, file, { contentType: file.type, upsert: false });
    if (error) throw new Error(PROFILE_SAVE_ERROR);
    await profileAction<{ data: { saved: boolean } }>({ action: 'save_profile_avatar', avatarPath: objectPath }, PROFILE_SAVE_ERROR);
    feedback('success');
  } catch (cause) {
    // Keep one honest save error instead of raw storage or backend text.
    if (cause instanceof Error && cause.message === PROFILE_SAVE_ERROR) throw cause;
    throw new Error(PROFILE_SAVE_ERROR);
  }
}

export async function fetchProfilePhoto(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.functions.invoke('product-api', { body: { action: 'get_profile_photo' }, timeout: 20000 });
  if (error || data?.error) return null;
  return typeof data?.data?.url === 'string' ? data.data.url : null;
}