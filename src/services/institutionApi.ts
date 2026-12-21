import { supabase } from '../lib/supabase';

export type Institution = {
  id: string;
  name: string;
  institution_type: 'university' | 'polytechnic';
  ownership: 'federal' | 'state' | 'private';
};

export async function fetchInstitutions(): Promise<Institution[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('institutions')
    .select('id,name,institution_type,ownership')
    .eq('approval_status', 'approved')
    .order('name')
    .limit(1000);
  if (error) throw new Error('The institution directory could not be loaded.');
  return (data ?? []) as Institution[];
}
