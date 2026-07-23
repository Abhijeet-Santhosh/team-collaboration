-- Company table (the tenant)
CREATE TABLE companies (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  logo_url        TEXT,
  default_currency TEXT DEFAULT 'AED',
  default_cost_per_hour DECIMAL(10,2),
  created_at      TIMESTAMP DEFAULT NOW(),
  updated_at      TIMESTAMP DEFAULT NOW()
);

-- Roles table (per-company, defines section permissions)
CREATE TABLE roles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      UUID NOT NULL REFERENCES companies(id),
  name            TEXT NOT NULL,
  permissions     JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMP DEFAULT NOW(),
  UNIQUE(company_id, name)
);

-- Users table (replaces Firebase Auth + userProfiles)
CREATE TABLE users (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id                  UUID NOT NULL REFERENCES companies(id),
  role_id                     UUID REFERENCES roles(id),
  email                       TEXT NOT NULL UNIQUE,
  password_hash               TEXT NOT NULL,
  display_name                TEXT NOT NULL,
  status                      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  email_verified               BOOLEAN NOT NULL DEFAULT FALSE,
  email_verification_token     TEXT UNIQUE,
  email_verification_expires   TIMESTAMP,
  created_at                  TIMESTAMP DEFAULT NOW()
);

-- Sessions table (cookie-backed login sessions)
CREATE TABLE sessions (
  token           TEXT PRIMARY KEY,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at      TIMESTAMP NOT NULL,
  created_at      TIMESTAMP DEFAULT NOW()
);

-- Projects table
CREATE TABLE projects (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      UUID NOT NULL REFERENCES companies(id),
  name            TEXT NOT NULL,
  client_name     TEXT NOT NULL,
  status          TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'on_hold', 'completed')),
  original_contract_value  DECIMAL(12,2),
  revised_contract_value   DECIMAL(12,2),
  original_start_date      DATE,
  original_end_date        DATE,
  revised_end_date         DATE,
  cost_per_hour_rate       DECIMAL(10,2),  -- NULL means use company default
  created_at      TIMESTAMP DEFAULT NOW(),
  updated_at      TIMESTAMP DEFAULT NOW()
);

-- Invoices table
CREATE TABLE invoices (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      UUID NOT NULL REFERENCES companies(id),
  project_id      UUID NOT NULL REFERENCES projects(id),
  type            TEXT NOT NULL CHECK (type IN ('incoming', 'outgoing')),
  invoice_number  TEXT,
  date            DATE,
  vendor_or_client_name TEXT,
  description     TEXT,
  line_items      JSONB,  -- array of {description, amount}
  subtotal        DECIMAL(12,2),
  vat_percent     DECIMAL(5,2),
  vat_amount      DECIMAL(12,2),
  total_amount    DECIMAL(12,2),
  payment_terms   TEXT,
  is_paid         BOOLEAN DEFAULT FALSE,
  file_url        TEXT,
  extracted_by_ai BOOLEAN DEFAULT FALSE,
  created_at      TIMESTAMP DEFAULT NOW()
);

-- Man hours table
CREATE TABLE manhours (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      UUID NOT NULL REFERENCES companies(id),
  project_id      UUID NOT NULL REFERENCES projects(id),
  worker_name     TEXT NOT NULL,
  date            DATE NOT NULL,
  hours_worked    DECIMAL(5,2) NOT NULL,
  cost            DECIMAL(10,2) NOT NULL,
  source          TEXT DEFAULT 'manual' CHECK (source IN ('api', 'csv_upload', 'manual')),
  created_at      TIMESTAMP DEFAULT NOW()
);

-- Revisions / variations table
CREATE TABLE revisions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      UUID NOT NULL REFERENCES companies(id),
  project_id      UUID NOT NULL REFERENCES projects(id),
  date            DATE NOT NULL,
  description     TEXT NOT NULL,
  budget_adjustment      DECIMAL(12,2) DEFAULT 0,
  timeline_adjustment_days INTEGER DEFAULT 0,
  approved_by     TEXT,
  created_at      TIMESTAMP DEFAULT NOW()
);

-- Tasks table
CREATE TABLE tasks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      UUID NOT NULL REFERENCES companies(id),
  project_id      UUID NOT NULL REFERENCES projects(id),
  parent_task_id  UUID REFERENCES tasks(id),  -- NULL if top-level task
  name            TEXT NOT NULL,
  assigned_user_id UUID REFERENCES users(id),
  start_date      DATE,
  end_date        DATE,
  completion_percent INTEGER DEFAULT 0 CHECK (completion_percent BETWEEN 0 AND 100),
  status          TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
  sort_order      INTEGER DEFAULT 0,
  created_at      TIMESTAMP DEFAULT NOW(),
  updated_at      TIMESTAMP DEFAULT NOW()
);

-- Project files & folders (self-referencing: folders and files share one tree)
CREATE TABLE project_files (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      UUID NOT NULL REFERENCES companies(id),
  project_id      UUID NOT NULL REFERENCES projects(id),
  parent_id       UUID REFERENCES project_files(id),  -- NULL if at the project root
  is_folder       BOOLEAN NOT NULL DEFAULT FALSE,
  name            TEXT NOT NULL,
  file_url        TEXT,     -- NULL for folders
  file_type       TEXT,     -- MIME type, NULL for folders
  file_size       BIGINT,   -- bytes, NULL for folders
  uploaded_by     UUID REFERENCES users(id),
  created_at      TIMESTAMP DEFAULT NOW()
);

-- Project team assignments (which users, or external contacts, are on which project)
CREATE TABLE project_assignments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      UUID NOT NULL REFERENCES companies(id),
  project_id      UUID NOT NULL REFERENCES projects(id),
  user_id         UUID REFERENCES users(id),        -- set when the member is an app user
  is_external     BOOLEAN NOT NULL DEFAULT FALSE,
  external_name   TEXT,                              -- set when the member isn't an app user
  external_email  TEXT,
  external_title  TEXT,
  created_at      TIMESTAMP DEFAULT NOW(),
  CHECK (
    (is_external = FALSE AND user_id IS NOT NULL AND external_name IS NULL)
    OR
    (is_external = TRUE AND user_id IS NULL AND external_name IS NOT NULL)
  )
);
CREATE UNIQUE INDEX project_assignments_project_user_unique ON project_assignments(project_id, user_id) WHERE user_id IS NOT NULL;

CREATE INDEX idx_users_company ON users(company_id);
CREATE INDEX idx_roles_company ON roles(company_id);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_project_files_project ON project_files(project_id);
CREATE INDEX idx_project_files_parent ON project_files(parent_id);
