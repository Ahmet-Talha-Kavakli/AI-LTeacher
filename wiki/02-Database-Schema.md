# 02 · Database Schema

Supabase project `hhocxlqgsdgbhcruyphp` (eu-central-1). All migrations live in `supabase/migrations/` and are applied via Supabase CLI.

## Migrations applied

| File | What it adds |
|---|---|
| `20260521000001_init_schema.sql` | Enums + core tables (profiles, user_languages, placement_results, lessons, user_lesson_progress, xp_events, tutor_sessions, achievements, user_achievements) + RLS + leaderboard views + auth trigger |
| `20260521000002_seed_achievements.sql` | 17 starter achievements (streaks, level milestones, first voice, top-100, etc.) |
| `20260521000003_quotas_and_avatar_pool.sql` | `user_quotas`, `consume_quota` RPC, `avatar_pool`, `user_avatars`, `selected_avatar_id` on profiles |
| `20260521000004_placement_questions.sql` | `placement_questions` table (seeded separately) |
| `20260521000006_strikes_moderation.sql` | Strike columns on profiles + `moderation_events` audit log |

(Migration `...005` was reserved and skipped to avoid collision during dev.)

## Enums

- `cefr_level`: A1, A2, B1, B2, C1, C2
- `language_code`: en, es, de
- `accent_code`: en-US, en-GB, en-SCT, en-AU, es-ES, es-MX, de-DE, de-AT
- `lesson_type`: vocab, grammar, listening, speaking, reading, writing, conversation (legacy — [[11-Curriculum-Design]] iki-track mimarisiyle terkedilecek, `unit_practice_items.item_type` yerini alır)
- `subscription_tier`: free, plus, pro
- `track_code` (yeni, V1 migration): `hedef`, `akademi`
- `scenario_pack_code` (yeni): `profesyonel`, `yolcu`, `sokak_dili`, `sinav_hazirlik`
- `unit_variant_type` (yeni): `sprint`, `standard`, `mastery`
- `practice_item_type` (yeni): `drill`, `conversation_role`, `reading_task`, `writing_task`, `listening`
- `motivation_answer` (yeni): `is`, `sinav`, `seyahat`, `yurtdisi`, `gunluk`, `medya`, `komple` — onboarding baloncuk kodları

## Tables

### `profiles`

User-facing identity + gamification + moderation state. PK references `auth.users(id)` with cascade.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | FK to auth.users |
| `username` | text unique | nullable (anonymous users have none) |
| `display_name` | text | seeded from email or "User" |
| `avatar_url` | text | optional |
| `native_language` | language_code | optional |
| `subscription_tier` | subscription_tier | default 'free' |
| `total_xp` | int | indexed for leaderboard |
| `current_streak` / `longest_streak` | int | |
| `last_active_date` | date | |
| `hearts` | int | default 5 |
| `hearts_refill_at` | timestamptz | |
| `selected_avatar_id` | uuid | FK avatar_pool, nullable |
| **Moderation columns:** | | |
| `strike_count` | int | current cycle count |
| `cooldown_until` | timestamptz | NULL = no cooldown |
| `cooldown_level` | int | 0–4, decides next cooldown duration |
| `last_strike_at` | timestamptz | for 7-day self-heal |
| `created_at` / `updated_at` | timestamptz | trigger-maintained |

RLS: public read, owner write.

### `user_languages`

Which languages the user is learning + their CEFR level + chosen accent.

| Column | Type | |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | uuid | FK profiles, cascade |
| `language` | language_code | |
| `accent` | accent_code | |
| `current_level` | cefr_level | from placement, updates as user progresses |
| `target_level` | cefr_level | optional goal |
| `is_primary` | bool | one per user |
| `enrolled_at` | timestamptz | |

Unique on (user_id, language). RLS: owner-only.

Written by both server (placement/submit) and mobile (defensive after placement) via upsert on conflict.

### `placement_results`

Audit trail of placement attempts.

| Column | Type | |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | uuid | |
| `language` | language_code | |
| `level` | cefr_level | |
| `confidence` | numeric(3,2) | |
| `raw_answers` | jsonb | |
| `rationale` | text | |
| `created_at` | timestamptz | |

### `placement_questions`

Static question bank — 90 questions (30/language × 5/CEFR-level: 2 grammar + 2 vocabulary + 1 context).

| Column | Type | |
|---|---|---|
| `id` | text PK | e.g. `en_b1_grammar_<runtag>_0` |
| `language` | language_code | |
| `difficulty` | cefr_level | |
| `category` | text | check: grammar / vocabulary / context |
| `prompt` | text | stem in target language |
| `options` | jsonb | 4 strings |
| `correct_answer` | text | matches one of `options` verbatim |
| `explanation` | text | English, shown after answer |

Seeded once via `apps/web/scripts/seed-placement-questions.ts` (Opus 4.7 generation, ~$1.20 one-time cost).

RLS: authenticated read.

### `lessons`

Lesson catalog. Currently **empty** — needs seed script.

| Column | Type | |
|---|---|---|
| `id` | uuid PK | |
| `language`, `level`, `unit_number`, `lesson_number` | | unique together |
| `type` | lesson_type | |
| `title`, `description` | text | |
| `xp_reward`, `estimated_duration_seconds` | int | |
| `content` | jsonb | flexible per lesson_type |
| `is_premium` | bool | |

### `user_lesson_progress`

Per-user per-lesson state.

Status: `locked | available | in_progress | completed | mastered`. Tracks score, attempts, timestamps.

### `xp_events`

Append-only log of XP awards. Source of truth for weekly leaderboard.

### `tutor_sessions`

Audit of AI tutor interactions (text / voice / video). Topic + transcript jsonb + duration.

### `achievements` + `user_achievements`

17 seeded achievements; user earnings tracked per (user_id, achievement_id).

### `user_quotas`

Daily counters per user. Auto-resets via `consume_quota` RPC on date rollover.

| Column | Type | |
|---|---|---|
| `user_id` | uuid PK | |
| `quota_date` | date | when these counters were last reset |
| `voice_seconds_used` | int | |
| `video_seconds_used` | int | |
| `tutor_messages_used` | int | |
| `lessons_started_today` | int | |
| `image_generations_used` | int | |
| `custom_avatar_generations_used` | int | |

### `avatar_pool` + `user_avatars`

`avatar_pool` is the shared character library (Meshy-generated, one-time, served to all users). `user_avatars` is per-user Pro-tier custom generations.

### `moderation_events`

Append-only audit log of every flagged user message.

| Column | |
|---|---|
| `id` | uuid PK |
| `user_id` | who triggered it |
| `message_snippet` | first 200 chars |
| `category_scores` | jsonb full OpenAI scores |
| `triggered_category` | the one that crossed threshold |
| `triggered_score` | numeric(4,3) |
| `action` | `warn` or `cooldown` |
| `strike_at_time` | strike count snapshot |
| `cooldown_until` | if cooldown applied |
| `created_at` | timestamptz |

RLS: owner can read own events (transparency); only service role writes.

## RPCs

### `consume_quota(p_user_id, p_feature, p_amount, p_cap) → boolean`

Atomic check-and-increment. Returns true if increment fits, false otherwise. Auto-resets all counters on date rollover. Used by every quota-gated endpoint.

## Views

- `leaderboard_global` — all-time XP ranking (top + own rank by row_number)
- `leaderboard_weekly` — XP earned since `date_trunc('week', now())`

## Triggers

- `on_auth_user_created` → creates a profile row when a new auth.user is inserted
- `profiles_touch_updated_at` → maintains `updated_at`

---

# Yeni tablolar — V1 iki-track migration

Aşağıdaki tablolar Batch B'de tek migration olarak (`20260709000001_two_track_curriculum.sql`) uygulanacak. Legacy `lessons` + `user_lesson_progress` tabloları bir süre daha durur (backward compat), yeni içerik yeni tablolara yazılır.

## Track / Package / Level ağacı

### `tracks`

Sabit iki satırlı bir referans tablosu — track sabit, sonradan eklenmez.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `code` | `track_code` unique | 'hedef' \| 'akademi' |
| `title_i18n` | jsonb | `{"tr":"Hedef", "en":"Focus", "es":"Meta"}` |
| `description_i18n` | jsonb | kısa açıklama, kullanıcıya paket seçim ekranında gösterilir |

Seed data: iki row, migration'da INSERT.

### `scenario_packs` (Hedef altında)

Hedef paketleri — Profesyonel, Yolcu, Sokak Dili, Sınav Hazırlık.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `code` | `scenario_pack_code` unique | |
| `title_i18n` | jsonb | |
| `description_i18n` | jsonb | |
| `target_duration_weeks` | int | 4-10 arası, öneri süresi |
| `recommended_for_motivations` | text[] | onboarding motivation cevaplarından hangileri bu paketi önerir |
| `order_index` | int | UI'da gösterim sırası |
| `is_active` | bool | soft-disable |
| `created_at` | timestamptz | |

RLS: authenticated read.

### `cefr_levels` (Akademi altında)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `code` | `cefr_level` unique | A1 / A2 / B1 / B2 / C1 |
| `title_i18n` | jsonb | "A1 — Temel" vs |
| `description_i18n` | jsonb | |
| `unit_count_target` | int | pedagojik hedef (A1=12, A2=15, ...) |
| `cumulative_hours_estimate` | int | 40, 90, 180, 300, 450 |
| `order_index` | int | 1..5 |

Seed data: 5 row, migration'da INSERT (C2 hariç, V3+ için).

## Unit yapısı

### `units`

Bir kavramı öğreten atomik yapı taşı. Hedef veya Akademi'ye bağlı olabilir (polymorphic parent).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `parent_type` | text check ('scenario_pack','cefr_level') | polymorphic |
| `parent_id` | uuid | scenario_packs veya cefr_levels'a FK, mantıksal |
| `title_i18n` | jsonb | "Küçük konuşma", "Past simple" gibi |
| `concept_topic` | text | AI prompt için grammar/vocabulary key ("past_simple", "small_talk") |
| `concept_topic_desc` | text | founder notu — bu ünite tam olarak ne öğretir? |
| `order_index` | int | parent içinde sıralama |
| `estimated_duration_min` | int | user-facing süre tahmini |
| `xp_reward` | int | ünite tamamlama ödülü |
| `is_active` | bool | |
| `sources` | jsonb | atıf: `[{"name":"BC A1 Unit 7","url":"..."}]` |
| `created_at` / `updated_at` | timestamptz | |

Index: `(parent_type, parent_id, order_index)`.

FK constraint mantıksal, uygulamada validation: `parent_type='scenario_pack'` ise `parent_id` scenario_packs'te olmalı, aksi halde cefr_levels'te.

RLS: authenticated read, service role write (içerik pipeline'ı yazar).

### `unit_variants`

Bir ünitenin üç sürümü. Kullanıcı paketine göre hangi variant'ı göreceği [[07-Quotas-Pricing|paket kısıtlarıyla]] belirlenir.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `unit_id` | uuid FK units | cascade |
| `variant_type` | `unit_variant_type` | sprint/standard/mastery |
| `concept_body` | jsonb | markdown + slots + examples[] |
| `concept_duration_min` | int | 3-5 / 8-12 / 15 |
| `example_count` | int | 3 / 6 / 12 |
| `created_at` / `updated_at` | timestamptz | |

Unique: `(unit_id, variant_type)`. Bir ünite için her variant en fazla bir kere var.

`concept_body` şeması (JSONB):
```json
{
  "intro": "markdown text",
  "sections": [
    {"heading": "Kural", "body": "..."},
    {"heading": "Yaygın hatalar", "body": "..."}
  ],
  "examples": [
    {"en": "I went to the store yesterday.", "translation_slot": true},
    {"en": "She didn't answer the phone.", "translation_slot": true}
  ]
}
```

`translation_slot: true` = source language render'ında bu cümle çevrilmez, olduğu gibi gösterilir; çevrilecek yerler skeleton içindeki `{concept_summary}`, `{rule_explanation}` gibi placeholder'lar.

### `unit_concepts_i18n`

On-demand render cache. İlk kullanıcı için AI render edilir, sonrası cache hit.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `unit_variant_id` | uuid FK unit_variants | cascade |
| `source_language` | text | 'tr', 'es', 'ar', ... |
| `rendered_body` | jsonb | source language'a render edilmiş concept_body |
| `rendered_at` | timestamptz | |
| `model_used` | text | 'claude-opus-4-7' gibi (debug) |
| `token_cost` | int | maliyet audit |

Unique: `(unit_variant_id, source_language)`. Bkz. [[11-Curriculum-Design#multi-language-mimarisi]].

RLS: authenticated read, service role write (cache miss'te backend yazar).

### `unit_quiz_questions`

Ünite sonu kontrol sorusu. 5-10 soru bir ünitede.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `unit_id` | uuid FK units | cascade |
| `question_i18n` | jsonb | soru metni, source language'lara pre-translated |
| `choices` | jsonb | `[{"en":"...","i18n":{...}}, ...]` — 4 seçenek |
| `correct_index` | int | 0-3 |
| `explanation_i18n` | jsonb | doğru cevap sonrası açıklama, source language'lara pre-translated |
| `order_index` | int | soru sırası |
| `difficulty` | text | 'easy'/'medium'/'hard' |

RLS: authenticated read.

Neden `i18n` pre-translated (concept'in cache-render'lı olmasının aksine): quiz soruları kısa ve statik, ön çeviri makul; ayrıca soru render'ı için AI çağrısı user experience'ı yavaşlatır.

### `unit_practice_items`

Pratik modül tanımı. Ünite başına birden fazla practice item olabilir, her biri farklı tip.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `unit_id` | uuid FK units | cascade |
| `item_type` | `practice_item_type` | drill / conversation_role / ... |
| `payload` | jsonb | tipe göre değişir |
| `required_tier` | `subscription_tier` | drill='free', role_play='plus', writing='pro' vs |
| `min_track_variant` | `unit_variant_type` | mastery-only item ise 'mastery', ...+='standard' |
| `order_index` | int | |

`payload` tip başına:
- `drill`: `{prompts: [{stem, expected_response}]}`
- `conversation_role`: `{scenario, user_role, ai_role, opening_line, voice_agent_id}`
- `reading_task`: `{passage_source, difficulty, questions:[...]}`
- `writing_task`: `{prompt, target_word_count, rubric}`
- `listening`: `{audio_url, transcript, questions:[...]}`

## User progress + onboarding

### `user_track_progress`

Kullanıcının hangi track/pakette hangi üniteye kadar geldiği.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | uuid FK profiles cascade | |
| `language` | language_code | öğrenilen dil |
| `track_id` | uuid FK tracks | |
| `parent_type` | text | 'scenario_pack' | 'cefr_level' |
| `parent_id` | uuid | seçilen paket ya da kademe |
| `is_active` | bool | aynı anda bir aktif paket önerisi (ama kullanıcı ikinciyi de açabilir) |
| `enrolled_at` | timestamptz | |
| `completed_at` | timestamptz | tüm üniteler bittiğinde |

Unique partial: `(user_id, language, parent_type, parent_id)`.

RLS: owner-only.

### `user_unit_progress`

Ünite-bazlı ilerleme (eski `user_lesson_progress` yerine).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | uuid FK profiles cascade | |
| `unit_id` | uuid FK units | |
| `status` | text | 'locked' \| 'available' \| 'concept_done' \| 'quiz_passed' \| 'completed' |
| `variant_used` | `unit_variant_type` | kullanıcı hangi variant'la okudu |
| `quiz_score` | numeric(4,2) | son quiz sonucu, 0-1 |
| `quiz_attempts` | int | tekrar sayısı |
| `practice_completions` | jsonb | `{"drill": 3, "conversation_role": 1}` gibi |
| `started_at` / `completed_at` | timestamptz | |

Unique: `(user_id, unit_id)`.

RLS: owner-only.

Kilit mantığı: bir sonraki ünite `available` olur önceki `completed` olduğunda. İlk ünite paket enroll'unda `available` set edilir.

### `user_onboarding_answers`

Onboarding "neden öğreniyorsun?" cevabı + öneri sonucu.

| Column | Type | Notes |
|---|---|---|
| `user_id` | uuid PK FK profiles cascade | |
| `motivation` | `motivation_answer` | 7 kod'dan biri |
| `recommended_track_id` | uuid FK tracks | |
| `recommended_pack_or_level_type` | text | 'scenario_pack' \| 'cefr_level' |
| `recommended_pack_or_level_id` | uuid | |
| `selected_pack_or_level_id` | uuid | kullanıcı gerçek seçimi (öneri ile aynı olabilir, olmayabilir) |
| `answered_at` | timestamptz | |

RLS: owner-only.

## Migration sırası ve etkiler

Yeni tablolar mevcut `lessons` + `user_lesson_progress`'i bozmadan eklenir:

1. Yeni enum'lar create edilir
2. Track/pack/level referans tabloları + seed
3. Unit + variants + i18n + quiz + practice tabloları
4. User progress + onboarding tabloları
5. Legacy `lessons` unchanged — hala okunabilir, sadece yeni içerik yazılmaz

Rollback stratejisi: yeni tabloları drop et, legacy dokunulmadı. Riski düşük tutar.

Index'ler ve constraint'ler migration script'inde tanımlanır (Batch B çıktı olarak `.sql` dosyası).

## Migration list güncellenecek

Yeni migration file eklendiğinde yukarıdaki "Migrations applied" tablosuna satır ekle:

| File | What it adds |
|---|---|
| `20260709000001_two_track_curriculum.sql` | (Batch B'de yazılacak) — track/pack/level/unit yapısı |
