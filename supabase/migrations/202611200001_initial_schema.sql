
-- =====================================================
-- STUDENT DATA MANAGEMENT & PLACEMENT TRACKING PORTAL
-- Initial Database Migration
-- =====================================================

-- 1. EXTENSIONS
create extension if not exists pg_trgm;

-- 2. COLLEGES
create table public.colleges (
    id uuid primary key default gen_random_uuid(),
    college_name text not null unique,
    college_code text unique,
    created_at timestamptz default now()
);

-- 3. DEPARTMENTS
create table public.departments (
    id uuid primary key default gen_random_uuid(),
    college_id uuid not null references public.colleges(id),
    department_name text not null,
    department_code text,
    created_at timestamptz default now(),

    unique (college_id, department_name),
    unique (id, college_id)
);

-- 4. STUDENTS
create table public.students (
    id uuid primary key default gen_random_uuid(),

    college_id uuid not null references public.colleges(id),
    department_id uuid,

    register_no text not null,
    name text not null,

    degree text,
    admission_year integer,
    graduation_year integer,

    email text,
    phone text,
    alternate_phone text,

    date_of_birth date,
    gender text,
    address text,
    city text,
    state text,
    postal_code text,

    cgpa numeric(4,2),
    arrears_count integer default 0,

    last_imported_at timestamptz,
    last_manual_update_at timestamptz,

    created_at timestamptz default now(),
    updated_at timestamptz default now(),

    unique (college_id, register_no),

    foreign key (department_id, college_id)
      references public.departments(id, college_id),

    check (cgpa is null or (cgpa >= 0 and cgpa <= 10)),
    check (arrears_count >= 0)
);

-- 5. COMPANIES
create table public.companies (
    id uuid primary key default gen_random_uuid(),
    company_name text not null unique,
    website text,
    industry text,
    created_at timestamptz default now()
);

-- 6. RECRUITMENT DRIVES
create table public.recruitment_drives (
    id uuid primary key default gen_random_uuid(),

    company_id uuid not null
      references public.companies(id),

    drive_name text not null,
    job_role text,
    eligibility_criteria jsonb default '{}'::jsonb,
    drive_date date,

    created_at timestamptz default now()
);

-- 7. STUDENT APPLICATIONS
create table public.student_applications (
    id uuid primary key default gen_random_uuid(),

    student_id uuid not null
      references public.students(id),

    drive_id uuid not null
      references public.recruitment_drives(id),

    application_status text not null default 'applied',

    applied_at timestamptz default now(),
    updated_at timestamptz default now(),

    unique (student_id, drive_id),

    check (
      application_status in (
        'applied',
        'shortlisted',
        'assessment',
        'interview',
        'selected',
        'rejected',
        'withdrawn'
      )
    )
);

-- 8. PLACEMENT OFFERS
create table public.placement_offers (
    id uuid primary key default gen_random_uuid(),

    student_id uuid not null
      references public.students(id),

    company_id uuid not null
      references public.companies(id),

    drive_id uuid references public.recruitment_drives(id),

    job_role text,
    package_lpa numeric(10,2),

    offer_status text not null default 'received',

    offer_date date,
    joining_date date,

    created_at timestamptz default now(),
    updated_at timestamptz default now(),

    check (package_lpa is null or package_lpa >= 0),

    check (
      offer_status in (
        'received',
        'accepted',
        'declined',
        'revoked',
        'joined'
      )
    )
);

-- 9. USER PROFILES
create table public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,

    full_name text not null,
    email text not null,

    role text not null default 'placement_staff',

    created_at timestamptz default now(),

    check (role in ('placement_head', 'placement_staff'))
);

-- 10. EXCEL IMPORT BATCHES
create table public.import_batches (
    id uuid primary key default gen_random_uuid(),

    file_name text not null,
    file_path text,

    uploaded_by uuid references auth.users(id),

    total_rows integer default 0,
    inserted_rows integer default 0,
    updated_rows integer default 0,
    skipped_rows integer default 0,
    error_rows integer default 0,

    status text not null default 'uploaded',

    created_at timestamptz default now(),

    check (
      status in (
        'uploaded',
        'validating',
        'ready',
        'processing',
        'completed',
        'failed'
      )
    )
);

-- 11. EXCEL IMPORT ROWS
create table public.import_rows (
    id uuid primary key default gen_random_uuid(),

    batch_id uuid not null
      references public.import_batches(id) on delete cascade,

    row_number integer not null,
    register_no text,

    raw_data jsonb not null default '{}'::jsonb,
    validation_errors jsonb default '[]'::jsonb,

    proposed_action text,
    student_id uuid references public.students(id),

    created_at timestamptz default now(),

    unique (batch_id, row_number),

    check (
      proposed_action is null or
      proposed_action in ('insert', 'update', 'skip', 'error')
    )
);

-- 12. AUDIT LOGS
create table public.audit_logs (
    id uuid primary key default gen_random_uuid(),

    user_id uuid references auth.users(id),

    entity_type text not null,
    entity_id uuid,

    action text not null,

    old_values jsonb,
    new_values jsonb,

    created_at timestamptz default now()
);

-- =====================================================
-- INDEXES
-- =====================================================

create index idx_students_register
on public.students(register_no);

create index idx_students_name
on public.students using gin (name gin_trgm_ops);

create index idx_students_email
on public.students(email);

create index idx_students_college
on public.students(college_id);

create index idx_students_department
on public.students(department_id);

create index idx_students_graduation
on public.students(graduation_year);

create index idx_offers_student
on public.placement_offers(student_id);

create index idx_offers_company
on public.placement_offers(company_id);

create index idx_applications_student
on public.student_applications(student_id);

create index idx_import_rows_batch
on public.import_rows(batch_id);

create index idx_audit_entity
on public.audit_logs(entity_type, entity_id);

-- =====================================================
-- AUTOMATIC UPDATED_AT TRIGGER
-- =====================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

create trigger set_students_updated_at
before update on public.students
for each row execute function public.set_updated_at();

create trigger set_offers_updated_at
before update on public.placement_offers
for each row execute function public.set_updated_at();

create trigger set_applications_updated_at
before update on public.student_applications
for each row execute function public.set_updated_at();

-- =====================================================
-- ENABLE ROW LEVEL SECURITY
-- =====================================================

alter table public.colleges enable row level security;
alter table public.departments enable row level security;
alter table public.students enable row level security;
alter table public.companies enable row level security;
alter table public.recruitment_drives enable row level security;
alter table public.student_applications enable row level security;
alter table public.placement_offers enable row level security;
alter table public.profiles enable row level security;
alter table public.import_batches enable row level security;
alter table public.import_rows enable row level security;
alter table public.audit_logs enable row level security;

-- Policies will be added after we configure
-- authenticated placement-team access and backend JWT handling.
-- Do not expose the Supabase secret key to the frontend.
