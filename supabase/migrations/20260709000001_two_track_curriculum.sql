-- =============================================================================
-- Two-track curriculum — Hedef & Akademi
-- Vision doc: wiki/11-Curriculum-Design.md
-- Schema doc: wiki/02-Database-Schema.md
--
-- Adds track / scenario_pack / cefr_level / unit / variant / i18n cache /
-- quiz / practice item tables + user progress + onboarding answers.
--
-- Legacy `lessons` + `user_lesson_progress` remain untouched for backward
-- compatibility. New content flows into the new tables.
-- =============================================================================

-- --- Enums ------------------------------------------------------------------

create type track_code as enum ('hedef', 'akademi');

create type scenario_pack_code as enum (
  'profesyonel', 'yolcu', 'sokak_dili', 'sinav_hazirlik'
);

create type unit_variant_type as enum ('sprint', 'standard', 'mastery');

create type practice_item_type as enum (
  'drill', 'conversation_role', 'reading_task', 'writing_task', 'listening'
);

create type motivation_answer as enum (
  'is', 'sinav', 'seyahat', 'yurtdisi', 'gunluk', 'medya', 'komple'
);

create type parent_type_kind as enum ('scenario_pack', 'cefr_level');

create type unit_progress_status as enum (
  'locked', 'available', 'concept_done', 'quiz_passed', 'completed'
);

-- --- Track root -------------------------------------------------------------

create table public.tracks (
  id uuid primary key default gen_random_uuid(),
  code track_code unique not null,
  title_i18n jsonb not null,
  description_i18n jsonb not null,
  created_at timestamptz not null default now()
);

-- Seed the two tracks
insert into public.tracks (code, title_i18n, description_i18n) values
  (
    'hedef',
    '{"tr": "Hedef", "en": "Focus", "es": "Meta"}'::jsonb,
    '{"tr": "Belirli bir hedefe hızlıca ulaşmak için senaryo bazlı paketler. 1-3 ay.", "en": "Scenario-based packs for hitting a specific goal fast. 1-3 months.", "es": "Paquetes basados en escenarios para lograr un objetivo específico. 1-3 meses."}'::jsonb
  ),
  (
    'akademi',
    '{"tr": "Akademi", "en": "Academy", "es": "Academia"}'::jsonb,
    '{"tr": "Dili baştan sona öğrenmek için CEFR bazlı yapılandırılmış program. A1''den C1''e.", "en": "A CEFR-structured program to learn the language end to end. A1 to C1.", "es": "Un programa estructurado según el MCER para aprender el idioma de principio a fin. De A1 a C1."}'::jsonb
  );

-- --- Scenario packs (Hedef altında) ----------------------------------------

create table public.scenario_packs (
  id uuid primary key default gen_random_uuid(),
  code scenario_pack_code unique not null,
  title_i18n jsonb not null,
  description_i18n jsonb not null,
  target_duration_weeks integer not null,
  recommended_for_motivations motivation_answer[] not null default '{}',
  order_index integer not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index scenario_packs_active_order_idx
  on public.scenario_packs (is_active, order_index);

-- Seed 4 packs
insert into public.scenario_packs
  (code, title_i18n, description_i18n, target_duration_weeks, recommended_for_motivations, order_index)
values
  (
    'profesyonel',
    '{"tr": "Profesyonel", "en": "Professional", "es": "Profesional"}'::jsonb,
    '{"tr": "İş toplantıları, e-posta, iş görüşmesi. 20 ünite, 6-8 hafta.", "en": "Business meetings, email, job interviews. 20 units, 6-8 weeks.", "es": "Reuniones de trabajo, correos, entrevistas. 20 unidades, 6-8 semanas."}'::jsonb,
    7,
    array['is']::motivation_answer[],
    1
  ),
  (
    'yolcu',
    '{"tr": "Yolcu", "en": "Traveler", "es": "Viajero"}'::jsonb,
    '{"tr": "Seyahat, otel, restoran, yön sorma. 15 ünite, 4-6 hafta.", "en": "Travel, hotel, restaurant, directions. 15 units, 4-6 weeks.", "es": "Viajes, hotel, restaurante, direcciones. 15 unidades, 4-6 semanas."}'::jsonb,
    5,
    array['seyahat']::motivation_answer[],
    2
  ),
  (
    'sokak_dili',
    '{"tr": "Sokak Dili", "en": "Street Talk", "es": "Habla Cotidiana"}'::jsonb,
    '{"tr": "Günlük konuşma, arkadaşlık, sosyal ortamlar. 18 ünite, 5-7 hafta.", "en": "Everyday conversation, friendships, social settings. 18 units, 5-7 weeks.", "es": "Conversación cotidiana, amistades, entornos sociales. 18 unidades, 5-7 semanas."}'::jsonb,
    6,
    array['gunluk']::motivation_answer[],
    3
  ),
  (
    'sinav_hazirlik',
    '{"tr": "Sınav Hazırlık", "en": "Exam Prep", "es": "Preparación de Examen"}'::jsonb,
    '{"tr": "TOEFL, IELTS, Cambridge speaking + writing. 25 ünite, 8-10 hafta.", "en": "TOEFL, IELTS, Cambridge speaking + writing. 25 units, 8-10 weeks.", "es": "TOEFL, IELTS, Cambridge speaking + writing. 25 unidades, 8-10 semanas."}'::jsonb,
    9,
    array['sinav']::motivation_answer[],
    4
  );

-- --- CEFR levels (Akademi altında) -----------------------------------------

create table public.cefr_levels (
  id uuid primary key default gen_random_uuid(),
  code cefr_level unique not null,
  title_i18n jsonb not null,
  description_i18n jsonb not null,
  unit_count_target integer not null,
  cumulative_hours_estimate integer not null,
  order_index integer not null,
  recommended_for_motivations motivation_answer[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index cefr_levels_active_order_idx
  on public.cefr_levels (is_active, order_index);

-- Seed A1-C1 (C2 skipped until V3+)
insert into public.cefr_levels
  (code, title_i18n, description_i18n, unit_count_target, cumulative_hours_estimate, order_index, recommended_for_motivations)
values
  (
    'A1',
    '{"tr": "A1 — Temel", "en": "A1 — Beginner", "es": "A1 — Básico"}'::jsonb,
    '{"tr": "Selamlaşma, basit ihtiyaçlar, günlük ifadeler.", "en": "Greetings, basic needs, everyday phrases.", "es": "Saludos, necesidades básicas, frases cotidianas."}'::jsonb,
    12,
    40,
    1,
    array['komple']::motivation_answer[]
  ),
  (
    'A2',
    '{"tr": "A2 — Başlangıç", "en": "A2 — Elementary", "es": "A2 — Elemental"}'::jsonb,
    '{"tr": "Bilinen konularda basit konuşma.", "en": "Simple conversation on familiar topics.", "es": "Conversación simple sobre temas conocidos."}'::jsonb,
    15,
    90,
    2,
    array['komple', 'medya']::motivation_answer[]
  ),
  (
    'B1',
    '{"tr": "B1 — Orta", "en": "B1 — Intermediate", "es": "B1 — Intermedio"}'::jsonb,
    '{"tr": "Kendini ifade edebilme, seyahat, iş temeli.", "en": "Self-expression, travel, basic work.", "es": "Expresarse, viajar, trabajo básico."}'::jsonb,
    18,
    180,
    3,
    array['komple', 'medya', 'yurtdisi']::motivation_answer[]
  ),
  (
    'B2',
    '{"tr": "B2 — İyi", "en": "B2 — Upper Intermediate", "es": "B2 — Intermedio Alto"}'::jsonb,
    '{"tr": "Karmaşık metinleri anlama, akıcı iletişim.", "en": "Understanding complex texts, fluent communication.", "es": "Comprensión de textos complejos, comunicación fluida."}'::jsonb,
    20,
    300,
    4,
    array['komple', 'yurtdisi']::motivation_answer[]
  ),
  (
    'C1',
    '{"tr": "C1 — İleri", "en": "C1 — Advanced", "es": "C1 — Avanzado"}'::jsonb,
    '{"tr": "Profesyonel ve akademik ortamlarda akıcılık.", "en": "Fluency in professional and academic settings.", "es": "Fluidez en entornos profesionales y académicos."}'::jsonb,
    22,
    450,
    5,
    array['komple']::motivation_answer[]
  );

-- --- Units ------------------------------------------------------------------
--
-- Polymorphic parent: bir ünite ya bir scenario_pack'e ya da bir cefr_level'a
-- bağlıdır. FK constraint mantıksal, uygulama katmanında validation yapılır.
-- Trigger ile parent existence enforce edilir.

create table public.units (
  id uuid primary key default gen_random_uuid(),
  parent_type parent_type_kind not null,
  parent_id uuid not null,
  title_i18n jsonb not null,
  concept_topic text not null,
  concept_topic_desc text,
  order_index integer not null,
  estimated_duration_min integer not null default 10,
  xp_reward integer not null default 20,
  language language_code not null default 'en',
  is_active boolean not null default true,
  sources jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (parent_type, parent_id, order_index)
);

create index units_parent_idx on public.units (parent_type, parent_id, order_index);
create index units_topic_idx on public.units (concept_topic);
create index units_language_idx on public.units (language, is_active);

-- Validate parent existence
create or replace function public.validate_unit_parent()
returns trigger as $$
begin
  if new.parent_type = 'scenario_pack' then
    if not exists (select 1 from public.scenario_packs where id = new.parent_id) then
      raise exception 'unit.parent_id % does not exist in scenario_packs', new.parent_id;
    end if;
  elsif new.parent_type = 'cefr_level' then
    if not exists (select 1 from public.cefr_levels where id = new.parent_id) then
      raise exception 'unit.parent_id % does not exist in cefr_levels', new.parent_id;
    end if;
  end if;
  return new;
end;
$$ language plpgsql;

create trigger units_validate_parent
  before insert or update on public.units
  for each row execute procedure public.validate_unit_parent();

create trigger units_touch_updated_at
  before update on public.units
  for each row execute procedure public.touch_updated_at();

-- --- Unit variants (sprint / standard / mastery) ---------------------------

create table public.unit_variants (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units(id) on delete cascade,
  variant_type unit_variant_type not null,
  concept_body jsonb not null,
  concept_duration_min integer not null,
  example_count integer not null default 3,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (unit_id, variant_type)
);

create index unit_variants_unit_idx on public.unit_variants (unit_id);

create trigger unit_variants_touch_updated_at
  before update on public.unit_variants
  for each row execute procedure public.touch_updated_at();

-- --- Concept i18n cache (on-demand render) ---------------------------------

create table public.unit_concepts_i18n (
  id uuid primary key default gen_random_uuid(),
  unit_variant_id uuid not null references public.unit_variants(id) on delete cascade,
  source_language text not null,
  rendered_body jsonb not null,
  rendered_at timestamptz not null default now(),
  model_used text,
  token_cost integer,
  unique (unit_variant_id, source_language)
);

create index unit_concepts_i18n_lookup_idx
  on public.unit_concepts_i18n (unit_variant_id, source_language);

-- --- Quiz questions ---------------------------------------------------------

create table public.unit_quiz_questions (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units(id) on delete cascade,
  question_i18n jsonb not null,
  choices jsonb not null,
  correct_index integer not null check (correct_index between 0 and 9),
  explanation_i18n jsonb not null,
  order_index integer not null,
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  created_at timestamptz not null default now(),
  unique (unit_id, order_index)
);

create index unit_quiz_questions_unit_idx
  on public.unit_quiz_questions (unit_id, order_index);

-- --- Practice items ---------------------------------------------------------

create table public.unit_practice_items (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units(id) on delete cascade,
  item_type practice_item_type not null,
  payload jsonb not null,
  required_tier subscription_tier not null default 'free',
  min_track_variant unit_variant_type,
  order_index integer not null,
  created_at timestamptz not null default now(),
  unique (unit_id, order_index)
);

create index unit_practice_items_unit_idx
  on public.unit_practice_items (unit_id, order_index);

-- --- User track enrollment --------------------------------------------------

create table public.user_track_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  language language_code not null,
  track_id uuid not null references public.tracks(id) on delete restrict,
  parent_type parent_type_kind not null,
  parent_id uuid not null,
  is_active boolean not null default true,
  enrolled_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, language, parent_type, parent_id)
);

create index user_track_progress_user_idx
  on public.user_track_progress (user_id, is_active);

-- --- User unit progress -----------------------------------------------------

create table public.user_unit_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  unit_id uuid not null references public.units(id) on delete cascade,
  status unit_progress_status not null default 'locked',
  variant_used unit_variant_type,
  quiz_score numeric(4, 2),
  quiz_attempts integer not null default 0,
  practice_completions jsonb not null default '{}'::jsonb,
  started_at timestamptz,
  completed_at timestamptz,
  last_seen_at timestamptz not null default now(),
  unique (user_id, unit_id)
);

create index user_unit_progress_user_status_idx
  on public.user_unit_progress (user_id, status);
create index user_unit_progress_unit_idx
  on public.user_unit_progress (unit_id);

-- --- User onboarding answer -------------------------------------------------

create table public.user_onboarding_answers (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  motivation motivation_answer not null,
  recommended_track_id uuid not null references public.tracks(id) on delete restrict,
  recommended_pack_or_level_type parent_type_kind not null,
  recommended_pack_or_level_id uuid not null,
  selected_pack_or_level_id uuid,
  answered_at timestamptz not null default now()
);

-- --- Row Level Security -----------------------------------------------------

alter table public.tracks enable row level security;
alter table public.scenario_packs enable row level security;
alter table public.cefr_levels enable row level security;
alter table public.units enable row level security;
alter table public.unit_variants enable row level security;
alter table public.unit_concepts_i18n enable row level security;
alter table public.unit_quiz_questions enable row level security;
alter table public.unit_practice_items enable row level security;
alter table public.user_track_progress enable row level security;
alter table public.user_unit_progress enable row level security;
alter table public.user_onboarding_answers enable row level security;

-- Catalog tables — authenticated read only. Service role handles writes.
create policy "auth_read" on public.tracks
  for select using (auth.role() = 'authenticated');

create policy "auth_read" on public.scenario_packs
  for select using (auth.role() = 'authenticated' and is_active);

create policy "auth_read" on public.cefr_levels
  for select using (auth.role() = 'authenticated' and is_active);

create policy "auth_read" on public.units
  for select using (auth.role() = 'authenticated' and is_active);

create policy "auth_read" on public.unit_variants
  for select using (auth.role() = 'authenticated');

create policy "auth_read" on public.unit_concepts_i18n
  for select using (auth.role() = 'authenticated');

create policy "auth_read" on public.unit_quiz_questions
  for select using (auth.role() = 'authenticated');

create policy "auth_read" on public.unit_practice_items
  for select using (auth.role() = 'authenticated');

-- User-owned tables.
create policy "owner_all" on public.user_track_progress
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "owner_all" on public.user_unit_progress
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "owner_all" on public.user_onboarding_answers
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- --- Onboarding recommendation helper --------------------------------------
--
-- Given a motivation answer, returns the recommended (parent_type, parent_id).
-- Used by the /api/onboarding/finalize endpoint.

create or replace function public.recommend_package_for_motivation(
  p_motivation motivation_answer,
  p_language language_code default 'en'
)
returns table (
  track_code track_code,
  parent_type parent_type_kind,
  parent_id uuid
) as $$
begin
  -- Hedef paketleri kontrol
  return query
  select
    'hedef'::track_code,
    'scenario_pack'::parent_type_kind,
    sp.id
  from public.scenario_packs sp
  where sp.is_active
    and p_motivation = any(sp.recommended_for_motivations)
  order by sp.order_index
  limit 1;

  if found then return; end if;

  -- Akademi kademesi kontrol (motivation komple/yurtdisi/medya için)
  return query
  select
    'akademi'::track_code,
    'cefr_level'::parent_type_kind,
    cl.id
  from public.cefr_levels cl
  where cl.is_active
    and p_motivation = any(cl.recommended_for_motivations)
  order by cl.order_index
  limit 1;

  if found then return; end if;

  -- Fallback: Akademi A1
  return query
  select
    'akademi'::track_code,
    'cefr_level'::parent_type_kind,
    cl.id
  from public.cefr_levels cl
  where cl.code = 'A1'
  limit 1;
end;
$$ language plpgsql stable;

-- --- End --------------------------------------------------------------------
