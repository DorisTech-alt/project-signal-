import { supabase } from '../lib/supabase';
import { productAction } from './productApi';

export type StudentVerificationDocument = {
  id: string;
  kind: 'student_id' | 'school_evidence' | 'portrait';
  received_at: string | null;
  purged_at: string | null;
};

export type StudentVerification = {
  id: string;
  date_of_birth: string | null;
  course: string;
  academic_level: 'certificate' | 'diploma' | 'undergraduate' | 'postgraduate' | 'other';
  campus_name: string | null;
  guardian_consent_at: string | null;
  status: string;
  decision_reason: string | null;
  retain_until: string;
  documents: StudentVerificationDocument[];
};

export async function studentVerificationAction<T>(body: Record<string, unknown>): Promise<T> {
  const result = await productAction<{ data: T }>({ ...body });
  return result.data;
}

export async function uploadStudentVerificationImage(applicationId: string, kind: string, file: File) {
  if (!supabase) throw new Error('Account services are unavailable.');
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size < 1 || file.size > 4194304) {
    throw new Error('Choose a JPEG, PNG or WebP photo up to 4 MB.');
  }
  const prepared = await studentVerificationAction<{ documentId: string; path: string; token: string }>({
    action: 'reserve_student_verification_document',
    applicationId,
    kind,
    mimeType: file.type,
    size: file.size,
  });
  const { error } = await supabase.storage
    .from('verification-private')
    .uploadToSignedUrl(prepared.path, prepared.token, file, { contentType: file.type, upsert: false });
  if (error) throw new Error('The private upload failed. Check your connection and try again.');
  await studentVerificationAction({ action: 'complete_student_verification_document', documentId: prepared.documentId });
}
