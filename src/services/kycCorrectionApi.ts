import { supabase } from '../lib/supabase';

export type KycCorrectionDocumentType = 'portrait' | 'nin_evidence' | 'state_evidence' | 'business_evidence' | 'work_sample';
export type KycCorrectionDocument = {
  id: string;
  document_type: KycCorrectionDocumentType;
  uploaded_at: string | null;
  status: 'pending' | 'accepted' | 'flagged';
  reviewer_note: string | null;
};
export type KycSubmissionResponse = {
  submission: {
    id: string;
    status: string;
    submission_version: number;
    reviewed_at: string | null;
    review_note: string | null;
    resubmission_fields: KycCorrectionDocumentType[];
  };
  documents: KycCorrectionDocument[];
};
export type KycCorrectionResult = {
  status: 'pending' | 'resubmission_requested';
  submission_version: number;
  remaining_fields: KycCorrectionDocumentType[];
};

function client() {
  if (!supabase) throw new Error('Verification services are unavailable. Try again.');
  return supabase;
}

export async function getKycSubmission(): Promise<KycSubmissionResponse | null> {
  const { data, error } = await client().rpc('kyc_get_submission');
  if (error || !data || typeof data !== 'object') {
    if (!data && !error) return null;
    throw new Error("We couldn't load your documents. Try again.");
  }
  const value = data as Partial<KycSubmissionResponse>;
  if (!value.submission || !Array.isArray(value.documents)) {
    throw new Error("We couldn't load your documents. Try again.");
  }
  return value as KycSubmissionResponse;
}

export async function uploadKycCorrection(
  submissionId: string,
  documentType: KycCorrectionDocumentType,
  file: File,
): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 4194304) {
    throw new Error('Choose a JPEG, PNG or WebP photo up to 4 MB.');
  }
  const api = client();
  const { data, error: userError } = await api.auth.getUser();
  if (userError || !data.user?.id) throw new Error('Your sign-in has ended. Sign in again.');
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp';
  const path = `${data.user.id}/${submissionId}/${documentType}/${crypto.randomUUID()}.${extension}`;
  const { error } = await api.storage.from('kyc-documents').upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) throw new Error("Couldn't upload this photo. Check your connection and try again.");
  return path;
}

export async function submitKycCorrection(
  submissionId: string,
  documentType: KycCorrectionDocumentType,
  storagePath: string,
): Promise<KycCorrectionResult> {
  const { data, error } = await client().rpc('kyc_submit_correction', {
    submission_id: submissionId,
    document_type: documentType,
    storage_path: storagePath,
  });
  if (error || !data || typeof data !== 'object') {
    throw new Error("Couldn't submit your correction. Try again.");
  }
  return data as KycCorrectionResult;
}
