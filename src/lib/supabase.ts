import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type AppUser = {
  id: string;
  email: string;
  full_name: string;
  role: 'admin' | 'assessor';
  created_at: string;
};

export type InvoiceStatus = 'pending_review' | 'in_review' | 'completed' | 'near_deadline' | 'overdue';
export type InvoiceWorkflowStage = 'received' | 'sent_to_assessor' | 'sent_to_branch' | 'branch_received' | 'completed';

export type Invoice = {
  id: string;
  invoice_number: string;
  medical_center: string;
  category: 'contract_party' | 'non_contract_party' | 'domain';
  doc_type: 'hospital' | 'paramedical' | null;
  sub_category: 'contract_party' | 'non_contract_party' | 'hozeh' | null;
  center_type: string | null;
  received_date: string;
  sent_to_assessor_date: string | null;
  invoice_amount: number;
  assessed_amount: number | null;
  deadline_date: string;
  status: InvoiceStatus;
  workflow_stage: InvoiceWorkflowStage;
  branch_received_at: string | null;
  branch_confirmed_by: string | null;
  manual_status: boolean | null;
  number_prefix: 'M' | 'A' | null;
  assessment_deadline_days: number | null;
  notes: string;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type InvoiceReturnedExpense = {
  id: string;
  invoice_id: string;
  patient_name: string;
  national_id: string;
  reason: string;
  document_path: string;
  document_name: string;
  mime_type: string;
  size_bytes: number;
  created_by: string;
  created_at: string;
  manager_approved: boolean;
  approved_by: string | null;
  approved_at: string | null;
};

export type InvoicePatient = {
  id: string;
  invoice_id: string;
  full_name: string;
  national_id: string;
  amount: number;
};

export type DeadlineSetting = {
  id: string;
  category: string;
  days: number;
  updated_at: string;
};

export type InvoiceDocument = {
  id: string;
  invoice_id: string;
  file_name: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
};
