import { createContext, useContext, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import type { Job } from './data';
import { jobs as sampleJobs } from './data';
import { supabase, supabaseConfigError } from './supabase';
import {
  countRecruiterApplications,
  fetchApplications,
  fetchCompanies,
  fetchJob,
  fetchJobs,
  fetchProfile,
  fetchRecruiterApplicationCounts,
  fetchRecruiterJobs,
  fetchSavedJobs,
  friendlyError,
  publishJob,
  submitApplication,
  toggleSavedJob,
  type AppProfile,
  type AppCompany,
} from './supabaseData';

type AuthState = {
  profile: AppProfile | null;
  loading: boolean;
  error: string;
  reload: () => Promise<AppProfile | null>;
  setProfile: (profile: AppProfile | null) => void;
};

const AuthContext = createContext<AuthState | null>(null);

function storedProfile(): AppProfile | null {
  try {
    const stored = JSON.parse(localStorage.getItem('nexora.user') || 'null');
    return stored ? { id: 'local-preview', name: stored.name, email: stored.email ?? '', role: stored.role } : null;
  } catch {
    return null;
  }
}

function storedSavedJobs(): Array<string | number> {
  try {
    return JSON.parse(localStorage.getItem('nexora.saved') || '[]') as Array<string | number>;
  } catch {
    return [];
  }
}

function isSaved(ids: Array<string | number>, job: Job): boolean {
  return ids.some((id) => (job.id !== 0 && String(id) === String(job.id)) || String(id) === String(job.dbId));
}

function jobPath(job: Job): string {
  return job.routeId ?? String(job.id);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProfile = async (): Promise<AppProfile | null> => {
    if (supabaseConfigError) {
      setProfile(null);
      setLoading(false);
      throw new Error(supabaseConfigError);
    }
    if (!supabase) {
      const currentProfile = storedProfile();
      setProfile(currentProfile);
      setLoading(false);
      return currentProfile;
    }
    const { data, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!data.session?.user) {
      setProfile(null);
      localStorage.removeItem('nexora.user');
      setLoading(false);
      return null;
    }
    const currentProfile = await fetchProfile(data.session.user);
    setProfile(currentProfile);
    localStorage.setItem('nexora.user', JSON.stringify(currentProfile));
    if (currentProfile.role === 'candidate') {
      const saved = await fetchSavedJobs(currentProfile.id);
      localStorage.setItem('nexora.saved', JSON.stringify(saved));
      window.dispatchEvent(new Event('storage'));
    } else {
      localStorage.setItem('nexora.saved', '[]');
    }
    setLoading(false);
    return currentProfile;
  };

  useEffect(() => {
    if (supabaseConfigError) {
      setProfile(null);
      setError(supabaseConfigError);
      setLoading(false);
      return;
    }
    if (!supabase) {
      setProfile(storedProfile());
      setLoading(false);
      return;
    }
    let active = true;
    const sync = async () => {
      try {
        await loadProfile();
        if (active) setError('');
      } catch (cause) {
        if (active) {
          setError(friendlyError(cause, 'Unable to load your account.'));
          setLoading(false);
        }
      }
    };
    void sync();
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      window.setTimeout(() => {
        if (active) void sync();
      }, 0);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo(() => ({
    profile,
    loading,
    error,
    reload: async () => {
      setLoading(true);
      setError('');
      try {
        return await loadProfile();
      } catch (cause) {
        setError(friendlyError(cause, 'Unable to refresh your account.'));
        setLoading(false);
        return null;
      }
    },
    setProfile,
  }), [profile, loading, error]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useSupabaseAuth(): AuthState {
  const value = useContext(AuthContext);
  if (!value) throw new Error('Supabase pages must be rendered inside AuthProvider.');
  return value;
}

function SiteHeader() {
  const { profile, error, setProfile } = useSupabaseAuth();
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const signOut = async () => {
    try {
      if (supabase) {
        setBusy(true);
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) throw signOutError;
      }
      localStorage.removeItem('nexora.user');
      setProfile(null);
    } catch (cause) {
      window.alert(friendlyError(cause, 'Unable to sign out.'));
    } finally {
      setBusy(false);
    }
  };
  return <header className="topbar"><div className="nav-wrap">
    <Link to="/" className="brand"><span className="brand-mark">N</span><span>NEXORA</span></Link>
    <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle navigation" aria-expanded={menuOpen}>{menuOpen ? <X/> : <Menu/>}</button>
    <nav className={menuOpen ? 'nav-links show' : 'nav-links'}><Link to="/">Home</Link><Link to="/jobs">Find Jobs</Link><Link to="/companies">Companies</Link></nav>
    <div className="nav-actions">{profile
      ? <><Link className="login-link" to={profile.role === 'recruiter' ? '/recruiter' : '/dashboard'}>{profile.name}</Link><button className="button button-outline button-small" disabled={busy} onClick={() => void signOut()}>{busy ? 'Signing out…' : 'Sign out'}</button></>
      : <><Link className="login-link" to="/login">Log in</Link><Link className="button button-primary button-small" to="/register">Get started</Link></>}
    </div>
  </div>{error && <div className="form-error" role="alert">{error}</div>}</header>;
}

function SiteFooter() {
  return <footer className="footer"><div className="footer-main">
    <div><Link to="/" className="brand"><span className="brand-mark">N</span><span>NEXORA</span></Link><p>Make room for what’s next.<br/>Find work that moves you forward.</p></div>
    <div><b>Explore</b><Link to="/jobs">Find jobs</Link><Link to="/companies">Companies</Link><a href="/#about">About us</a></div>
    <div><b>For talent</b><Link to="/register">Create your profile</Link><Link to="/dashboard">My applications</Link><Link to="/jobs">Career opportunities</Link></div>
    <div><b>For companies</b><Link to="/login?role=recruiter">Post a job</Link><Link to="/companies">Employer directory</Link><a href="mailto:hello@nexora.example">Contact us</a></div>
  </div><div className="footer-bottom"><span>© 2025 Nexora, Inc.</span><span>Thoughtful work. Meaningful careers.</span><div><a href="#">Privacy</a><a href="#">Terms</a></div></div></footer>;
}

function PageFrame({ children }: { children: ReactNode }) {
  return <><SiteHeader/>{children}<SiteFooter/></>;
}

function Logo({ job }: { job: Job }) {
  return <span className="company-logo" style={{ background: job.color }}>{job.logo}</span>;
}

function ErrorMessage({ children }: { children: string }) {
  return children ? <div className="form-error" role="alert">{children}</div> : null;
}

export function SupabaseAuthPage({ register = false }: { register?: boolean }) {
  const { reload, setProfile } = useSupabaseAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [role, setRole] = useState<'candidate' | 'recruiter'>(params.get('role') === 'recruiter' ? 'recruiter' : 'candidate');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const name = String(form.get('name') ?? 'Alex Morgan').trim();
    if (password.length < 8) {
      setError('Use at least 8 characters for your password.');
      setBusy(false);
      return;
    }
    if (register && password !== form.get('confirm')) {
      setError('Passwords do not match.');
      setBusy(false);
      return;
    }
    try {
      if (supabaseConfigError) throw new Error(supabaseConfigError);
      if (supabase) {
        const response = register
          ? await supabase.auth.signUp({
              email,
              password,
              options: {
                data: {
                  name,
                  role,
                  company_name: String(form.get('company') ?? ''),
                  company_location: String(form.get('location') ?? ''),
                },
              },
            })
          : await supabase.auth.signInWithPassword({ email, password });
        if (response.error) throw response.error;
        if (register && !response.data.session) {
          setNotice('Account created. Check your email to confirm your address, then sign in.');
          return;
        }
        const currentProfile = await reload();
        const next = params.get('next');
        navigate(next?.startsWith('/') ? next : currentProfile?.role === 'recruiter' ? '/recruiter' : '/dashboard');
        return;
      }
      const previewProfile: AppProfile = { id: 'local-preview', name, email, role };
      localStorage.setItem('nexora.user', JSON.stringify(previewProfile));
      setProfile(previewProfile);
      navigate(params.get('next') || (role === 'recruiter' ? '/recruiter' : '/dashboard'));
    } catch (cause) {
      setError(friendlyError(cause, 'Unable to complete sign-in.'));
    } finally {
      setBusy(false);
    }
  };

  return <PageFrame><main className="auth-layout"><section className="auth-form-side">
    <div className="auth-top"><Link to="/" className="brand"><span className="brand-mark">N</span><span>NEXORA</span></Link><Link to="/" className="back-link">Back to site</Link></div>
    <div className="auth-content"><div className="role-toggle">
      <button type="button" className={role === 'candidate' ? 'active' : ''} onClick={() => setRole('candidate')}>I'm a candidate</button>
      <button type="button" className={role === 'recruiter' ? 'active' : ''} onClick={() => setRole('recruiter')}>I'm hiring</button>
    </div>
    <span className="overline">{register ? 'GET STARTED' : 'WELCOME BACK'}</span>
    <h1>{register ? 'Find your next chapter.' : 'Good to see you again.'}</h1>
    <p className="auth-intro">{register ? 'Create your account and discover work that moves you forward.' : 'Sign in to pick up your search right where you left it.'}</p>
    <form onSubmit={submit} className="auth-fields">
      {register && <label>Your name<input required name="name" autoComplete="name" placeholder="Alex Morgan"/></label>}
      <label>Email address<input required name="email" type="email" autoComplete="email" placeholder="you@example.com"/></label>
      {register && role === 'recruiter' && <><label>Company name<input required name="company" placeholder="Company, Inc."/></label><label>Company location<input required name="location" placeholder="City, Country"/></label></>}
      <label>Password<span className="password-input"><input required name="password" type={showPassword ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} placeholder="At least 8 characters"/><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button></span></label>
      {register && <label>Confirm password<input required name="confirm" type="password" autoComplete="new-password" placeholder="Enter your password again"/></label>}
      {!register && <div className="auth-options"><label><input type="checkbox"/> Remember me</label><a href="mailto:support@nexora.example">Forgot password?</a></div>}
      <ErrorMessage>{error}</ErrorMessage>
      {notice && <div className="success-message" role="status">{notice}</div>}
      <button className="button button-primary auth-submit" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
    </form>
    <div className="auth-switch">{register ? 'Already have an account?' : 'New to Nexora?'} <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link></div>
    <div className="auth-terms">By continuing, you agree to our <a href="#">Terms</a> and <a href="#">Privacy Policy</a>.</div>
    </div></section><section className="auth-art"><div className="auth-grid"/><div className="auth-art-content"><div className="art-badge">YOUR NEXT CHAPTER</div><h2>Make room for what’s next.</h2><p>Thoughtful teams are looking for people like you. Make the next move with confidence.</p>
      <div className="auth-preview"><div className="preview-head"><Logo job={sampleJobs[0]}/><span className="match-pill">98% match</span></div><b>Senior Product Designer</b><small>Linear Labs <span>·</span> San Francisco, CA</small><div className="preview-progress"><span/><span/><span/><i/></div><div className="preview-foot">Your profile is looking great</div></div>
      <div className="auth-art-foot"><span>Make room for what's next.</span><span>01 — 04</span></div></div></section></main></PageFrame>;
}

export function SupabaseJobsPage() {
  const { profile } = useSupabaseAuth();
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState<Job[]>(supabase ? [] : sampleJobs);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [saved, setSaved] = useState<Array<string | number>>(storedSavedJobs);
  const [query, setQuery] = useState(params.get('q') || '');
  const [location, setLocation] = useState(params.get('location') || '');
  const [mode, setMode] = useState('');
  const [level, setLevel] = useState('');
  const [kind, setKind] = useState('');
  const [industry, setIndustry] = useState(params.get('industry') || '');
  const [sort, setSort] = useState('Newest first');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void fetchJobs().then((rows) => {
      if (active) setItems(rows);
    }).catch((cause) => {
      if (active) setError(friendlyError(cause, 'Unable to load jobs.'));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!profile || !supabase) return;
    void fetchSavedJobs(profile.id).then(setSaved)
      .catch((cause) => setError(friendlyError(cause, 'Unable to load saved jobs.')));
  }, [profile]);
  const filtered = items.filter((job) =>
    (!query || `${job.title} ${job.company} ${job.skills.join(' ')}`.toLowerCase().includes(query.toLowerCase())) &&
    (!location || job.location.toLowerCase().includes(location.toLowerCase()) || job.mode.toLowerCase().includes(location.toLowerCase())) &&
    (!mode || job.mode === mode) &&
    (!level || job.level === level) &&
    (!kind || job.type === kind) &&
    (!industry || job.industry.toLowerCase().includes(industry.toLowerCase())));
  if (sort !== 'Newest first') {
    const salaryValue = (job: Job) => Number(job.salary.replace(/[$,]/g, '').match(/\d+(?:\.\d+)?/)?.[0] ?? 0);
    filtered.sort((a, b) => sort === 'Salary: high to low'
      ? salaryValue(b) - salaryValue(a)
      : salaryValue(a) - salaryValue(b));
  }
  const clearFilters = () => {
    setQuery('');
    setLocation('');
    setMode('');
    setLevel('');
    setKind('');
    setIndustry('');
    setParams({});
  };
  const save = async (job: Job) => {
    try {
      if (supabaseConfigError) throw new Error(supabaseConfigError);
      if (profile && supabase) {
        const ids = await toggleSavedJob(profile.id, job);
        setSaved(ids);
        localStorage.setItem('nexora.saved', JSON.stringify(ids));
      } else {
        const ids = JSON.parse(localStorage.getItem('nexora.saved') || '[]') as Array<string | number>;
        const savedId = job.dbId ?? job.id;
        const next = ids.some((id) => String(id) === String(savedId))
          ? ids.filter((id) => String(id) !== String(savedId))
          : [...ids, savedId];
        setSaved(next);
        localStorage.setItem('nexora.saved', JSON.stringify(next));
      }
    } catch (cause) {
      setError(friendlyError(cause, 'Unable to save this job.'));
    }
  };

  return <PageFrame><main className="page-shell"><div className="page-header">
    <span className="overline">JOB DISCOVERY</span><h1>Find the role that fits<br/>your next chapter.</h1>
    <p>Every listing shows salary, work mode and team details up front.</p>
    <div className="mini-search"><label><input aria-label="Job title, skills or company" placeholder="Job title, skills or company" value={query} onChange={(event) => setQuery(event.target.value)}/></label>
      <label><input aria-label="City, state or remote" placeholder="City, state or remote" value={location} onChange={(event) => setLocation(event.target.value)}/></label>
    </div></div><ErrorMessage>{error}</ErrorMessage><div className="results-layout">
    <aside className="filters"><div className="filter-heading"><b>Filters</b><button onClick={clearFilters}>Clear all</button></div>
      <div className="filter-group"><b>Experience level</b>{['Entry','Mid','Senior','Lead'].map((value) => <label className="check-row" key={value}><input type="radio" name="level" checked={level === value} onChange={() => setLevel(level === value ? '' : value)}/>{value}</label>)}</div>
      <div className="filter-group"><b>Job type</b>{['Full-time','Part-time','Internship','Contract'].map((value) => <label className="check-row" key={value}><input type="radio" name="kind" checked={kind === value} onChange={() => setKind(kind === value ? '' : value)}/>{value}</label>)}</div>
      <div className="filter-group"><b>Work mode</b>{['Remote','Hybrid','On-site'].map((value) => <label className="check-row" key={value}><input type="radio" name="mode" checked={mode === value} onChange={() => setMode(mode === value ? '' : value)}/>{value}</label>)}</div>
      <div className="filter-group"><b>Industry</b>{['AI','FinTech','Healthcare','Software','Design','Cloud'].map((value) => <label className="check-row" key={value}><input type="radio" name="industry" checked={industry === value} onChange={() => setIndustry(industry === value ? '' : value)}/>{value}</label>)}</div>
    </aside><section className="job-results"><div className="results-toolbar"><div><b>{filtered.length} open {filtered.length === 1 ? 'role' : 'roles'}</b><small> · Updated just now</small></div>
      <label className="sort"><span>Sort by</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option>Newest first</option><option>Salary: high to low</option><option>Salary: low to high</option></select></label></div>
    {loading ? <div className="empty-state" role="status">Loading jobs…</div> : <div className="job-list">{filtered.map((job) => <article className="job-card" key={String(job.dbId ?? job.id)}>
      <div className="job-card-head"><Logo job={job}/><div className="job-title-wrap"><Link className="job-title" to={`/jobs/${jobPath(job)}`}>{job.title}</Link><div className="company-name">{job.company} · {job.industry}</div></div>
      <button className={`icon-button ${isSaved(saved, job) ? 'is-saved' : ''}`} aria-label="Save job" onClick={() => void save(job)}>Save</button></div>
      <div className="job-meta"><span>{job.location}</span><i/><span>{job.mode}</span><i/><span>{job.type}</span></div>
      <div className="job-card-bottom"><div className="tags">{job.skills.slice(0, 3).map((skill) => <span className="tag" key={skill}>{skill}</span>)}</div><div className="job-pay">{job.salary}</div></div>
    </article>)}</div>}{!loading && filtered.length === 0 && <div className="empty-state"><h3>{items.length ? 'No roles found' : 'No roles available yet'}</h3><p>{items.length ? 'Try a broader search.' : 'Check back soon for new opportunities.'}</p>{items.length > 0 && <button className="button button-outline" onClick={clearFilters}>Clear filters</button>}</div>}</section></div>
  </main></PageFrame>;
}

export function SupabaseCompaniesPage() {
  const [items, setItems] = useState<AppCompany[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [industry, setIndustry] = useState('All');
  const [active, setActive] = useState<AppCompany | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let activeRequest = true;
    void fetchCompanies()
      .then((rows) => { if (activeRequest) setItems(rows); })
      .catch((cause) => { if (activeRequest) setError(friendlyError(cause, 'Unable to load companies.')); })
      .finally(() => { if (activeRequest) setLoading(false); });
    return () => { activeRequest = false; };
  }, []);
  const list = items.filter((company) =>
    (!query || `${company.name} ${company.industry}`.toLowerCase().includes(query.toLowerCase())) &&
    (industry === 'All' || company.industry.toLowerCase().includes(industry.toLowerCase())));
  return <PageFrame><main className="page-shell company-page"><div className="page-header">
    <span className="overline">COMPANIES</span><h1>Meet the teams behind<br/>the roles.</h1>
    <p>Discover employers and explore opportunities at companies building the future.</p>
    <label className="company-search"><input placeholder="Search companies or industries" value={query} onChange={(event) => setQuery(event.target.value)}/><span>{list.length} teams</span></label>
  </div><ErrorMessage>{error}</ErrorMessage>
  <div className="industry-pills">{['All','AI','FinTech','Healthcare','Clean Energy','Software','Design','Data & Analytics','Cloud'].map((value) =>
    <button key={value} className={industry === value ? 'active' : ''} onClick={() => setIndustry(value)}>{value}</button>)}</div>
  {loading ? <div className="empty-state" role="status">Loading companies…</div> : <div className="companies-grid">{list.map((company) => <article className="company-card" key={company.id}>
    <div className="company-card-top"><Logo job={{ ...sampleJobs[0], logo: company.logo, color: company.color }}/><span className="verified">Verified</span></div>
    <h3>{company.name}</h3><div className="company-industry">{company.industry}</div><p>{company.description}</p>
    <div className="company-facts"><span>{company.location.split(',')[0]}</span><span>{company.employees ? `${company.employees} people` : 'Growing team'}</span></div>
    <div className="company-card-foot"><button className="button button-outline" onClick={() => setActive(company)}>View profile</button><Link className="text-link" to={`/jobs?q=${encodeURIComponent(company.name)}`}>{company.open} open role{company.open !== 1 ? 's' : ''}</Link></div>
  </article>)}</div>}{!loading && list.length === 0 && <div className="empty-state"><h3>No companies found</h3><p>Try another search or industry.</p></div>}
  {active && <div className="modal-overlay" onClick={() => setActive(null)}><div className="company-modal" onClick={(event) => event.stopPropagation()}>
    <button className="modal-close" onClick={() => setActive(null)}>×</button><div className="modal-cover"/>
    <div className="modal-body"><Logo job={{ ...sampleJobs[0], logo: active.logo, color: active.color }}/><h2>{active.name}</h2>
      <div className="company-industry">{active.industry} · {active.location}</div><p>{active.description}</p>
      <div className="modal-stats"><div><small>Open roles</small><b>{active.open}</b></div><div><small>Team size</small><b>{active.employees || 'Growing'}</b></div></div>
      <Link className="button button-primary modal-cta" to={`/jobs?q=${encodeURIComponent(active.name)}`}>View open roles</Link>
    </div></div></div>}
  </main></PageFrame>;
}

export function SupabaseJobDetail() {
  const { id = '' } = useParams();
  const { profile } = useSupabaseAuth();
  const [job, setJob] = useState<Job | null>(supabase ? null : sampleJobs.find((entry) => String(entry.id) === id) ?? null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  useEffect(() => {
    void fetchJob(id).then((row) => setJob(row))
      .catch((cause) => setError(friendlyError(cause, 'Unable to load this role.')))
      .finally(() => setLoading(false));
  }, [id]);
  useEffect(() => {
    if (!profile || !supabase || !job) return;
    void fetchSavedJobs(profile.id).then((ids) => setSaved(isSaved(ids, job)))
      .catch((cause) => setError(friendlyError(cause, 'Unable to load saved jobs.')));
  }, [profile, job]);
  const save = async () => {
    if (!job) return;
    try {
      if (supabaseConfigError) throw new Error(supabaseConfigError);
      if (profile && supabase) {
        const ids = await toggleSavedJob(profile.id, job);
        localStorage.setItem('nexora.saved', JSON.stringify(ids));
        setSaved(isSaved(ids, job));
      } else {
        const ids = JSON.parse(localStorage.getItem('nexora.saved') || '[]') as Array<string | number>;
        const savedId = job.dbId ?? job.id;
        const next = isSaved(ids, job)
          ? ids.filter((value) => String(value) !== String(savedId))
          : [...ids, savedId];
        localStorage.setItem('nexora.saved', JSON.stringify(next));
        setSaved(!saved);
      }
    } catch (cause) {
      setError(friendlyError(cause, 'Unable to save this role.'));
    }
  };
  if (loading) return <PageFrame><main className="empty-state" role="status">Loading role details…</main></PageFrame>;
  if (!job) return <PageFrame><main className="empty-state"><h3>Role not found</h3><Link to="/jobs">Browse open roles</Link></main></PageFrame>;
  return <PageFrame><main className="detail-shell"><Link to="/jobs" className="back-link">← Back to jobs</Link><div className="detail-grid">
    <section className="detail-main"><div className="detail-top"><Logo job={job}/><div><span className="overline">{job.industry.toUpperCase()}</span><h1>{job.title}</h1><span className="detail-company">{job.company}</span></div></div>
      <div className="detail-pills"><span>{job.location}</span><span>{job.type}</span><span>{job.mode}</span><span>{job.level}</span></div>
      <section className="detail-copy"><h2>About the role</h2><p>{job.description}</p>
        <p>We're looking for a thoughtful teammate who cares about craft, collaboration and creating work with lasting impact. You'll work closely with a supportive, multidisciplinary team and have room to own meaningful outcomes.</p>
        <h2>What you'll do</h2><ul><li>Build and improve products with a focus on quality and customer outcomes.</li><li>Work closely with cross-functional partners to bring ideas to life.</li><li>Share your perspective and help the team learn as we grow.</li></ul>
        <h2>What you'll bring</h2><p>Strong experience with {job.skills.join(', ')}. Clear communication, curiosity and a collaborative approach.</p>
        <h2>About {job.company}</h2><p>{job.company} is building thoughtful products and a welcoming team doing ambitious work.</p>
      </section>
    </section><aside className="apply-panel"><span className="overline">COMPENSATION</span><h2>{job.salary}</h2><small>Estimated annual salary</small>
      <div className="apply-divider"/><div className="apply-fact"><span>Posted {job.posted}</span></div><div className="apply-fact"><span>Applications reviewed weekly</span></div>
      <Link to={profile ? `/apply/${jobPath(job)}` : `/login?next=/apply/${jobPath(job)}`} className="button button-primary apply-button">Apply for this role</Link>
      <button className="button button-outline apply-button" onClick={() => void save()}>{saved ? 'Saved' : 'Save this role'}</button>
      <p className="apply-note">Your profile is only shared with this company when you apply.</p>
      <ErrorMessage>{error}</ErrorMessage></aside>
  </div></main></PageFrame>;
}

export function SupabaseApplyPage() {
  const { id = '' } = useParams();
  const { profile } = useSupabaseAuth();
  const [job, setJob] = useState<Job | null>(supabase ? null : sampleJobs.find((entry) => String(entry.id) === id) ?? null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(Boolean(supabase));
  const navigate = useNavigate();
  useEffect(() => {
    void fetchJob(id).then((row) => setJob(row))
      .catch((cause) => setError(friendlyError(cause, 'Unable to load this role.')))
      .finally(() => setLoading(false));
  }, [id]);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (supabaseConfigError) {
      setError(supabaseConfigError);
      return;
    }
    if (!profile || !job) {
      navigate(`/login?next=/apply/${id}`);
      return;
    }
    const form = new FormData(event.currentTarget);
    const resume = form.get('resume');
    if (!(resume instanceof File) || resume.size === 0) {
      setError('Choose a PDF resume to continue.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (supabase) {
        await submitApplication(profile.id, job, resume, String(form.get('cover') ?? ''));
      } else {
        const existing = JSON.parse(localStorage.getItem('nexora.applied') || '[]') as Array<Record<string, unknown> & { jobId: string | number }>;
        if (existing.some((item) => String(item.jobId) === String(job.id))) throw new Error('You have already applied to this role.');
        existing.unshift({ id: Date.now(), jobId: job.id, title: job.title, company: job.company, date: new Date().toLocaleDateString(), status: 'applied', cover: String(form.get('cover') ?? '') });
        localStorage.setItem('nexora.applied', JSON.stringify(existing));
      }
      setMessage('Application submitted. You can track it from your dashboard.');
      window.setTimeout(() => navigate('/dashboard'), 1200);
    } catch (cause) {
      setError(friendlyError(cause, 'Unable to submit your application.'));
    } finally {
      setBusy(false);
    }
  };
  if (loading) return <PageFrame><main className="empty-state" role="status">Loading role details…</main></PageFrame>;
  if (!job) return <PageFrame><main className="empty-state"><h3>Role not found</h3><Link to="/jobs">Browse open roles</Link></main></PageFrame>;
  return <PageFrame><main className="page-shell form-shell"><Link to={`/jobs/${jobPath(job)}`} className="back-link">← Back to role</Link>
    <div className="form-heading"><span className="overline">YOUR NEXT CHAPTER</span><h1>Apply to {job.title}.</h1><p>{job.company} · {job.location}</p></div>
    <form className="post-form" onSubmit={(event) => void submit(event)}>
      <label>Resume (PDF)<input required name="resume" type="file" accept="application/pdf,.pdf"/></label>
      <label>Note to the hiring team<textarea name="cover" rows={5} placeholder="What makes this role a good next step for you?"/></label>
      <ErrorMessage>{error}</ErrorMessage>{message && <div className="success-message" role="status">{message}</div>}
      <button className="button button-primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit application'}</button>
    </form></main></PageFrame>;
}

export function SupabaseDashboard() {
  const { profile, loading } = useSupabaseAuth();
  const [applications, setApplications] = useState<any[]>([]);
  const [saved, setSaved] = useState<Array<string | number>>(storedSavedJobs);
  const [error, setError] = useState('');
  const [dataLoading, setDataLoading] = useState(Boolean(supabase));
  useEffect(() => {
    if (supabaseConfigError) {
      setDataLoading(false);
      return;
    }
    if (!profile) {
      setDataLoading(false);
      return;
    }
    if (!supabase) {
      setApplications(JSON.parse(localStorage.getItem('nexora.applied') || '[]'));
      setSaved(JSON.parse(localStorage.getItem('nexora.saved') || '[]'));
      setDataLoading(false);
      return;
    }
    void Promise.all([fetchApplications(profile.id), fetchSavedJobs(profile.id)])
      .then(([rows, savedIds]) => { setApplications(rows); setSaved(savedIds); })
      .catch((cause) => setError(friendlyError(cause, 'Unable to load your dashboard.')))
      .finally(() => setDataLoading(false));
  }, [profile]);
  if (supabaseConfigError) return <PageFrame><main className="empty-state"><h2>Account services need configuration</h2><p>{supabaseConfigError}</p></main></PageFrame>;
  if (loading) return <PageFrame><main className="dashboard-shell">Loading your workspace…</main></PageFrame>;
  if (!profile && supabase) return <PageFrame><main className="empty-state"><h2>Sign in to view your workspace</h2><Link to="/login?next=/dashboard">Sign in</Link></main></PageFrame>;
  if (dataLoading) return <PageFrame><main className="dashboard-shell" role="status">Loading your applications…</main></PageFrame>;
  return <PageFrame><main className="dashboard-shell"><div className="dash-welcome"><div><span className="overline">YOUR SPACE</span><h1>Welcome back, {(profile?.name || 'Alex Morgan').split(' ')[0]}.</h1><p>Your next chapter is taking shape. Here's your latest activity.</p></div><Link className="button button-primary" to="/jobs">Explore roles</Link></div>
    <div className="dash-stats">{[['Applications', applications.length], ['Saved roles', saved.length], ['Shortlisted', applications.filter((app) => app.status === 'shortlisted').length], ['Interviews', applications.filter((app) => app.status === 'interview').length]].map(([label, amount]) => <div className="dash-stat" key={String(label)}><small>{label}</small><b>{amount}</b></div>)}</div>
    <ErrorMessage>{error}</ErrorMessage><div className="dash-content"><section className="recruiter-list"><div className="dash-heading"><h2>Your applications</h2></div>
      {applications.length ? applications.map((app) => <div className="application-row" key={app.id}><div><b>{app.title}</b><small>{app.company} · Applied {app.date}</small></div><span className="status-pill">{String(app.status).charAt(0).toUpperCase() + String(app.status).slice(1)}</span><Link to={`/jobs/${app.jobId}`} className="button button-outline">View role</Link></div>)
        : <div className="dash-empty"><b>Your next opportunity starts here</b><p>When you apply for a role, you'll see its progress here.</p><Link className="button button-outline" to="/jobs">Browse open roles</Link></div>}
    </section><aside className="profile-card"><div className="profile-card-icon">✦</div><span className="overline">A LITTLE MORE YOU</span><h3>Complete your profile</h3><p>Give great teams a fuller picture of what you bring.</p><div className="profile-meter"><span/></div><div className="profile-meter-label"><b>72% complete</b><span>2 steps left</span></div><Link to="/register">Add your experience →</Link></aside></div>
    <section className="recommendations"><div className="dash-heading"><div><span className="overline">HANDPICKED FOR YOU</span><h2>Roles to explore</h2></div><Link to="/jobs">View all →</Link></div><div className="feature-jobs">{sampleJobs.slice(0, 2).map((job) => <article className="job-card" key={job.id}><Logo job={job}/><h3>{job.title}</h3><p>{job.company} · {job.location}</p><Link className="button button-outline" to={`/jobs/${job.id}`}>Explore role</Link></article>)}</div></section>
  </main></PageFrame>;
}

export function SupabaseRecruiter() {
  const { profile, loading } = useSupabaseAuth();
  const [items, setItems] = useState<Job[]>([]);
  const [applications, setApplications] = useState(0);
  const [applicationCounts, setApplicationCounts] = useState<Record<string, number>>({});
  const [error, setError] = useState('');
  const [dataLoading, setDataLoading] = useState(Boolean(supabase));
  const load = () => {
    if (supabaseConfigError) {
      setDataLoading(false);
      return;
    }
    if (!supabase) {
      setItems(sampleJobs.slice(0, 4));
      setApplications(JSON.parse(localStorage.getItem('nexora.applied') || '[]').length);
      setDataLoading(false);
      return;
    }
    if (!profile) {
      setDataLoading(false);
      return;
    }
    setDataLoading(true);
    void Promise.all([fetchRecruiterJobs(profile.id), countRecruiterApplications(), fetchRecruiterApplicationCounts()])
      .then(([rows, count, counts]) => { setItems(rows); setApplications(count); setApplicationCounts(counts); })
      .catch((cause) => setError(friendlyError(cause, 'Unable to load recruiter data.')))
      .finally(() => setDataLoading(false));
  };
  useEffect(load, [profile]);
  if (supabaseConfigError) return <PageFrame><main className="empty-state"><h2>Recruiter services need configuration</h2><p>{supabaseConfigError}</p></main></PageFrame>;
  if (loading) return <PageFrame><main className="dashboard-shell">Loading recruiter workspace…</main></PageFrame>;
  if (!profile && supabase) return <PageFrame><main className="empty-state"><h2>Sign in to manage roles</h2><Link to="/login?role=recruiter&next=/recruiter">Sign in</Link></main></PageFrame>;
  if (profile && profile.role !== 'recruiter' && supabase) return <PageFrame><main className="empty-state"><h2>Recruiter access required</h2></main></PageFrame>;
  if (dataLoading) return <PageFrame><main className="dashboard-shell" role="status">Loading recruiter data…</main></PageFrame>;
  return <PageFrame><main className="dashboard-shell"><div className="dash-welcome"><div><span className="overline">RECRUITER WORKSPACE</span><h1>Good morning, {(profile?.name || 'Jordan Lee').split(' ')[0]}.</h1><p>Your team is finding its next great teammate.</p></div><Link className="button button-primary" to="/recruiter/new">+ Post a role</Link></div>
    <div className="dash-stats">{[['Active roles', items.length], ['Applicants', applications]].map(([label, amount]) => <div className="dash-stat" key={String(label)}><small>{label}</small><b>{amount}</b></div>)}</div>
    <ErrorMessage>{error}</ErrorMessage><section className="recruiter-list"><div className="dash-heading"><h2>Your roles</h2><span className="live-status"><i/> Roles managed in Supabase</span></div>
      {items.length ? items.map((job) => <div className="recruiter-row" key={String(job.dbId ?? job.id)}><div><b>{job.title}</b><small>{job.location}</small></div><span className="app-count">{applicationCounts[job.dbId ?? ''] ?? 0} applicants</span><span className="status-live">Active</span><Link to={`/jobs/${jobPath(job)}`} className="button button-outline">View role</Link></div>)
        : <div className="dash-empty"><b>No roles posted yet</b><p>Post a role to start reaching candidates.</p><Link to="/recruiter/new" className="button button-outline">Post a role</Link></div>}
    </section></main></PageFrame>;
}

export function SupabaseNewJob() {
  const { profile, loading } = useSupabaseAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (supabaseConfigError) {
      setError(supabaseConfigError);
      return;
    }
    if (!profile) {
      navigate('/login?role=recruiter&next=/recruiter/new');
      return;
    }
    if (profile.role !== 'recruiter' && supabase) {
      setError('Only recruiter accounts can publish jobs.');
      return;
    }
    const values = new FormData(event.currentTarget);
    const minSalary = String(values.get('minSalary') ?? '');
    const maxSalary = String(values.get('maxSalary') ?? '');
    if (minSalary && maxSalary && Number(maxSalary) < Number(minSalary)) {
      setError('Maximum salary must be greater than or equal to minimum salary.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (supabase) {
        await publishJob(profile.id, {
          title: String(values.get('title')),
          company: String(values.get('company')),
          industry: String(values.get('industry')),
          description: String(values.get('description')),
          location: String(values.get('location')),
          mode: String(values.get('mode')),
          minSalary: minSalary ? Number(minSalary) : null,
          maxSalary: maxSalary ? Number(maxSalary) : null,
          skills: String(values.get('skills') ?? '').split(',').map((skill) => skill.trim()).filter(Boolean),
        });
      } else {
        const roles = JSON.parse(localStorage.getItem('nexora.posted') || '[]') as unknown[];
        roles.push(Object.fromEntries(values.entries()));
        localStorage.setItem('nexora.posted', JSON.stringify(roles));
      }
      setSaved(true);
      window.setTimeout(() => navigate('/recruiter'), 800);
    } catch (cause) {
      setError(friendlyError(cause, 'Unable to publish this role.'));
    } finally {
      setBusy(false);
    }
  };
  if (supabaseConfigError) return <PageFrame><main className="empty-state"><h2>Recruiter services need configuration</h2><p>{supabaseConfigError}</p></main></PageFrame>;
  if (loading) return <PageFrame><main className="dashboard-shell">Loading…</main></PageFrame>;
  if (!profile && supabase) return <PageFrame><main className="empty-state"><h2>Sign in as a recruiter</h2><Link to="/login?role=recruiter&next=/recruiter/new">Sign in</Link></main></PageFrame>;
  return <PageFrame><main className="page-shell form-shell"><Link to="/recruiter" className="back-link">← Back to workspace</Link>
    <div className="form-heading"><span className="overline">GROW YOUR TEAM</span><h1>Post a new role.</h1><p>Clear details bring the right people closer.</p></div>
    <form className="post-form" onSubmit={(event) => void submit(event)}>
      <label>Job title<input required name="title" placeholder="e.g. Senior Product Designer"/></label>
      <div className="form-two"><label>Company<input required name="company" placeholder="Company name"/></label><label>Industry<select name="industry"><option>Software</option><option>AI</option><option>FinTech</option><option>Healthcare</option><option>Design</option><option>Cloud</option></select></label></div>
      <label>Role description<textarea required name="description" rows={5} placeholder="Tell candidates what makes this role meaningful..."/></label>
      <div className="form-two"><label>Location<input required name="location" placeholder="City, State or Remote"/></label><label>Work mode<select name="mode"><option>Remote</option><option>Hybrid</option><option>On-site</option></select></label></div>
      <div className="form-two"><label>Minimum salary<input name="minSalary" type="number" min="0" placeholder="120000"/></label><label>Maximum salary<input name="maxSalary" type="number" min="0" placeholder="160000"/></label></div>
      <label>Required skills<input name="skills" placeholder="React, Figma, Product strategy"/></label>
      <ErrorMessage>{error}</ErrorMessage><button className="button button-primary" disabled={busy}>{busy ? 'Publishing…' : saved ? 'Role published' : 'Publish role'}</button>
      {saved && <span className="success-message">Role saved to your workspace.</span>}
    </form></main></PageFrame>;
}
