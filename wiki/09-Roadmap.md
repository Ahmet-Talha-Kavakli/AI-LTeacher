# 09 · Roadmap

Living checklist. Updated 2026-07-09.

Suno artık iki-track profesyonel öğretim uygulaması. Vizyon dokümanı: [[11-Curriculum-Design]]. Bu roadmap fazların zaman planı ve hangi track parçasının ne zaman geleceğini gösterir.

## Faz özeti

| Faz | Kapsam | Hedef sürüm |
|---|---|---|
| **V1** | Hedef (4 paket) + Akademi (A1) + voice tutor + TR/ES source | İlk store submission |
| **V1.5** | Akademi A2 + AR source (RTL) + Sınav Hazırlık paketi genişleme | Store update |
| **V2** | Akademi B1-B2 + target dili olarak ES eklenmesi + ZH source | Market genişleme |
| **V3** | Akademi C1 + FR/DE/IT target + native speaker QA hattı | Uzun vadeli |

Ship kararı: **hiçbir faz yarım release edilmez**. Her faz tam paketlenip çıkarılır ([[feedback_product_decisions_v1]] memory).

## ✅ Done

### Infrastructure
- Monorepo (pnpm + Turborepo) with `apps/web`, `apps/mobile`, `packages/shared`
- TypeScript strict everywhere
- Git repo pushed to [github.com/Ahmet-Talha-Kavakli/AI-LTeacher](https://github.com/Ahmet-Talha-Kavakli/AI-LTeacher)
- `.env.local` gitignored, `.env.example` committed with placeholders

### Backend
- Next.js 16 (Turbopack) on Vercel-ready setup
- Supabase wired (project `hhocxlqgsdgbhcruyphp`, eu-central-1)
- 6 migrations applied (see [[02-Database-Schema]])
- Atomic `consume_quota` RPC
- RLS on all user-owned tables
- Leaderboard views (global, weekly)
- Auth trigger creates profile on signup
- 17 achievement rows seeded
- 90 placement questions seeded via Opus

### Mobile app
- Bundle `com.suno.app`, Metro port 8082, `expo-dev-client` baked
- Brand: Suno + coral palette + speech-bubble logo + Sora font
- Native iOS tabs via `react-native-bottom-tabs` (real UITabBarController)
- 5 tabs: Öğren, Pratik, Öğretmen, Lider, Profil
- Welcome screen with anonymous + email sign-in
- Onboarding (eski akış): language → accent → 15-question placement → result
- Profile screen with sign-out
- Anonymous user auto-deletion on sign-out

### Tutor — text
- gpt-4o-mini streaming chat
- AI SDK v6 `useChat` with `expo/fetch` for proper RN streaming
- Suggestion chips on empty state
- Typing indicator, message bubbles
- Defensive user_languages write covers placement API failures
- Global 401 handler auto-recovers stale sessions

### Cost + safety
- Model tiering locked: gpt-4o-mini (tutor), Haiku 4.5 (placement/grading), Opus 4.7 (dev-only)
- Anthropic prompt caching on Opus calls
- OpenAI moderation API with per-category thresholds
- 3-strike escalating tone (playful → firm → cooldown)
- Progressive cooldown 15m → 1h → 6h → 24h
- 7-day self-heal
- Cooldown card UI with countdown + alternative-nav CTAs
- `moderation_events` audit log
- Quota system: tier limits in shared package, server enforcement via RPC, mobile fetches `/api/quota/status`

### i18n (v0)
- `expo-localization` + custom i18n helper
- Locale detection at first launch, override in Settings
- Turkish + English UI strings

### Docs
- Full wiki at `wiki/` (this folder)
- Memory system at `~/.claude/projects/.../memory/`

## 🚧 In progress

### Two-track architecture (V1 ana odak)
Curriculum vizyon dokümanı yazıldı ([[11-Curriculum-Design]]). Sıra:

- [x] Vizyon + naming (Hedef / Akademi) + paket listesi
- [x] Ünite anatomisi (concept / quiz / practice, 3 concept varyantı)
- [x] Hibrit içerik stratejisi + kaynak lisansları
- [x] Multi-language skeleton + on-demand render mimarisi
- [ ] **Batch B** — DB schema tasarımı ([[02-Database-Schema]]) + Supabase migration
- [ ] **Batch C** — Content generation script + ilk paketin (Sokak Dili, 5 ünite) seed'i + Akademi A1 ilk ünitesi
- [ ] **Batch D** — Mobile onboarding yeni akış + package browse + unit player + voice tutor tamamlama

### Voice tutor — ElevenLabs
Backend hazır, mobile stub. Batch D'de tamamlanır.

- [x] 3 ElevenLabs Conversational AI agent (EN, ES, DE) — env'e set
- [x] 8 voice ID (US, GB, SCT, AU, ES-ES, ES-MX, DE-DE, DE-AT) — env'e set
- [x] `ELEVENLABS_*` env vars filled
- [x] `POST /api/tutor/voice-token` — signed URL üretimi + quota gate
- [x] `POST /api/tutor/voice-end` — süre bookkeeping
- [ ] Mobile `voice.tsx` tamamla: signed URL fetch → ElevenLabs Conversational SDK → mic permission → session timer → disconnect'te `/voice-end`
- [ ] OpenAI moderation on transcripts (post-session)
- [ ] Hedef paketleri için "role-play mode" prompt injection
- [ ] Akademi üniteleri için "lesson companion mode" prompt injection

## 📋 Backlog — V1 kapsamı

### Onboarding revizyonu
- [ ] Yeni "Bu dili neden öğreniyorsun?" ekranı — 7 baloncuk (bkz. [[04-Mobile-App#onboarding]])
- [ ] Placement quiz'in ardından paket öneri ekranı
- [ ] Paket seçimi (default = önerilen, kullanıcı istediğini seçebilir)
- [ ] `user_onboarding_answers` tablosuna kayıt

### Learn tab
- [ ] Seçilen paketin ünite listesi
- [ ] İlerleme göstergesi (X/N ünite bitti)
- [ ] Kilitli/açık ünite state'leri (bir önceki tamamlanınca sıradaki açılır)

### Unit Player
- [ ] 3-phase progression indicator (Anlatım → Kontrol → Pratik)
- [ ] Concept ekranı — markdown render + örnek diyalog + native ses playback
- [ ] Quiz ekranı — anında geri bildirim + neden yanlış açıklaması
- [ ] Practice module list — pakete göre kilit/açık

### Content
- [ ] Sokak Dili paketi (Hedef) — 18 ünite (V1 örnek olarak 5 ile başla)
- [ ] Profesyonel paketi (Hedef) — 20 ünite
- [ ] Yolcu paketi (Hedef) — 15 ünite
- [ ] Akademi A1 — 12 ünite

### Source language
- [ ] TR ve ES i18n string dosyaları tam kapsamlı
- [ ] Skeleton render — `unit_concepts_i18n` cache tablosu + fetch logic

### Leaderboard
- [ ] Replace mobile sample data with real `/api/leaderboard` endpoint
- [ ] Computed views are in place (`leaderboard_global`, `leaderboard_weekly`)
- [ ] Mobile shows top 100 + own rank

### Quota UI polish
- [ ] Inline indicators ("5/30 mesaj kaldı") on chat/practice screens
- [ ] Paywall card when quota exceeded with "Yarın yenilenir / Plus'a geç"
- [ ] İki-track için yeni quota kategorileri ([[07-Quotas-Pricing]])

### Streak
- [ ] Daily streak increment on first activity
- [ ] Streak recovery mekanizması (Plus+)

Hearts kaldırıldı — bkz. [[feedback_product_decisions_v1]].

## 📋 Backlog — V1.5

### Sınav Hazırlık paketi (Hedef)
- [ ] TOEFL Speaking task types
- [ ] IELTS Writing task 1 + task 2 templates
- [ ] Cambridge FCE/CAE mock exam mode

### Akademi A2
- [ ] 15 ünite content
- [ ] Reading tasks (VOA Learning English tabanlı)
- [ ] Writing tasks (AI-graded)

### AR source language (RTL)
- [ ] RTL layout desteği (`I18nManager.forceRTL`)
- [ ] Font stack: Amiri / Cairo
- [ ] Sağdan sola tab bar, pagination, gestures
- [ ] Arabic string dosyaları

### Native speaker QA hattı
- [ ] Sözleşmeli EN + ES + TR native speaker (freelance)
- [ ] Notion review dashboard (ünite queue + approve/reject workflow)

## 📋 Backlog — V2

### Akademi B1 + B2
- [ ] B1 — 18 ünite (koşul cümleleri, passive voice, reported speech)
- [ ] B2 — 20 ünite (complex noun phrases, cleft sentences, register switching)
- [ ] Gerçek dinleme materyali (VOA + CC podcast pipeline)

### Target dili olarak ES
- [ ] Placement quiz ES için seed
- [ ] Hedef paketleri ES çevirisi + native ses kaydı
- [ ] Akademi A1-A2 ES

### ZH source language
- [ ] Han character font stack
- [ ] Non-Latin script UI test suite

### Avatar (Meshy)
- [ ] Generate 8–12 Pixar characters via Meshy, manually curate
- [ ] Upload GLBs to Supabase Storage
- [ ] Insert into `avatar_pool`
- [ ] Mobile avatar picker in onboarding (after placement) and in Profil
- [ ] Pro tier: custom Meshy generation via `/api/avatar/generate`

### Apple Sign-In + monetization
- [ ] Founder opens Apple Developer account
- [ ] Bundle ID negotiated with Apple (likely keep `com.suno.app`)
- [ ] Wire `expo-apple-authentication` → Supabase `signInWithIdToken`
- [ ] RevenueCat integration: paywall, webhook → `subscription_tier` update

### Adaptive placement (V1.1 stretched to V2)
- [ ] Move placement to adaptive routing (A2 → harder/easier next)
- [ ] Include C1 questions in adaptive pool
- [ ] Confidence interval estimation

## 📋 Backlog — V3 ve sonrası

- Akademi C1 (~22 ünite)
- Target dili olarak FR + DE + IT
- Japanese (kanji + kana script sistemi)
- Multiplayer real-time quiz battles (Supabase Realtime)
- Push notifications (streak reminders, leaderboard)
- Friends + social feed
- Photoreal video avatars (Tavus/HeyGen) for Pro
- Web dashboard for content authors (Notion'dan geçiş)
- Admin panel for moderation review
- Self-hosted Whisper for on-device pronunciation scoring at scale
- Image generation (FAL) surface — lesson scene illustrations

## 🐞 Known issues

| Issue | Severity | Plan |
|---|---|---|
| Placement rationale shown in English, UI in Turkish | Low | Have model return Turkish rationale (instruction tweak) |
| "Suno ile Açılsın mı?" dialog on fresh install | Low | iOS 17+ system behavior; one tap then remembered |
| 0 mobile UI for image generation | Low | V3'e ertelendi — lesson player önce |
| AI keys exposed in chat | High (pre-prod) | See [[10-Security]] rotation plan |
| Supabase project auto-pause after 7 days inactive | Medium | Payment method güncellemesi + iCloud dolu sorunu — bkz. [[project_security_rotate]] memory |
| `.obsidian/` untracked in git | Cosmetic | `.gitignore`'a eklenecek |
