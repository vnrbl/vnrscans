-- ============================================================================
-- Migration: 20261227154901_domain_mail_server_and_webmail.sql
-- Purpose:   Authoritative Domain Mail Server & Enterprise Webmail Suite for
--            mail.vnrscans.com (*@vnrscans.com inbound + outbound mailboxes,
--            threaded conversations, cryptographic SPF/DKIM/DMARC verdicts,
--            R2 attachments metadata, response templates, and suppressions).
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

-- ----------------------------------------------------------------------------
-- 1. Domain Mailboxes (@vnrscans.com identities & routing rules)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.domain_mailboxes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  local_part text NOT NULL CHECK (local_part ~ '^[a-z0-9][a-z0-9._-]{0,62}$'),
  domain text NOT NULL DEFAULT 'vnrscans.com' CHECK (domain = 'vnrscans.com'),
  address text GENERATED ALWAYS AS (lower(local_part) || '@' || lower(domain)) STORED,
  display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 120),
  role_badge text NOT NULL DEFAULT 'Team' CHECK (char_length(role_badge) <= 48),
  description text,
  accent_color text NOT NULL DEFAULT '#38BDF8' CHECK (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  signature_text text NOT NULL DEFAULT '',
  signature_html text NOT NULL DEFAULT '',
  forward_to text CHECK (forward_to IS NULL OR char_length(forward_to) <= 254),
  auto_reply_enabled boolean NOT NULL DEFAULT false,
  auto_reply_subject text,
  auto_reply_body text,
  is_system boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  daily_quota integer NOT NULL DEFAULT 500 CHECK (daily_quota BETWEEN 1 AND 10000),
  sent_today integer NOT NULL DEFAULT 0 CHECK (sent_today >= 0),
  last_sent_date date,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_domain_mailboxes_address UNIQUE (address),
  CONSTRAINT uq_domain_mailboxes_local_domain UNIQUE (local_part, domain)
);

CREATE INDEX IF NOT EXISTS idx_domain_mailboxes_active
  ON public.domain_mailboxes (is_active, local_part);

ALTER TABLE public.domain_mailboxes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "domain_mailboxes_admin_all" ON public.domain_mailboxes;
CREATE POLICY "domain_mailboxes_admin_all"
  ON public.domain_mailboxes
  FOR ALL
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

REVOKE ALL ON public.domain_mailboxes FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.domain_mailboxes TO authenticated;
GRANT ALL ON public.domain_mailboxes TO service_role;

-- ----------------------------------------------------------------------------
-- 2. Mail Threads (Conversations grouped by RFC In-Reply-To/References/Subject)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mail_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mailbox_id uuid REFERENCES public.domain_mailboxes(id) ON DELETE SET NULL,
  mailbox_address text NOT NULL,
  subject text NOT NULL DEFAULT '(no subject)',
  normalized_subject text NOT NULL DEFAULT '',
  participant_email text NOT NULL,
  participant_name text,
  folder text NOT NULL DEFAULT 'inbox'
    CHECK (folder IN ('inbox', 'sent', 'drafts', 'archive', 'spam', 'trash')),
  is_starred boolean NOT NULL DEFAULT false,
  is_unread boolean NOT NULL DEFAULT true,
  labels text[] NOT NULL DEFAULT ARRAY[]::text[],
  snippet text NOT NULL DEFAULT '',
  message_count integer NOT NULL DEFAULT 1 CHECK (message_count >= 0),
  has_attachments boolean NOT NULL DEFAULT false,
  security_verdict text NOT NULL DEFAULT 'verified'
    CHECK (security_verdict IN ('verified', 'neutral', 'warning', 'spoof_risk')),
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mail_threads_folder_last
  ON public.mail_threads (folder, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_mail_threads_mailbox_folder
  ON public.mail_threads (mailbox_address, folder, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_mail_threads_unread
  ON public.mail_threads (folder, is_unread)
  WHERE is_unread = true;

CREATE INDEX IF NOT EXISTS idx_mail_threads_participant_norm
  ON public.mail_threads (mailbox_address, participant_email, normalized_subject);

ALTER TABLE public.mail_threads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mail_threads_admin_all" ON public.mail_threads;
CREATE POLICY "mail_threads_admin_all"
  ON public.mail_threads
  FOR ALL
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

REVOKE ALL ON public.mail_threads FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mail_threads TO authenticated;
GRANT ALL ON public.mail_threads TO service_role;

-- ----------------------------------------------------------------------------
-- 3. Mail Messages (Individual inbound, outbound, and draft RFC 5322 messages)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mail_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.mail_threads(id) ON DELETE CASCADE,
  mailbox_id uuid REFERENCES public.domain_mailboxes(id) ON DELETE SET NULL,
  direction text NOT NULL CHECK (direction IN ('inbound', 'outbound', 'draft')),
  from_address text NOT NULL,
  from_name text,
  to_addresses jsonb NOT NULL DEFAULT '[]'::jsonb,
  cc_addresses jsonb NOT NULL DEFAULT '[]'::jsonb,
  bcc_addresses jsonb NOT NULL DEFAULT '[]'::jsonb,
  reply_to text,
  subject text NOT NULL DEFAULT '(no subject)',
  text_body text NOT NULL DEFAULT '',
  html_body text NOT NULL DEFAULT '',
  rfc_message_id text,
  in_reply_to text,
  references_header text,
  provider_message_id text,
  delivery_status text NOT NULL DEFAULT 'delivered'
    CHECK (delivery_status IN ('draft', 'queued', 'sent', 'delivered', 'bounced', 'failed', 'received')),
  delivery_detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  spf_result text,
  dkim_result text,
  dmarc_result text,
  spam_score numeric,
  raw_headers jsonb NOT NULL DEFAULT '{}'::jsonb,
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  size_bytes integer NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
  sent_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mail_messages_thread_created
  ON public.mail_messages (thread_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_mail_messages_rfc_id
  ON public.mail_messages (rfc_message_id)
  WHERE rfc_message_id IS NOT NULL;

ALTER TABLE public.mail_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mail_messages_admin_all" ON public.mail_messages;
CREATE POLICY "mail_messages_admin_all"
  ON public.mail_messages
  FOR ALL
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

REVOKE ALL ON public.mail_messages FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mail_messages TO authenticated;
GRANT ALL ON public.mail_messages TO service_role;

-- ----------------------------------------------------------------------------
-- 4. Mail Templates & Suppressions / Blocklist
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mail_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'general',
  default_mailbox text,
  subject_template text NOT NULL,
  body_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.mail_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mail_templates_admin_all" ON public.mail_templates;
CREATE POLICY "mail_templates_admin_all"
  ON public.mail_templates
  FOR ALL
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

REVOKE ALL ON public.mail_templates FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mail_templates TO authenticated;
GRANT ALL ON public.mail_templates TO service_role;

CREATE TABLE IF NOT EXISTS public.mail_suppressions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  reason text NOT NULL DEFAULT 'manual_block'
    CHECK (reason IN ('manual_block', 'hard_bounce', 'spam_complaint', 'spoof_attempt')),
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.mail_suppressions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mail_suppressions_admin_all" ON public.mail_suppressions;
CREATE POLICY "mail_suppressions_admin_all"
  ON public.mail_suppressions
  FOR ALL
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

REVOKE ALL ON public.mail_suppressions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mail_suppressions TO authenticated;
GRANT ALL ON public.mail_suppressions TO service_role;

-- ----------------------------------------------------------------------------
-- 5. Seed Official @vnrscans.com Mailboxes & Editorial Response Templates
-- ----------------------------------------------------------------------------
INSERT INTO public.domain_mailboxes (
  local_part,
  domain,
  display_name,
  role_badge,
  description,
  accent_color,
  signature_text,
  signature_html,
  is_system,
  is_active,
  daily_quota
) VALUES
  (
    'creator',
    'vnrscans.com',
    'MommyScans Creator',
    'Founder / Creator',
    'Executive correspondence, creator partnerships, studio announcements, and direct owner mail.',
    '#E11D48',
    E'—\nMommyScans Creator\nhttps://vnrscans.com · creator@vnrscans.com',
    '<p style="margin:16px 0 0;padding-top:12px;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;"><strong>MommyScans Creator</strong><br><a href="https://vnrscans.com" style="color:#e11d48;text-decoration:none;">vnrscans.com</a> · creator@vnrscans.com</p>',
    true,
    true,
    1000
  ),
  (
    'support',
    'vnrscans.com',
    'MommyScans Support',
    'Reader Support',
    'Account assistance, VIP subscription inquiries, bug reports, and reader feedback.',
    '#38BDF8',
    E'—\nMommyScans Reader Support\nhttps://vnrscans.com/contact · support@vnrscans.com',
    '<p style="margin:16px 0 0;padding-top:12px;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;"><strong>MommyScans Reader Support</strong><br><a href="https://vnrscans.com/contact" style="color:#0284c7;text-decoration:none;">vnrscans.com/contact</a> · support@vnrscans.com</p>',
    true,
    true,
    1500
  ),
  (
    'dmca',
    'vnrscans.com',
    'MommyScans Legal & DMCA',
    'Legal / DMCA',
    'Copyright notices, rights-holder verification, and formal takedown compliance.',
    '#F59E0B',
    E'—\nMommyScans Legal & DMCA Compliance\nhttps://vnrscans.com/dmca · dmca@vnrscans.com',
    '<p style="margin:16px 0 0;padding-top:12px;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;"><strong>MommyScans Legal &amp; DMCA Compliance</strong><br><a href="https://vnrscans.com/dmca" style="color:#d97706;text-decoration:none;">vnrscans.com/dmca</a> · dmca@vnrscans.com</p>',
    true,
    true,
    500
  ),
  (
    'noreply',
    'vnrscans.com',
    'MommyScans Archive',
    'System',
    'Automated security alerts, system receipts, and platform status dispatches.',
    '#10B981',
    E'—\nMommyScans Automated Dispatch\nhttps://vnrscans.com',
    '<p style="margin:16px 0 0;padding-top:12px;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;"><strong>MommyScans Automated Dispatch</strong> · <a href="https://vnrscans.com" style="color:#059669;text-decoration:none;">vnrscans.com</a></p>',
    true,
    true,
    2500
  )
ON CONFLICT (address) DO NOTHING;

INSERT INTO public.mail_templates (
  slug,
  name,
  category,
  default_mailbox,
  subject_template,
  body_text
) VALUES
  (
    'support-ack',
    'Support Ticket Response',
    'support',
    'support@vnrscans.com',
    'Re: Your MommyScans Support Inquiry',
    E'Hello,\n\nThank you for contacting MommyScans Support. We have reviewed your account and resolved the issue.\n\nPlease let us know by replying directly to this email if you need any further help!'
  ),
  (
    'dmca-receipt',
    'DMCA Takedown Receipt & Action',
    'legal',
    'dmca@vnrscans.com',
    'DMCA Notice Acknowledgement — MommyScans Compliance',
    E'Hello,\n\nWe confirm receipt of your formal DMCA notification at dmca@vnrscans.com.\n\nOur compliance team has verified the cited URLs and completed the requested removal/update in accordance with 17 U.S.C. § 512. Please reply to this thread if any additional URLs require review.'
  ),
  (
    'creator-collab',
    'Creator & Studio Partnership',
    'creator',
    'creator@vnrscans.com',
    'MommyScans Creator Studio — Partnership Follow-Up',
    E'Hello,\n\nThank you for reaching out to the MommyScans team. We would love to discuss your project and release schedule.\n\nFeel free to share details or preferred availability directly in reply to this message.'
  )
ON CONFLICT (slug) DO NOTHING;

NOTIFY pgrst, 'reload schema';
COMMIT;
