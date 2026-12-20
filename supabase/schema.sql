-- Run in the Supabase SQL editor. Auth passwords remain managed by Supabase Auth.
create extension if not exists pgcrypto;
create type public.app_role as enum ('candidate','recruiter','admin');
create type public.job_status as enum ('draft','active','closed');
create type public.application_status as enum ('applied','shortlisted','interview','selected','rejected');

create table public.users (
 id uuid primary key references auth.users(id) on delete cascade,
 name text not null default '', email text not null unique,
 role public.app_role not null default 'candidate', created_at timestamptz not null default now()
);
create table public.candidates (
 id uuid primary key default gen_random_uuid(), user_id uuid not null unique references public.users(id) on delete cascade,
 first_name text not null default '', last_name text not null default '', phone text,
 skills text[] not null default '{}', education jsonb not null default '{}'::jsonb,
 experience jsonb not null default '{}'::jsonb, resume_url text, created_at timestamptz not null default now()
);
create table public.companies (
 id uuid primary key default gen_random_uuid(), recruiter_id uuid not null references public.users(id) on delete cascade,
 company_name text not null, email text not null, location text not null default '', industry text not null default '',
 description text not null default '', website text, employee_count integer, founded_year integer, created_at timestamptz not null default now()
);
create table public.jobs (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 job_title text not null, description text not null, required_skills text[] not null default '{}',
 salary_min integer, salary_max integer, location text not null default '', employment_type text not null default 'Full-time',
 work_mode text not null default 'Hybrid', experience_level text not null default 'Mid', deadline date,
 status public.job_status not null default 'draft', created_at timestamptz not null default now(),
 constraint salary_range_valid check (salary_min is null or salary_max is null or salary_max >= salary_min)
);
create table public.applications (
 id uuid primary key default gen_random_uuid(), candidate_id uuid not null references public.candidates(id) on delete cascade,
 job_id uuid not null references public.jobs(id) on delete cascade, resume_url text,
 application_status public.application_status not null default 'applied', applied_at timestamptz not null default now(),
 cover_letter text, unique(candidate_id,job_id)
);
create table public.saved_jobs (
 id uuid primary key default gen_random_uuid(), candidate_id uuid not null references public.candidates(id) on delete cascade,
 job_id uuid not null references public.jobs(id) on delete cascade, created_at timestamptz not null default now(),
 unique(candidate_id,job_id)
);

create or replace function public.current_role() returns public.app_role language sql stable security definer set search_path=public
as $$ select role from public.users where id=auth.uid() $$;
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public
as $$ begin
 insert into public.users(id,name,email,role) values(new.id,coalesce(new.raw_user_meta_data->>'name',''),new.email,
 case when new.raw_user_meta_data->>'role'='recruiter' then 'recruiter'::public.app_role else 'candidate'::public.app_role end);
 if coalesce(new.raw_user_meta_data->>'role','candidate') <> 'recruiter' then
 insert into public.candidates(user_id,first_name,last_name) values(new.id,coalesce(new.raw_user_meta_data->>'first_name',''),coalesce(new.raw_user_meta_data->>'last_name',''));
 end if;
 return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

alter table public.users enable row level security; alter table public.candidates enable row level security;
alter table public.companies enable row level security; alter table public.jobs enable row level security;
alter table public.applications enable row level security; alter table public.saved_jobs enable row level security;
create policy "User reads own account" on public.users for select to authenticated using(id=auth.uid() or public.current_role()='admin');
create policy "Admins manage users" on public.users for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
create policy "Candidate reads own profile" on public.candidates for select to authenticated using(user_id=auth.uid() or public.current_role()='admin');
create policy "Candidate updates own profile" on public.candidates for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy "Candidate creates own profile" on public.candidates for insert to authenticated with check(user_id=auth.uid());
create policy "Admins manage candidates" on public.candidates for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
create policy "Companies are visible" on public.companies for select using(true);
create policy "Recruiter manages own company" on public.companies for all to authenticated using(recruiter_id=auth.uid() or public.current_role()='admin') with check(recruiter_id=auth.uid() or public.current_role()='admin');
create policy "Active jobs are visible" on public.jobs for select using(status='active' or exists(select 1 from public.companies c where c.id=company_id and c.recruiter_id=auth.uid()) or public.current_role()='admin');
create policy "Recruiters manage own jobs" on public.jobs for all to authenticated using(exists(select 1 from public.companies c where c.id=company_id and c.recruiter_id=auth.uid()) or public.current_role()='admin') with check(exists(select 1 from public.companies c where c.id=company_id and c.recruiter_id=auth.uid()) or public.current_role()='admin');
create policy "Candidate sees own applications" on public.applications for select to authenticated using(exists(select 1 from public.candidates c where c.id=candidate_id and c.user_id=auth.uid()) or exists(select 1 from public.jobs j join public.companies co on co.id=j.company_id where j.id=job_id and co.recruiter_id=auth.uid()) or public.current_role()='admin');
create policy "Candidate creates own application" on public.applications for insert to authenticated with check(exists(select 1 from public.candidates c where c.id=candidate_id and c.user_id=auth.uid()));
create policy "Recruiter updates own applications" on public.applications for update to authenticated using(exists(select 1 from public.jobs j join public.companies co on co.id=j.company_id where j.id=job_id and co.recruiter_id=auth.uid()) or public.current_role()='admin') with check(exists(select 1 from public.jobs j join public.companies co on co.id=j.company_id where j.id=job_id and co.recruiter_id=auth.uid()) or public.current_role()='admin');
create policy "Admins manage applications" on public.applications for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
create policy "Candidate manages own saved jobs" on public.saved_jobs for all to authenticated using(exists(select 1 from public.candidates c where c.id=candidate_id and c.user_id=auth.uid()) or public.current_role()='admin') with check(exists(select 1 from public.candidates c where c.id=candidate_id and c.user_id=auth.uid()) or public.current_role()='admin');

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('resumes','resumes',false,5242880,array['application/pdf']) on conflict(id) do nothing;
create policy "Candidates upload their resume" on storage.objects for insert to authenticated with check(bucket_id='resumes' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Owner and related recruiters can read resumes" on storage.objects for select to authenticated using(bucket_id='resumes' and ((storage.foldername(name))[1]=auth.uid()::text or public.current_role()='admin' or exists(select 1 from public.candidates ca join public.applications a on a.candidate_id=ca.id join public.jobs j on j.id=a.job_id join public.companies co on co.id=j.company_id where ca.user_id::text=(storage.foldername(name))[1] and co.recruiter_id=auth.uid())));
create policy "Candidates update their resume" on storage.objects for update to authenticated using(bucket_id='resumes' and (storage.foldername(name))[1]=auth.uid()::text) with check(bucket_id='resumes' and (storage.foldername(name))[1]=auth.uid()::text);

-- Sample listings are also bundled in src/data.ts for instant preview without credentials.
