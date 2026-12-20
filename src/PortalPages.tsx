import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { DemoAuthError, dashboardPath, useDemoAuth, type AccountRole } from './auth';
import type { Job } from './data';
import { jobs as sampleJobs } from './data';
import {
  findJob,
  getCompanies,
  getJobs,
  getPreviewPostedJobs,
  getSavedJobIds,
  getSavedJobs,
  savePreviewJob,
  toggleSavedJob,
  type PortalCompany,
} from './portalData';

function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user } = useDemoAuth();
  const navigate = useNavigate();
  const logout = () => navigate('/logout');
  return <header className="topbar"><div className="nav-wrap">
    <Link to="/" className="brand"><span className="brand-mark">N</span><span>NEXORA</span></Link>
    <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle navigation" aria-expanded={menuOpen}>{menuOpen ? <X/> : <Menu/>}</button>
    <nav className={menuOpen ? 'nav-links show' : 'nav-links'}><Link to="/">Home</Link><Link to="/jobs">Find Jobs</Link><Link to="/companies">Companies</Link></nav>
    <div className="nav-actions">{user ? <><Link className="login-link" to={dashboardPath(user.role)}>Workspace</Link><button className="button button-outline button-small" onClick={logout}>Log out</button></> : <><Link className="login-link" to="/login">Log in</Link><Link className="button button-primary button-small" to="/register">Get started</Link></>}</div>
  </div></header>;
}

function SiteFooter() {
  return <footer className="footer"><div className="footer-main">
    <div><Link to="/" className="brand"><span className="brand-mark">N</span><span>NEXORA</span></Link><p>Make room for what’s next.<br/>Find work that moves you forward.</p></div>
    <div><b>Explore</b><Link to="/jobs">Find jobs</Link><Link to="/companies">Companies</Link><a href="/#about">About us</a></div>
    <div><b>For talent</b><Link to="/register">Create your profile</Link><Link to="/dashboard">My workspace</Link><Link to="/jobs">Career opportunities</Link></div>
    <div><b>For companies</b><Link to="/recruiter/new">Preview a job post</Link><Link to="/companies">Employer directory</Link><a href="mailto:hello@nexora.example">Contact us</a></div>
  </div><div className="footer-bottom"><span>© 2025 Nexora, Inc.</span><span>Thoughtful work. Meaningful careers.</span><span>Frontend demo</span></div></footer>;
}

function PageFrame({ children }: { children: ReactNode }) {
  return <><SiteHeader/>{children}<SiteFooter/></>;
}

export function LogoutPage() {
  const { signOut } = useDemoAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      signOut();
      navigate('/', { replace: true });
    } catch {
      setError('Could not log out. Please try again.');
    }
  }, [navigate, signOut]);

  return <PageFrame><main className="empty-state" role={error ? 'alert' : 'status'}>{error || 'Signing out…'}</main></PageFrame>;
}

function Logo({ job }: { job: Pick<Job, 'logo' | 'color'> }) {
  return <span className="company-logo" style={{ background: job.color }}>{job.logo}</span>;
}

function StatusMessage({ children }: { children: string }) {
  return children ? <div className="form-error" role="alert">{children}</div> : null;
}

function isSaved(ids: Array<string | number>, job: Job): boolean {
  const target = job.routeId ?? String(job.id);
  return ids.some((id) => String(id) === target);
}

function jobPath(job: Job): string {
  return job.routeId ?? String(job.id);
}

export function AuthPage({ register = false }: { register?: boolean }) {
  const { user, signIn, signUp, storageUnavailable } = useDemoAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState<AccountRole>('candidate');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (user) return <Navigate to={dashboardPath(user.role)} replace/>;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const values = new FormData(event.currentTarget);
    const fullName = String(values.get('fullName') ?? '').trim();
    const email = String(values.get('email') ?? '').trim();
    const password = String(values.get('password') ?? '');
    const confirmation = String(values.get('confirmation') ?? '');

    if (register && !fullName) {
      setError('Enter your full name.');
      return;
    }
    if (register && password !== confirmation) {
      setError('The passwords do not match.');
      return;
    }
    if (register && password.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (register) await signUp(fullName, email, password, role);
      else await signIn(email, password, role);
      navigate(dashboardPath(role), { replace: true });
    } catch (reason) {
      if (reason instanceof DemoAuthError) {
        switch (reason.code) {
          case 'invalid-input':
            setError('Check the required fields and try again.');
            break;
          case 'invalid-credentials':
            setError('Email, password, or account type is incorrect.');
            break;
          case 'duplicate-email':
            setError('An account with this email already exists. Sign in instead.');
            break;
          case 'storage':
            setError('Local demo storage is unavailable. Check your browser settings and try again.');
            break;
          case 'unsupported':
            setError('This browser cannot run local demo authentication. Try a current browser on localhost or HTTPS.');
            break;
        }
      } else {
        setError('We could not complete that request. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return <PageFrame><main className="auth-layout"><section className="auth-form-side">
    <div className="auth-top"><Link to="/" className="brand"><span className="brand-mark">N</span><span>NEXORA</span></Link><Link to="/" className="back-link">Back to site</Link></div>
    <div className="auth-content"><span className="overline">{register ? 'GET STARTED' : 'WELCOME BACK'}</span>
      <h1>{register ? 'Find your next chapter.' : 'Good to see you again.'}</h1>
      <p className="auth-intro">{register ? 'Create a local demo account to explore the candidate or recruiter workspace.' : 'Sign in to continue to your local demo workspace.'}</p>
      <div className="role-toggle" role="group" aria-label="Account type">
        <button type="button" className={role === 'candidate' ? 'active' : ''} aria-pressed={role === 'candidate'} onClick={() => setRole('candidate')}>Candidate</button>
        <button type="button" className={role === 'recruiter' ? 'active' : ''} aria-pressed={role === 'recruiter'} onClick={() => setRole('recruiter')}>Recruiter</button>
      </div>
      <form className="auth-fields" onSubmit={submit}>
        {register && <label>Full name<input name="fullName" type="text" autoComplete="name" required maxLength={100} placeholder="Your full name"/></label>}
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com"/></label>
        <label>Password<div className="password-input"><input name="password" type={passwordVisible ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 8 : undefined} aria-label="Password" placeholder={register ? 'At least 8 characters' : 'Enter your password'}/><button type="button" aria-label={passwordVisible ? 'Hide password' : 'Show password'} onClick={() => setPasswordVisible(!passwordVisible)}>{passwordVisible ? 'Hide' : 'Show'}</button></div></label>
        {register && <label>Confirm password<div className="password-input"><input name="confirmation" type={confirmVisible ? 'text' : 'password'} autoComplete="new-password" required minLength={8} aria-label="Confirm password" placeholder="Re-enter your password"/><button type="button" aria-label={confirmVisible ? 'Hide confirmation password' : 'Show confirmation password'} onClick={() => setConfirmVisible(!confirmVisible)}>{confirmVisible ? 'Hide' : 'Show'}</button></div></label>}
        {(error || storageUnavailable) && <div className="form-error" role="alert">{error || 'Local demo storage is unavailable. Check your browser settings and try again.'}</div>}
        <button className="button button-primary auth-submit" type="submit" disabled={submitting}>{submitting ? (register ? 'Creating account…' : 'Signing in…') : (register ? 'Create account' : 'Sign in')}</button>
      </form>
      <p className="auth-terms">Demo only. Account details stay in this browser; this is not secure authentication. Do not use a real password or sensitive information.</p>
      <div className="auth-switch">{register ? 'Already have an account?' : 'New to Nexora?'} <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link></div>
    </div></section><section className="auth-art"><div className="auth-grid"/><div className="auth-art-content"><div className="art-badge">YOUR NEXT CHAPTER</div><h2>Make room for what’s next.</h2><p>Thoughtful teams are looking for people like you. Make the next move with confidence.</p>
      <div className="auth-preview"><div className="preview-head"><Logo job={sampleJobs[0]}/><span className="match-pill">98% match</span></div><b>Senior Product Designer</b><small>Linear Labs <span>·</span> San Francisco, CA</small><div className="preview-progress"><span/><span/><span/><i/></div><div className="preview-foot">Sample role preview</div></div>
      <div className="auth-art-foot"><span>Make room for what's next.</span><span>01 — 04</span></div></div></section></main></PageFrame>;
}

export function JobsPage() {
  const [params, setParams] = useSearchParams();
  const [items] = useState(getJobs);
  const [saved, setSaved] = useState(getSavedJobIds);
  const [query, setQuery] = useState(params.get('q') || '');
  const [location, setLocation] = useState(params.get('location') || '');
  const [mode, setMode] = useState('');
  const [level, setLevel] = useState('');
  const [kind, setKind] = useState('');
  const [industry, setIndustry] = useState(params.get('industry') || '');
  const [sort, setSort] = useState('Newest first');
  const [error, setError] = useState('');

  useEffect(() => {
    const syncSaved = () => setSaved(getSavedJobIds());
    window.addEventListener('storage', syncSaved);
    return () => window.removeEventListener('storage', syncSaved);
  }, []);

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
  const save = (job: Job) => {
    try {
      toggleSavedJob(job.routeId ?? job.id);
      setSaved(getSavedJobIds());
      setError('');
    } catch {
      setError('Could not update saved roles in this browser.');
    }
  };

  return <PageFrame><main className="page-shell"><div className="page-header">
    <span className="overline">JOB DISCOVERY</span><h1>Find the role that fits<br/>your next chapter.</h1>
    <p>Sample listings are included. Saved roles stay in this browser.</p>
    <div className="mini-search"><label><input aria-label="Job title, skills or company" placeholder="Job title, skills or company" value={query} onChange={(event) => setQuery(event.target.value)}/></label>
      <label><input aria-label="City, state or remote" placeholder="City, state or remote" value={location} onChange={(event) => setLocation(event.target.value)}/></label>
    </div></div><StatusMessage>{error}</StatusMessage><div className="results-layout">
    <aside className="filters"><div className="filter-heading"><b>Filters</b><button onClick={clearFilters}>Clear all</button></div>
      <div className="filter-group"><b>Experience level</b>{['Entry','Mid','Senior','Lead'].map((value) => <label className="check-row" key={value}><input type="radio" name="level" checked={level === value} onChange={() => setLevel(level === value ? '' : value)}/>{value}</label>)}</div>
      <div className="filter-group"><b>Job type</b>{['Full-time','Part-time','Internship','Contract'].map((value) => <label className="check-row" key={value}><input type="radio" name="kind" checked={kind === value} onChange={() => setKind(kind === value ? '' : value)}/>{value}</label>)}</div>
      <div className="filter-group"><b>Work mode</b>{['Remote','Hybrid','On-site'].map((value) => <label className="check-row" key={value}><input type="radio" name="mode" checked={mode === value} onChange={() => setMode(mode === value ? '' : value)}/>{value}</label>)}</div>
      <div className="filter-group"><b>Industry</b>{['AI','FinTech','Healthcare','Software','Design','Cloud'].map((value) => <label className="check-row" key={value}><input type="radio" name="industry" checked={industry === value} onChange={() => setIndustry(industry === value ? '' : value)}/>{value}</label>)}</div>
    </aside><section className="job-results"><div className="results-toolbar"><div><b>{filtered.length} open {filtered.length === 1 ? 'role' : 'roles'}</b><small> · Sample listings</small></div>
      <label className="sort"><span>Sort by</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option>Newest first</option><option>Salary: high to low</option><option>Salary: low to high</option></select></label></div>
    <div className="job-list">{filtered.map((job) => <article className="job-card" key={job.routeId ?? job.id}>
      <div className="job-card-head"><Logo job={job}/><div className="job-title-wrap"><Link className="job-title" to={`/jobs/${jobPath(job)}`}>{job.title}</Link><div className="company-name">{job.company} · {job.industry}</div></div>
      <button className={`icon-button ${isSaved(saved, job) ? 'is-saved' : ''}`} aria-label={isSaved(saved, job) ? 'Remove saved job' : 'Save job'} onClick={() => save(job)}>{isSaved(saved, job) ? 'Saved' : 'Save'}</button></div>
      <div className="job-meta"><span>{job.location}</span><i/><span>{job.mode}</span><i/><span>{job.type}</span></div>
      <div className="job-card-bottom"><div className="tags">{job.skills.slice(0, 3).map((skill) => <span className="tag" key={skill}>{skill}</span>)}</div><div className="job-pay">{job.salary}</div></div>
    </article>)}</div>{filtered.length === 0 && <div className="empty-state"><h3>{items.length ? 'No roles found' : 'No roles available yet'}</h3><p>{items.length ? 'Try a broader search.' : 'Check back soon for sample opportunities.'}</p>{items.length > 0 && <button className="button button-outline" onClick={clearFilters}>Clear filters</button>}</div>}</section></div>
  </main></PageFrame>;
}

export function CompaniesPage() {
  const items = getCompanies();
  const [query, setQuery] = useState('');
  const [industry, setIndustry] = useState('All');
  const [active, setActive] = useState<PortalCompany | null>(null);
  const list = items.filter((company) =>
    (!query || `${company.name} ${company.industry}`.toLowerCase().includes(query.toLowerCase())) &&
    (industry === 'All' || company.industry.toLowerCase().includes(industry.toLowerCase())));
  return <PageFrame><main className="page-shell company-page"><div className="page-header">
    <span className="overline">COMPANIES</span><h1>Meet the teams behind<br/>the roles.</h1>
    <p>Explore sample employer profiles and opportunities.</p>
    <label className="company-search"><input placeholder="Search companies or industries" value={query} onChange={(event) => setQuery(event.target.value)}/><span>{list.length} teams</span></label>
  </div><div className="industry-pills">{['All','AI','FinTech','Healthcare','Clean Energy','Software','Design','Data & Analytics','Cloud'].map((value) =>
    <button key={value} className={industry === value ? 'active' : ''} onClick={() => setIndustry(value)}>{value}</button>)}</div>
  <div className="companies-grid">{list.map((company) => <article className="company-card" key={company.id}>
    <div className="company-card-top"><Logo job={company}/><span className="verified">Sample profile</span></div>
    <h3>{company.name}</h3><div className="company-industry">{company.industry}</div><p>{company.description}</p>
    <div className="company-facts"><span>{company.location.split(',')[0]}</span><span>{company.employees ? `${company.employees} people` : 'Growing team'}</span></div>
    <div className="company-card-foot"><button className="button button-outline" onClick={() => setActive(company)}>View profile</button><Link className="text-link" to={`/jobs?q=${encodeURIComponent(company.name)}`}>{company.open} open role{company.open !== 1 ? 's' : ''}</Link></div>
  </article>)}</div>{list.length === 0 && <div className="empty-state"><h3>No companies found</h3><p>Try another search or industry.</p></div>}
  {active && <div className="modal-overlay" onClick={() => setActive(null)}><div className="company-modal" onClick={(event) => event.stopPropagation()}>
    <button className="modal-close" aria-label="Close company profile" onClick={() => setActive(null)}>×</button><div className="modal-cover"/>
    <div className="modal-body"><Logo job={active}/><span className="verified">Sample profile</span><h2>{active.name}</h2>
      <div className="company-industry">{active.industry} · {active.location}</div><p>{active.description}</p>
      <div className="modal-stats"><div><small>Open roles</small><b>{active.open}</b></div><div><small>Team size</small><b>{active.employees || 'Growing'}</b></div></div>
      <Link className="button button-primary modal-cta" to={`/jobs?q=${encodeURIComponent(active.name)}`}>View open roles</Link>
    </div></div></div>}
  </main></PageFrame>;
}

export function JobDetailPage() {
  const { id = '' } = useParams();
  const job = findJob(id);
  const [saved, setSaved] = useState(job ? isSaved(getSavedJobIds(), job) : false);
  const [error, setError] = useState('');
  const save = () => {
    if (!job) return;
    try {
      toggleSavedJob(job.routeId ?? job.id);
      setSaved(isSaved(getSavedJobIds(), job));
      setError('');
    } catch {
      setError('Could not update saved roles in this browser.');
    }
  };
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
    </section><aside className="apply-panel"><span className="overline">COMPENSATION</span><h2>{job.salary}</h2><small>Listed compensation</small>
      <div className="apply-divider"/><div className="apply-fact"><span>Posted {job.posted}</span></div><div className="apply-fact"><span>Applications are not enabled in this demo</span></div>
      <Link to={`/apply/${jobPath(job)}`} className="button button-primary apply-button">Application information</Link>
      <button className="button button-outline apply-button" onClick={save}>{saved ? 'Saved on this device' : 'Save this role'}</button>
      <p className="apply-note">Saved roles are stored only in this browser.</p><StatusMessage>{error}</StatusMessage></aside>
  </div></main></PageFrame>;
}

export function ApplyPage() {
  const { id = '' } = useParams();
  const job = findJob(id);
  if (!job) return <PageFrame><main className="empty-state"><h3>Role not found</h3><Link to="/jobs">Browse open roles</Link></main></PageFrame>;
  return <PageFrame><main className="page-shell form-shell"><Link to={`/jobs/${jobPath(job)}`} className="back-link">← Back to role</Link>
    <div className="form-heading"><span className="overline">YOUR NEXT CHAPTER</span><h1>Apply to {job.title}.</h1><p>{job.company} · {job.location}</p></div>
    <div className="empty-state" role="status"><h2>Applications are unavailable</h2><p>This frontend-only demo cannot upload a resume or deliver an application. Nothing was submitted or shared.</p><Link className="button button-outline" to={`/jobs/${jobPath(job)}`}>Return to role</Link></div>
  </main></PageFrame>;
}

export function DashboardPage() {
  const saved = getSavedJobs();
  return <PageFrame><main className="dashboard-shell"><div className="dash-welcome"><div><span className="overline">YOUR SPACE</span><h1>Your saved roles.</h1><p>Saved roles are stored locally in this browser.</p></div><Link className="button button-primary" to="/jobs">Explore roles</Link></div>
    <div className="dash-stats"><div className="dash-stat"><small>Saved roles</small><b>{saved.length}</b></div><div className="dash-stat"><small>Applications</small><b>Unavailable</b></div></div>
    <div className="dash-content"><section className="recruiter-list"><div className="dash-heading"><h2>Saved roles</h2></div>
      {saved.length ? saved.map((job) => <div className="application-row" key={job.routeId ?? job.id}><Logo job={job}/><div><b>{job.title}</b><small>{job.company} · {job.location}</small></div><Link to={`/jobs/${jobPath(job)}`} className="button button-outline">View role</Link></div>)
        : <div className="dash-empty"><b>No roles saved yet</b><p>Save a role to keep it handy on this device.</p><Link className="button button-outline" to="/jobs">Browse open roles</Link></div>}
    </section><aside className="profile-card"><div className="profile-card-icon">✦</div><span className="overline">FRONTEND DEMO</span><h3>Applications need a backend</h3><p>No account or application service is connected. Your resume is not collected or uploaded.</p><Link to="/jobs">Browse sample roles →</Link></aside></div>
    <section className="recommendations"><div className="dash-heading"><div><span className="overline">SAMPLE LISTINGS</span><h2>Roles to explore</h2></div><Link to="/jobs">View all →</Link></div><div className="feature-jobs">{sampleJobs.slice(0, 2).map((job) => <article className="job-card" key={job.id}><Logo job={job}/><h3>{job.title}</h3><p>{job.company} · {job.location}</p><Link className="button button-outline" to={`/jobs/${job.id}`}>Explore role</Link></article>)}</div></section>
  </main></PageFrame>;
}

export function RecruiterPage() {
  const items = getPreviewPostedJobs();
  return <PageFrame><main className="dashboard-shell"><div className="dash-welcome"><div><span className="overline">RECRUITER WORKSPACE</span><h1>Local role previews.</h1><p>Roles saved here exist only in this browser. They are not published or visible to candidates.</p></div><Link className="button button-primary" to="/recruiter/new">+ Preview a role</Link></div>
    <div className="dash-stats"><div className="dash-stat"><small>Local previews</small><b>{items.length}</b></div><div className="dash-stat"><small>Applicants</small><b>Unavailable</b></div></div>
    <section className="recruiter-list"><div className="dash-heading"><h2>Your local previews</h2><span className="live-status"><i/> This device only</span></div>
      {items.length ? items.map((job) => <div className="recruiter-row" key={job.routeId ?? job.id}><div><b>{job.title}</b><small>{job.company} · {job.location}</small></div><span className="app-count">Not available</span><span className="status-live">Preview</span><Link to={`/jobs/${jobPath(job)}`} className="button button-outline">View role</Link></div>)
        : <div className="dash-empty"><b>No local role previews yet</b><p>Create a browser-only preview; it will not be published to other users.</p><Link to="/recruiter/new" className="button button-outline">Preview a role</Link></div>}
    </section></main></PageFrame>;
}

export function NewJobPage() {
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const minSalary = String(values.get('minSalary') ?? '');
    const maxSalary = String(values.get('maxSalary') ?? '');
    if (minSalary && maxSalary && Number(maxSalary) < Number(minSalary)) {
      setError('Maximum salary must be greater than or equal to minimum salary.');
      setMessage('');
      return;
    }
    try {
      savePreviewJob({
        title: String(values.get('title') ?? '').trim(),
        company: String(values.get('company') ?? '').trim(),
        industry: String(values.get('industry') ?? ''),
        description: String(values.get('description') ?? '').trim(),
        location: String(values.get('location') ?? '').trim(),
        mode: String(values.get('mode') ?? ''),
        minSalary: minSalary ? Number(minSalary) : null,
        maxSalary: maxSalary ? Number(maxSalary) : null,
        skills: String(values.get('skills') ?? '').split(',').map((skill) => skill.trim()).filter(Boolean),
      });
      setError('');
      setMessage('Saved to this browser as a preview only. It was not published or sent to candidates.');
    } catch {
      setError('Could not save this preview in your browser.');
      setMessage('');
    }
  };
  return <PageFrame><main className="page-shell form-shell"><Link to="/recruiter" className="back-link">← Back to workspace</Link>
    <div className="form-heading"><span className="overline">GROW YOUR TEAM</span><h1>Preview a new role.</h1><p>Try the recruiter form without publishing a real listing.</p></div>
    <p className="empty-state">This preview is stored only in this browser. It is not visible to other users.</p>
    <form className="post-form" onSubmit={submit}>
      <label>Job title<input required name="title" placeholder="e.g. Senior Product Designer"/></label>
      <div className="form-two"><label>Company<input required name="company" placeholder="Company name"/></label><label>Industry<select name="industry"><option>Software</option><option>AI</option><option>FinTech</option><option>Healthcare</option><option>Design</option><option>Cloud</option></select></label></div>
      <label>Role description<textarea required name="description" rows={5} placeholder="Tell candidates what makes this role meaningful..."/></label>
      <div className="form-two"><label>Location<input required name="location" placeholder="City, State or Remote"/></label><label>Work mode<select name="mode"><option>Remote</option><option>Hybrid</option><option>On-site</option></select></label></div>
      <div className="form-two"><label>Minimum salary<input name="minSalary" type="number" min="0" placeholder="120000"/></label><label>Maximum salary<input name="maxSalary" type="number" min="0" placeholder="160000"/></label></div>
      <label>Required skills<input name="skills" placeholder="React, Figma, Product strategy"/></label>
      <StatusMessage>{error}</StatusMessage>{message && <div className="success-message" role="status">{message}</div>}
      <button className="button button-primary">Save local preview</button>
    </form></main></PageFrame>;
}
