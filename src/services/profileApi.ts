import { feedback } from '../lib/feedback';
import { supabase } from '../lib/supabase';
import { uploadAppPhoto } from './messagingApi';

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

async function profileAction<T>(payload: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Online services are unavailable. Please try again later.');
  const { data, error } = await supabase.functions.invoke('product-api', { body: payload, timeout: 20000 });
  if (error) {
    if (error.context instanceof Response) {
      try {
        const body = await error.context.clone().json();
        if (typeof body?.error === 'string') throw new Error(body.error);
      } catch (cause) { if (cause instanceof Error && cause.name !== 'SyntaxError') throw cause; }
    }
    throw new Error('Your profile could not be updated. Check your connection and try again.');
  }
  if (data?.error) throw new Error(String(data.error));
  if (!data || typeof data !== 'object' || !Object.prototype.hasOwnProperty.call(data, 'data')) {
    throw new Error('Your profile could not be confirmed. Please try again.');
  }
  return data as T;
}

export async function fetchProfileDetails(): Promise<ProfileDetails> {
  const result = await profileAction<{ data: ProfileDetails }>({ action: 'get_profile_details' });
  return normalizeProfileDetails(result.data);
}

export async function saveProfileDetails(payload: {
  username: string | null; bio: string | null; schoolAttended: string | null;
  relationshipStatus: RelationshipStatus | null; city: string | null;
  stateName: string | null; country: string; visibility: Record<string, ProfileVisibility>;
  locationPermission: boolean; latitude: number | null; longitude: number | null;
}, fallbackEarlySupporter = false): Promise<ProfileDetails> {
  const result = await profileAction<{ data: ProfileDetails }>({ action: 'save_profile_details', ...payload });
  feedback('success');
  return normalizeProfileDetails(result.data, fallbackEarlySupporter);
}

export async function uploadProfilePhoto(file: File): Promise<void> {
  if (!supabase) throw new Error('Online services are unavailable.');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 2097152) {
    throw new Error('Choose a JPEG, PNG or WebP photo up to 2 MB.');
  }
  const photoId = await uploadAppPhoto(file, { purpose: 'profile' });
  await profileAction<{ data: { saved: boolean } }>({ action: 'save_profile_photo', photoId });
  feedback('success');
}

export async function fetchProfilePhoto(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.functions.invoke('product-api', { body: { action: 'get_profile_photo' }, timeout: 20000 });
  if (error || data?.error) return null;
  return typeof data?.data?.url === 'string' ? data.data.url : null;
}
