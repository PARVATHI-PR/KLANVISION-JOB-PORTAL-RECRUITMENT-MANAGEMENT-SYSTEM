import { companies, jobs, type Job } from './data';

export type PortalCompany = {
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

export type PreviewJobInput = {
  title: string;
  company: string;
  industry: string;
  description: string;
  location: string;
  mode: string;
  minSalary: number | null;
  maxSalary: number | null;
  skills: string[];
};

function readPostedJobs(): unknown[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem('nexora.posted') || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

export function getPreviewPostedJobs(): Job[] {
  return readPostedJobs().flatMap((value, index) => {
    if (typeof value !== 'object' || value === null) return [];
    const row = value as Record<string, unknown>;
    if (typeof row.title !== 'string' || !row.title.trim() ||
        typeof row.company !== 'string' || !row.company.trim()) return [];

    const id = typeof row.id === 'number' ? row.id : -(index + 1);
    const skills = Array.isArray(row.skills)
      ? row.skills.filter((skill): skill is string => typeof skill === 'string')
      : typeof row.skills === 'string'
        ? row.skills.split(',').map((skill) => skill.trim()).filter(Boolean)
        : [];
    const minSalary = Number(row.minSalary);
    const maxSalary = Number(row.maxSalary);
    const salary = typeof row.salary === 'string'
      ? row.salary
      : minSalary > 0 && maxSalary > 0
        ? `$${Math.round(minSalary / 1000)}k – $${Math.round(maxSalary / 1000)}k`
        : minSalary > 0
          ? `$${Math.round(minSalary / 1000)}k+`
          : 'Salary not listed';
    const company = row.company.trim();

    return [{
      id,
      routeId: typeof row.routeId === 'string' ? row.routeId : `preview-${Math.abs(id)}`,
      title: row.title.trim(),
      company,
      industry: typeof row.industry === 'string' ? row.industry : 'Other',
      location: typeof row.location === 'string' ? row.location : 'Location not listed',
      mode: typeof row.mode === 'string' ? row.mode : 'On-site',
      type: typeof row.type === 'string' ? row.type : 'Full-time',
      salary,
      level: typeof row.level === 'string' ? row.level : 'Mid',
      skills,
      logo: company.charAt(0).toUpperCase(),
      color: '#605bdb',
      posted: typeof row.posted === 'string' ? row.posted : 'Just now',
      description: typeof row.description === 'string' ? row.description : '',
    }];
  });
}

export function getJobs(): Job[] {
  return [...getPreviewPostedJobs(), ...jobs];
}

export function getCompanies(): PortalCompany[] {
  const directory = new Map<string, PortalCompany>();
  for (const company of companies) {
    directory.set(company.name, { id: company.name, ...company });
  }
  for (const job of getPreviewPostedJobs()) {
    const existing = directory.get(job.company);
    if (existing) {
      existing.open += 1;
    } else {
      directory.set(job.company, {
        id: job.company,
        name: job.company,
        industry: job.industry,
        location: job.location,
        description: `${job.company} has a role saved in this browser's local preview.`,
        open: 1,
        employees: 0,
        logo: job.logo,
        color: job.color,
      });
    }
  }
  return [...directory.values()];
}

export function findJob(id: string | number): Job | null {
  return getJobs().find((job) =>
    String(job.id) === String(id) ||
    job.routeId === String(id) ||
    job.dbId === String(id)) ?? null;
}

export function getSavedJobIds(): Array<string | number> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem('nexora.saved') || '[]');
    return Array.isArray(stored)
      ? stored.filter((id): id is string | number => typeof id === 'string' || typeof id === 'number')
      : [];
  } catch {
    return [];
  }
}

export function getSavedJobs(): Job[] {
  const saved = new Set(getSavedJobIds().map(String));
  return getJobs().filter((job) => saved.has(job.routeId ?? String(job.id)));
}

export function toggleSavedJob(id: string | number): void {
  const key = String(id);
  const saved = getSavedJobIds();
  const next = saved.some((value) => String(value) === key)
    ? saved.filter((value) => String(value) !== key)
    : [...saved, id];
  localStorage.setItem('nexora.saved', JSON.stringify(next));
}

export function savePreviewJob(values: PreviewJobInput): Job {
  const stored = readPostedJobs();
  const id = -(Date.now() + stored.length);
  const salary = values.minSalary !== null && values.maxSalary !== null
    ? `$${Math.round(values.minSalary / 1000)}k – $${Math.round(values.maxSalary / 1000)}k`
    : values.minSalary !== null
      ? `$${Math.round(values.minSalary / 1000)}k+`
      : values.maxSalary !== null
        ? `Up to $${Math.round(values.maxSalary / 1000)}k`
        : 'Salary not listed';
  const job: Job = {
    id,
    routeId: `preview-${Math.abs(id)}`,
    title: values.title,
    company: values.company,
    industry: values.industry,
    location: values.location,
    mode: values.mode,
    type: 'Full-time',
    salary,
    level: 'Mid',
    skills: values.skills,
    logo: values.company.charAt(0).toUpperCase(),
    color: '#605bdb',
    posted: 'Just now',
    description: values.description,
  };
  stored.push(job);
  localStorage.setItem('nexora.posted', JSON.stringify(stored));
  return job;
}
