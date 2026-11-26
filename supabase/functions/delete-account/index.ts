import { getServiceClient } from '../_shared/supabase.ts';
import { handleDeleteAccount } from './handler.ts';

Deno.serve((request) => handleDeleteAccount(request, { supabase: getServiceClient() }));
