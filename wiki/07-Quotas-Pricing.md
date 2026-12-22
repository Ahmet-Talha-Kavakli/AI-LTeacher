# 07 · Quotas + Pricing

> **⚠️ İki-track revizyonu bekliyor.** [[11-Curriculum-Design]] vizyonuyla mevcut quota yapısı iki-track modeliyle uyumlu değil. Aşağıdaki "current" bölümü V0 pre-pivot durumu — Batch F'te (pricing revision batch) yeniden düzenlenecek. Yeni taslak sayaçlar bu dosyanın sonunda.

## Pricing philosophy

**No feature is unlimited at any tier.** Free is a "taste" (founder's words: *ağıza parmak bal*). Paid tiers are cost-capped so that AI spend stays under ~50% of subscription revenue.

This is the core defense against power-user abuse and runaway costs.

## Tier limits (current — pre-pivot)

Defined in [packages/shared/src/quotas.ts](../packages/shared/src/quotas.ts):

| Feature | Free | Plus | Pro |
|---|---|---|---|
| Sesli tutor (saniye/gün) | 5 dk (300) | 30 dk (1800) | 120 dk (7200) |
| Video avatar (saniye/gün) | 0 | 5 dk (300) | 30 dk (1800) |
| Yazılı mesaj (gün) | 30 | 500 | 5000 |
| Ders başlatma (gün) | 3 | 25 | 100 |
| Görsel üretim (gün) | 0 | 10 | 50 |
| Özel karakter üretimi (gün) | 0 | 0 | 3 |

These will tune based on observed cost-per-user once we have real traffic.

## Expected per-tier economics

| Tier | Subscription | AI cost (typical user) | Margin |
|---|---|---|---|
| Free | $0 | ~$0.50/month | viral investment |
| Plus | $9.99 | ~$3–4/month | ~$6 |
| Pro | $19.99 | ~$10–12/month | ~$8 |

Power users will push the upper bounds, but daily caps prevent any single user from blowing through more than the tier budget allows.

## Enforcement — `consume_quota` RPC

PostgreSQL function in `supabase/migrations/20260521000003_quotas_and_avatar_pool.sql`:

```sql
consume_quota(p_user_id, p_feature, p_amount, p_cap) RETURNS boolean
```

Behavior:
1. Locks the user's `user_quotas` row (creates one if absent).
2. If `quota_date < current_date` → resets all counters.
3. Returns false if `current + amount > cap`. No mutation in this branch.
4. Otherwise increments the relevant counter, returns true.

All atomic in a single transaction. No race conditions even under concurrent requests.

## Server wrapper — [lib/quota.ts](../apps/web/lib/quota.ts)

`consume(userId, feature, amount = 1, tier?)` — calls the RPC. On false, returns `{ ok: false, tier, feature, cap }`.

`quotaExceededResponse(tier, feature, cap)` — returns 402 with:
```json
{
  "error": "quota_exceeded",
  "tier": "free",
  "feature": "tutorMessages",
  "cap": 30,
  "suggestion": "upgrade_plus"
}
```

`getQuotaStatus(userId)` — returns the user's tier, today's usage, and the full limits map. Used by `/api/quota/status`.

## Endpoint coverage

| Endpoint | Quota consumed |
|---|---|
| `POST /api/tutor/chat` | `tutorMessages` += 1 per message |
| `POST /api/tutor/voice-token` | none upfront; gates only if `remaining < 30s` |
| `POST /api/tutor/voice-end` | `voiceSeconds` or `videoSeconds` += reported duration |
| `POST /api/images/generate` | `imageGenerations` += 1 |
| `POST /api/avatar/generate` | `customAvatarGenerations` += 1 (Pro only — Free/Plus get cap=0 short-circuit) |
| `POST /api/placement/start` / `/submit` | not gated (one-time per language enrollment) |

## Mobile awareness

`hooks/use-quota-status.ts` fetches `/api/quota/status` and exposes:
- `data.usage` — current day's counters
- `data.limits` — tier's caps
- `data.moderation` — strike count, cooldown level, cooldown_until
- `refresh()` — manual reload

The chat screen polls this on mount and after each `onFinish` from `useChat`. Future: surface "5/30 mesaj kaldı" indicators on every quota-gated screen.

## Cooldown vs quota — distinct systems

| | Quota exceeded | Moderation cooldown |
|---|---|---|
| Trigger | Daily counter hits cap | 3 strikes in current cycle |
| HTTP status | 402 | 403 |
| User can resume | Tomorrow (auto-reset) or upgrade tier | After cooldown_until |
| Mobile UX | Inline error + upsell card (TODO) | Full-screen cooldown card with timer |
| Scope | Per-feature | Whole tutor chat (lessons/leaderboard still work) |

Both check happen at the start of `/api/tutor/chat`: cooldown first (cheap DB read), then quota (RPC), then moderation (network call to OpenAI).

## RevenueCat integration (planned)

`react-native-purchases` is not installed yet — it was removed on 2026-12-22 because its pinned RevenueCat pod did not compile under Xcode 26 and nothing imported it. Install the then-current SDK when wiring this flow:

1. User opens `Profil → Abonelik` → RevenueCat paywall
2. On purchase, RevenueCat webhook updates `profiles.subscription_tier`
3. Next API call: `getTier()` returns the new tier → new caps apply immediately

Apple Developer account is the blocker.

---

# İki-track quota taslağı (V1'de revize edilecek)

Mevcut sayaç seti (`voiceSeconds`, `videoSeconds`, `tutorMessages`, `lessonsStartedToday`, `imageGenerations`, `customAvatarGenerations`) iki-track modeliyle uyumlu değil çünkü:

1. **Lesson** kavramı yerini **Unit**'e bıraktı — Hedef ve Akademi'deki üniteler farklı ekonomik davranırlar
2. **Practice modules** (drill/writing/reading/listening) her biri farklı AI maliyeti yaratır — ayrı sayılmalı
3. **Concept i18n render** cache miss'te Opus çağrısı yapar — bu maliyet paket tier'ıyla değil, dil çeşitliliğiyle ilgili → user quota değil, system-level cost

## Önerilen yeni sayaç seti

| Sayaç | Reset periyodu | Açıklama |
|---|---|---|
| `hedefUnitsPerDay` | daily | Hedef paketlerinden gün başına yeni ünite başlatma |
| `akademiUnitsPerDay` | daily | Akademi ünitelerinden gün başına yeni ünite başlatma |
| `quizAttemptsPerDay` | daily | Ünite quiz denemesi — her ünitede geçmek için maksimum tekrar |
| `voiceMinutesPerDay` | daily | ElevenLabs voice tutor kullanımı (dakika) |
| `writingReviewsPerWeek` | weekly | AI-graded writing task submission |
| `readingAssignmentsPerWeek` | weekly | Reading task tamamlama |
| `listeningPerWeek` | weekly | VOA/podcast dinleme aktiviteleri |
| `videoSecondsPerDay` | daily | Video avatar süresi (V2+ feature) |
| `customAvatarGenerationsPerDay` | daily | Meshy custom avatar (Pro-only) |

Reset stratejisi: `consume_quota` RPC'sini `p_period` parametresi (`daily` | `weekly`) alacak şekilde genişlet. `user_quotas` tablosuna `quota_week` kolonu eklenir (`date_trunc('week', now())::date`).

## Taslak tier tabloları — Batch F'te finalize

⚠️ **Aşağıdaki sayılar TBD (to-be-determined)**. Gerçek trafik + AI birim maliyeti kalibrasyonu için placeholder.

| Feature | Free | Plus | Pro |
|---|---|---|---|
| Hedef ünitesi/gün | 2 | 8 | 30 |
| Akademi ünitesi/gün | 1 | 5 | 20 |
| Quiz denemesi/gün | 10 | 40 | 200 |
| Sesli tutor (dk/gün) | 5 | 30 | 120 |
| Yazma değerlendirme/hafta | 0 | 5 | 25 |
| Okuma görevi/hafta | 2 | 15 | 60 |
| Dinleme aktivitesi/hafta | 2 | 15 | 60 |
| Video avatar (sn/gün) | 0 | 300 | 1800 |
| Özel karakter (gün) | 0 | 0 | 3 |

Tier fiyatlandırması Batch F'te tekrar konuşulur — mevcut $9.99/$19.99 bu yeni sayaç setine göre yeniden değerlendirilir. Yıllık plan indirimi (%30-40) o batch'te eklenir.

## Yeni ekonomik gerçeklik

İki-track modeli AI maliyet yapısını değiştirdi:

**Daha ucuz** (V0'a göre):
- Unit content **pre-generated + cache**'lenmiş → yeni kullanıcıya sıfır AI maliyeti
- Quiz soruları statik → sıfır AI maliyeti
- Drill'ler statik → sıfır AI maliyeti

**Daha pahalı** (V0'a göre):
- Voice tutor **role-play mode** (Hedef) ve **lesson companion mode** (Akademi) sistem prompt'ı ünite başına özelleştirilir → context window artar, cache hit oranı düşer
- AI-graded writing → Opus 4.7 üzerinden ~$0.20/değerlendirme (~2500 output token)
- Concept i18n on-demand render → source language başına ünite başına ~1 kez ($0.10-0.30) — sonra sonsuza dek cache

**Beklenen tipik kullanıcı ekonomileri (Batch F'te ölçülecek)**:

| Tier | Subscription | Tahmini AI cost | Beklenen margin |
|---|---|---|---|
| Free | $0 | ~$0.30/ay | viral yatırım |
| Plus | $9.99 | ~$3-5/ay | ~$5-7 |
| Pro | $19.99 | ~$10-14/ay | ~$6-10 |

Yıllık plan margin'i ~%20 daha yüksek (customer LTV artıyor, marketing amortize oluyor).

## Onboarding'de "gratis first taste"

Kullanıcı hangi paketi seçerse seçsin, ilk ünite tam açık — ilk ünite bitirilmesi kritik onboarding metriği. Free tier'ın günlük kotası dolsa bile "hoş geldin ünitesi" muaf.

Detay: `user_track_progress.enrolled_at`'ten sonraki ilk ünite `is_welcome_unit = true` işaretlenir. `consume_quota` bu case'i özel handle eder.

## Bağlantılar

- [[02-Database-Schema#user_quotas]] — mevcut schema
- [[11-Curriculum-Design#hibrit-içerik-stratejisi]] — pre-generation content stratejisi cost savings sebebi
- [[10-Security]] — payment method + Apple Developer account gereksinimleri
