-- Run in the Supabase SQL editor. Auth passwords remain managed by Supabase Auth.
create extension if not exists pgcrypto;
do $$ begin create type public.app_role as enum ('candidate','recruiter','admin'); exception when duplicate_object then null; end $$;
do $$ begin create type public.job_status as enum ('draft','active','closed'); exception when duplicate_object then null; end $$;
do $$ begin create type public.application_status as enum ('applied','shortlisted','interview','selected','rejected'); exception when duplicate_object then null; end $$;

create table if not exists public.users (
 id uuid primary key references auth.users(id) on delete cascade,
 name text not null default '', email text not null unique,
 role public.app_role not null default 'candidate', created_at timestamptz not null default now()
);
create table if not exists public.candidates (
 id uuid primary key default gen_random_uuid(), user_id uuid not null unique references public.users(id) on delete cascade,
 first_name text not null default '', last_name text not null default '', phone text,
 skills text[] not null default '{}', education jsonb not null default '{}'::jsonb,
 experience jsonb not null default '{}'::jsonb, resume_url text, created_at timestamptz not null default now()
);
create table if not exists public.companies (
 id uuid primary key default gen_random_uuid(), recruiter_id uuid references public.users(id) on delete cascade,
 company_name text not null, email text not null, location text not null default '', industry text not null default '',
 description text not null default '', website text, employee_count integer, founded_year integer, created_at timestamptz not null default now()
);
create table if not exists public.jobs (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 job_title text not null, description text not null, required_skills text[] not null default '{}',
 salary_min integer, salary_max integer, location text not null default '', employment_type text not null default 'Full-time',
 work_mode text not null default 'Hybrid', experience_level text not null default 'Mid', deadline date,
 status public.job_status not null default 'draft', created_at timestamptz not null default now(), legacy_id integer unique,
 constraint salary_range_valid check (salary_min is null or salary_max is null or salary_max >= salary_min)
);
alter table public.jobs add column if not exists legacy_id integer;
create unique index if not exists jobs_legacy_id_unique on public.jobs(legacy_id) where legacy_id is not null;
create index if not exists jobs_public_status_created_at_idx on public.jobs(status,created_at desc);
create index if not exists jobs_company_id_idx on public.jobs(company_id);
alter table public.companies alter column recruiter_id drop not null;
create unique index if not exists companies_seed_name_unique on public.companies(company_name) where recruiter_id is null;
update public.companies set email='' where recruiter_id is not null;
create table if not exists public.applications (
 id uuid primary key default gen_random_uuid(), candidate_id uuid not null references public.candidates(id) on delete cascade,
 job_id uuid not null references public.jobs(id) on delete cascade, resume_url text,
 application_status public.application_status not null default 'applied', applied_at timestamptz not null default now(),
 cover_letter text, unique(candidate_id,job_id)
);
create index if not exists applications_job_id_idx on public.applications(job_id);
create table if not exists public.saved_jobs (
 id uuid primary key default gen_random_uuid(), candidate_id uuid not null references public.candidates(id) on delete cascade,
 job_id uuid not null references public.jobs(id) on delete cascade, created_at timestamptz not null default now(),
 unique(candidate_id,job_id)
);

create or replace function public.current_role() returns public.app_role language sql stable security definer set search_path=public
as $$ select role from public.users where id=auth.uid() $$;
create or replace function public.can_recruiter_read_candidate(p_candidate_id uuid) returns boolean
language sql stable security definer set search_path=public
as $$ select exists(
 select 1 from public.applications a
 join public.jobs j on j.id=a.job_id
 join public.companies co on co.id=j.company_id
 where a.candidate_id=p_candidate_id and co.recruiter_id=auth.uid()
) $$;
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public
as $$ begin
 insert into public.users(id,name,email,role) values(new.id,coalesce(new.raw_user_meta_data->>'name',''),coalesce(new.email,''),
 case when new.raw_user_meta_data->>'role'='recruiter' then 'recruiter'::public.app_role else 'candidate'::public.app_role end);
 if coalesce(new.raw_user_meta_data->>'role','candidate') <> 'recruiter' then
 insert into public.candidates(user_id,first_name,last_name) values(new.id,
 split_part(coalesce(new.raw_user_meta_data->>'name',''), ' ', 1),
 nullif(substr(coalesce(new.raw_user_meta_data->>'name',''), length(split_part(coalesce(new.raw_user_meta_data->>'name',''), ' ', 1)) + 2), ''));
 else
 insert into public.companies(recruiter_id,company_name,email,location,industry)
 select new.id, coalesce(new.raw_user_meta_data->>'company_name',''), '', coalesce(new.raw_user_meta_data->>'company_location',''), coalesce(new.raw_user_meta_data->>'industry','')
 where coalesce(new.raw_user_meta_data->>'company_name','') <> '';
 end if;
 return new; end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

alter table public.users enable row level security; alter table public.candidates enable row level security;
alter table public.companies enable row level security; alter table public.jobs enable row level security;
alter table public.applications enable row level security; alter table public.saved_jobs enable row level security;
drop policy if exists "User reads own account" on public.users;
drop policy if exists "Admins manage users" on public.users;
drop policy if exists "Candidate reads own profile" on public.candidates;
drop policy if exists "Candidate updates own profile" on public.candidates;
drop policy if exists "Candidate creates own profile" on public.candidates;
drop policy if exists "Admins manage candidates" on public.candidates;
drop policy if exists "Companies are visible" on public.companies;
drop policy if exists "Recruiter manages own company" on public.companies;
drop policy if exists "Active jobs are visible" on public.jobs;
drop policy if exists "Recruiters manage own jobs" on public.jobs;
drop policy if exists "Candidate sees own applications" on public.applications;
drop policy if exists "Candidate creates own application" on public.applications;
drop policy if exists "Recruiter updates own applications" on public.applications;
drop policy if exists "Admins manage applications" on public.applications;
drop policy if exists "Candidate manages own saved jobs" on public.saved_jobs;
create policy "User reads own account" on public.users for select to authenticated using(id=auth.uid() or public.current_role()='admin');
create policy "Admins manage users" on public.users for all to authenticated using(public.current_role()='admin') with check(public.current_role()='admin');
create policy "Candidate reads own profile" on public.candidates for select to authenticated using(user_id=auth.uid() or public.can_recruiter_read_candidate(id) or public.current_role()='admin');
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

insert into public.companies(company_name,email,location,industry,description)
select seed.company_name, seed.email, seed.location, seed.industry, seed.description
from (values
 ('Linear Labs','hello@linear.example','San Francisco, CA','Software','Building thoughtful tools for ambitious teams.'),
 ('Northstar AI','hello@northstar.example','Remote, US','AI','Building reliable AI systems for complex work.'),
 ('Luma Health','hello@luma.example','New York, NY','Healthcare','Making high quality care easier to access.'),
 ('Monument','hello@monument.example','Austin, TX','FinTech','Helping people build a confident financial future.'),
 ('Orbit Analytics','hello@orbit.example','Remote, US','Data & Analytics','Turning product data into better decisions.'),
 ('Aether Cloud','hello@aether.example','Seattle, WA','Cloud','Building platform foundations for products used by millions.'),
 ('Brightside','hello@brightside.example','Los Angeles, CA','Design','Creating accessible products with a collaborative design team.'),
 ('Greenline Energy','hello@greenline.example','Denver, CO','Clean Energy','Creating dependable software for renewable energy.')
) as seed(company_name,email,location,industry,description)
where not exists(select 1 from public.companies c where c.recruiter_id is null and c.company_name=seed.company_name);

with seed(legacy_id,company_name,job_title,description,required_skills,salary_min,salary_max,location,employment_type,work_mode,experience_level) as (values
 (1,'Linear Labs','Senior Product Designer','Shape the future of work. Join a small, thoughtful team building tools that help ambitious teams move faster.',array['Product design','Figma','Systems thinking'],145000,185000,'San Francisco, CA','Full-time','Hybrid','Senior'),
 (2,'Northstar AI','Machine Learning Engineer','Build reliable AI systems that make complex work feel simple. You will own models from prototype to production.',array['Python','PyTorch','LLMs'],180000,230000,'Remote, US','Full-time','Remote','Senior'),
 (3,'Luma Health','Frontend Engineer','Help us make high quality care easier to access with clear, accessible digital experiences.',array['React','TypeScript','CSS'],130000,165000,'New York, NY','Full-time','Hybrid','Mid'),
 (4,'Monument','Growth Marketing Manager','Own experiments across our customer journey and help more people build a confident financial future.',array['Growth','Lifecycle','Analytics'],110000,145000,'Austin, TX','Full-time','On-site','Mid'),
 (5,'Orbit Analytics','Data Scientist','Turn rich product data into insight and better decisions for customers around the world.',array['Python','SQL','Statistics'],150000,195000,'Remote, US','Full-time','Remote','Mid'),
 (6,'Aether Cloud','Cloud Infrastructure Engineer','Build the platform foundations behind products used by millions.',array['AWS','Kubernetes','Terraform'],165000,210000,'Seattle, WA','Full-time','Hybrid','Senior'),
 (7,'Brightside','Product Design Intern','Learn alongside a kind, collaborative design team while shipping work that reaches real people.',array['Figma','Prototyping','Research'],35000,45000,'Los Angeles, CA','Internship','Hybrid','Entry'),
 (8,'Greenline Energy','Backend Engineer','Create dependable software that accelerates the transition to renewable energy.',array['Go','PostgreSQL','APIs'],140000,175000,'Denver, CO','Full-time','Remote','Mid')
)
insert into public.jobs(legacy_id,company_id,job_title,description,required_skills,salary_min,salary_max,location,employment_type,work_mode,experience_level,status)
select seed.legacy_id,c.id,seed.job_title,seed.description,seed.required_skills,seed.salary_min,seed.salary_max,seed.location,seed.employment_type,seed.work_mode,seed.experience_level,'active'
from seed join public.companies c on c.recruiter_id is null and c.company_name=seed.company_name
where not exists(select 1 from public.jobs j where j.legacy_id=seed.legacy_id);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('resumes','resumes',false,5242880,array['application/pdf']) on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['application/pdf'];
drop policy if exists "Candidates upload their resume" on storage.objects;
drop policy if exists "Owner and related recruiters can read resumes" on storage.objects;
drop policy if exists "Candidates update their resume" on storage.objects;
create policy "Candidates upload their resume" on storage.objects for insert to authenticated with check(bucket_id='resumes' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Owner and related recruiters can read resumes" on storage.objects for select to authenticated using(bucket_id='resumes' and ((storage.foldername(name))[1]=auth.uid()::text or public.current_role()='admin' or exists(select 1 from public.candidates ca join public.applications a on a.candidate_id=ca.id join public.jobs j on j.id=a.job_id join public.companies co on co.id=j.company_id where ca.user_id::text=(storage.foldername(name))[1] and co.recruiter_id=auth.uid())));
create policy "Candidates update their resume" on storage.objects for update to authenticated using(bucket_id='resumes' and (storage.foldername(name))[1]=auth.uid()::text) with check(bucket_id='resumes' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists "Candidates delete their resume" on storage.objects;
create policy "Candidates delete their resume" on storage.objects for delete to authenticated using(bucket_id='resumes' and (storage.foldername(name))[1]=auth.uid()::text);

grant usage on schema public to anon, authenticated;
revoke all privileges on public.users,public.candidates,public.companies,public.jobs,public.applications,public.saved_jobs from anon,authenticated;
grant select,insert,update,delete on public.users to authenticated;
grant select,insert,update,delete on public.candidates to authenticated;
grant select on public.companies,public.jobs to anon,authenticated;
grant insert,update,delete on public.companies,public.jobs to authenticated;
grant select,insert,update,delete on public.applications,public.saved_jobs to authenticated;
grant execute on function public.current_role() to anon,authenticated;
grant execute on function public.can_recruiter_read_candidate(uuid) to authenticated;
