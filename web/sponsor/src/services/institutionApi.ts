import { supabase } from '../lib/supabase';

export type Institution = {
  id: string;
  name: string;
  institution_type: 'university' | 'polytechnic';
  ownership: 'federal' | 'state' | 'private';
  state_name: string | null;
  city: string | null;
};

export async function fetchInstitutions(): Promise<Institution[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('institutions')
    .select('id,name,institution_type,ownership,state_name,city')
    .eq('approval_status', 'approved')
    .eq('status', 'active')
    .order('name')
    .limit(1000);
  if (error) throw new Error('The institution directory could not be loaded.');
  return (data ?? []) as Institution[];
}
