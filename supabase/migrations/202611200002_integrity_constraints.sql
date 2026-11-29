
-- =====================================================
-- MIGRATION 002: DATABASE INTEGRITY
-- =====================================================

BEGIN;

-- 1. Every department must belong to a college.
ALTER TABLE public.departments
ALTER COLUMN college_id SET NOT NULL;

-- 2. Every student must belong to a college.
ALTER TABLE public.students
ALTER COLUMN college_id SET NOT NULL;

-- 3. Create a unique key for the department-college pair.
ALTER TABLE public.departments
ADD CONSTRAINT departments_id_college_id_key
UNIQUE (id, college_id);

-- 4. Remove the old department-only foreign key.
ALTER TABLE public.students
DROP CONSTRAINT students_department_id_fkey;

-- 5. Enforce department and college consistency.
ALTER TABLE public.students
ADD CONSTRAINT students_department_college_fkey
FOREIGN KEY (department_id, college_id)
REFERENCES public.departments (id, college_id);

COMMIT;
