import type { User } from '@supabase/supabase-js';
import { companies, jobs as sampleJobs, type Job } from './data';
import { supabase } from './supabase';

export function friendlyError(cause: unknown, fallback: string): string {
  let message = '';
  let code = '';
  if (cause instanceof Error) {
    message = cause.message;
  } else if (typeof cause === 'object' && cause !== null) {
    if ('message' in cause && typeof cause.message === 'string') message = cause.message;
    if ('code' in cause && typeof cause.code === 'string') code = cause.code;
  }
  const normalized = message.toLowerCase();

  if (code === 'invalid_credentials' || normalized.includes('invalid login credentials')) {
    return 'Email or password is incorrect.';
  }
  if (code === 'email_not_confirmed' || normalized.includes('email not confirmed')) {
    return 'Please confirm your email before signing in.';
  }
  if (code === 'user_already_exists' || normalized.includes('user already registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code === '42501' || normalized.includes('row-level security') || normalized.includes('permission denied')) {
    return 'You do not have permission to complete that action.';
  }
  if (code.startsWith('PGRST') || code === '42P01' || normalized.includes('relation') && normalized.includes('does not exist')) {
    return 'Supabase is missing required database setup. Ask the project administrator to apply the schema.';
  }
  if (normalized.includes('bucket not found') || normalized.includes('resumes')) {
    return 'Resume storage is not configured. Please contact the site administrator.';
  }
  if (normalized.includes('failed to fetch') || normalized.includes('network') || normalized.includes('timeout')) {
    return 'Could not reach the service. Check your connection and try again.';
  }
  if (normalized.includes('supabase is only partly configured')) return message;
  if (code === '23505' || normalized.includes('duplicate key')) {
    return 'This record already exists.';
  }

  const safeMessages = [
    'choose a pdf resume.',
    'resume must be 5 mb or smaller.',
    'this role is not available in the database yet.',
    'you have already applied to this role.',
    'maximum salary must be greater than or equal to minimum salary.',
    'only recruiter accounts can publish jobs.',
  ];
  if (safeMessages.includes(normalized)) return message;
  return fallback;
}

export type AppProfile = {
  id: string;
  name: string;
  email: string;
  role: 'candidate' | 'recruiter' | 'admin';
};

type RelatedCompany = {
  company_name: string;
  industry: string;
  location: string;
};

type DatabaseJob = {
  id: string;
  legacy_id: number | null;
  job_title: string;
  description: string;
  required_skills: string[];
  salary_min: number | null;
  salary_max: number | null;
  location: string;
  employment_type: string;
  work_mode: string;
  experience_level: string;
  created_at: string;
  companies: RelatedCompany | RelatedCompany[] | null;
};

export function profileFromUser(user: User, row?: Partial<AppProfile> | null): AppProfile {
  const metadataName = typeof user.user_metadata.name === 'string' ? user.user_metadata.name : '';
  const metadataRole = user.user_metadata.role;
  const role = row?.role ?? (metadataRole === 'recruiter' ? 'recruiter' : 'candidate');
  return {
    id: user.id,
    name: row?.name || metadataName || user.email || 'Nexora user',
    email: row?.email || user.email || '',
    role,
  };
}

function companyOf(job: DatabaseJob): RelatedCompany | null {
  return Array.isArray(job.companies) ? job.companies[0] ?? null : job.companies;
}

export function toAppJob(row: DatabaseJob): Job {
  const company = companyOf(row);
  const fallback = sampleJobs.find((job) => job.id === row.legacy_id);
  const formatSalary = () => {
    if (fallback) return fallback.salary;
    if (row.salary_min == null && row.salary_max == null) return 'Salary not listed';
    const min = row.salary_min == null ? '' : `$${Math.round(row.salary_min / 1000)}k`;
    const max = row.salary_max == null ? '' : `$${Math.round(row.salary_max / 1000)}k`;
    return min && max ? `${min} – ${max}` : min || max;
  };
  const name = company?.company_name ?? fallback?.company ?? 'Company';
  const companyInfo = companies.find((item) => item.name === name);

  return {
    id: row.legacy_id ?? 0,
    dbId: row.id,
    routeId: row.legacy_id == null ? row.id : undefined,
    title: row.job_title,
    company: name,
    industry: company?.industry ?? fallback?.industry ?? 'Other',
    location: row.location,
    mode: row.work_mode,
    type: row.employment_type,
    salary: formatSalary(),
    level: row.experience_level,
    skills: row.required_skills ?? [],
    logo: companyInfo?.logo ?? name.charAt(0).toUpperCase(),
    color: companyInfo?.color ?? '#605bdb',
    posted: fallback?.posted ?? new Date(row.created_at).toLocaleDateString(),
    featured: fallback?.featured,
    description: row.description,
  };
}

export async function fetchProfile(user: User): Promise<AppProfile> {
  if (!supabase) return profileFromUser(user);
  const { data, error } = await supabase
    .from('users')
    .select('id,name,email,role')
    .eq('id', user.id)
    .maybeSingle();
  if (error) throw error;
  return profileFromUser(user, data as Partial<AppProfile> | null);
}

export async function fetchJobs(): Promise<Job[]> {
  if (!supabase) return sampleJobs;
  const { data, error } = await supabase
    .from('jobs')
    .select('id,legacy_id,job_title,description,required_skills,salary_min,salary_max,location,employment_type,work_mode,experience_level,created_at,companies(company_name,industry,location)')
    .eq('status', 'active')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as DatabaseJob[]).map(toAppJob);
}

export type AppCompany = {
  id: string;
  name: string;
  industry: string;
  location: string;
  description: string;
  open: number;
  employees: number;
  logo: string;
  color: string;
};

export async function fetchCompanies(): Promise<AppCompany[]> {
  if (!supabase) {
    return companies.map((company, index) => ({
      id: company.name,
      ...company,
      employees: company.employees,
      logo: company.logo,
      color: company.color,
    }));
  }
  const { data, error } = await supabase
    .from('companies')
    .select('id,company_name,industry,location,description,jobs(count)')
    .order('company_name');
  if (error) throw error;
  return (data ?? []).map((row: any) => {
    const preview = companies.find((company) => company.name === row.company_name);
    return {
      id: row.id,
      name: row.company_name,
      industry: row.industry,
      location: row.location,
      description: row.description,
      open: row.jobs?.[0]?.count ?? 0,
      employees: preview?.employees ?? 0,
      logo: preview?.logo ?? row.company_name.charAt(0).toUpperCase(),
      color: preview?.color ?? '#605bdb',
    };
  });
}

export async function fetchJob(id: string | number): Promise<Job | null> {
  const rows = await fetchJobs();
  return rows.find((job) => String(job.id) === String(id) || job.routeId === String(id) || job.dbId === String(id)) ?? null;
}

export async function fetchSavedJobs(userId: string): Promise<Array<string | number>> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('saved_jobs')
    .select('job_id,jobs(legacy_id)')
    .eq('candidate_id', await candidateId(userId));
  if (error) throw error;
  return (data ?? []).map((row: any) => row.jobs?.legacy_id ?? row.job_id);
}

async function candidateId(userId: string): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('candidates')
    .select('id')
    .eq('user_id', userId)
    .single();
  if (error) throw error;
  return data.id;
}

export async function toggleSavedJob(userId: string, job: Job): Promise<Array<string | number>> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const id = job.dbId ?? (typeof job.id === 'string' ? job.id : null);
  if (!id) throw new Error('This preview role is not available in the database yet.');
  const ownerId = await candidateId(userId);
  const { data: existing, error: lookupError } = await supabase
    .from('saved_jobs')
    .select('id')
    .eq('candidate_id', ownerId)
    .eq('job_id', id)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) {
    const { error } = await supabase.from('saved_jobs').delete().eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('saved_jobs').insert({ candidate_id: ownerId, job_id: id });
    if (error) throw error;
  }
  return fetchSavedJobs(userId);
}

export async function fetchApplications(userId: string): Promise<any[]> {
  if (!supabase) return [];
  const id = await candidateId(userId);
  const { data, error } = await supabase
    .from('applications')
    .select('id,application_status,applied_at,cover_letter,jobs(id,legacy_id,job_title,description,required_skills,salary_min,salary_max,location,employment_type,work_mode,experience_level,created_at,companies(company_name,industry,location))')
    .eq('candidate_id', id)
    .order('applied_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row: any) => ({
    id: row.id,
    jobId: row.jobs?.legacy_id ?? row.jobs?.id,
    title: row.jobs?.job_title ?? 'Job no longer available',
    company: companyOf(row.jobs)?.company_name ?? 'Company',
    date: new Date(row.applied_at).toLocaleDateString(),
    status: row.application_status,
    cover: row.cover_letter ?? '',
  }));
}

export async function submitApplication(
  userId: string,
  job: Job,
  resume: File,
  coverLetter: string,
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (!job.dbId) throw new Error('This role is not available in the database yet.');
  if (resume.type !== 'application/pdf' || !resume.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Choose a PDF resume.');
  }
  if (resume.size > 5 * 1024 * 1024) {
    throw new Error('Resume must be 5 MB or smaller.');
  }
  const ownerId = await candidateId(userId);
  const path = `${userId}/${crypto.randomUUID()}.pdf`;
  const { error: uploadError } = await supabase.storage.from('resumes').upload(path, resume, {
    contentType: 'application/pdf',
    upsert: false,
  });
  if (uploadError) throw uploadError;
  const { error } = await supabase.from('applications').insert({
    candidate_id: ownerId,
    job_id: job.dbId,
    resume_url: path,
    cover_letter: coverLetter,
  });
  if (error) {
    const { error: cleanupError } = await supabase.storage.from('resumes').remove([path]);
    if (cleanupError) throw new Error(`${error.message}; resume cleanup also failed: ${cleanupError.message}`);
    throw error;
  }
}

export async function fetchRecruiterJobs(userId: string): Promise<Job[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('jobs')
    .select('id,legacy_id,job_title,description,required_skills,salary_min,salary_max,location,employment_type,work_mode,experience_level,created_at,companies(company_name,industry,location)')
    .eq('companies.recruiter_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const ownRows = (data ?? []) as DatabaseJob[];
  return ownRows.map(toAppJob);
}

export async function countRecruiterApplications(): Promise<number> {
  if (!supabase) return 0;
  const { count, error } = await supabase
    .from('applications')
    .select('id', { count: 'exact', head: true });
  if (error) throw error;
  return count ?? 0;
}

export async function fetchRecruiterApplicationCounts(): Promise<Record<string, number>> {
  if (!supabase) return {};
  const { data, error } = await supabase.from('applications').select('job_id');
  if (error) throw error;
  return (data ?? []).reduce((counts: Record<string, number>, row: { job_id: string }) => {
    counts[row.job_id] = (counts[row.job_id] ?? 0) + 1;
    return counts;
  }, {});
}

export async function publishJob(
  userId: string,
  values: {
    title: string;
    company: string;
    industry: string;
    description: string;
    location: string;
    mode: string;
    minSalary: number | null;
    maxSalary: number | null;
    skills: string[];
  },
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('id')
    .eq('recruiter_id', userId)
    .eq('company_name', values.company)
    .limit(1)
    .maybeSingle();
  if (companyError) throw companyError;
  let companyId = company?.id;
  if (!companyId) {
    const { data, error } = await supabase
      .from('companies')
      .insert({
        recruiter_id: userId,
        company_name: values.company,
        email: '',
        location: values.location,
        industry: values.industry,
      })
      .select('id')
      .single();
    if (error) throw error;
    companyId = data.id;
  } else {
    const { error } = await supabase
      .from('companies')
      .update({ location: values.location, industry: values.industry })
      .eq('id', companyId);
    if (error) throw error;
  }
  const { error } = await supabase.from('jobs').insert({
    company_id: companyId,
    job_title: values.title,
    description: values.description,
    required_skills: values.skills,
    salary_min: values.minSalary,
    salary_max: values.maxSalary,
    location: values.location,
    employment_type: 'Full-time',
    work_mode: values.mode,
    experience_level: 'Mid',
    status: 'active',
  });
  if (error) throw error;
}

export async function currentUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  return data.user?.id ?? null;
}
