# 04 · Mobile App

`apps/mobile/` — Expo SDK 54, React Native 0.81, bundle `com.suno.app`, Metro on port **8082** (parallel to Lyra on 8081).

## Routing tree (expo-router)

```
app/
├── _layout.tsx                  ← Root: providers (QueryClient, Theme), fonts, Stack
├── (onboarding)/
│   ├── _layout.tsx
│   ├── index.tsx                ← Welcome (anonymous + email sign-in)
│   ├── sign-up.tsx              ← Email/password modal
│   ├── app-language.tsx         ← UI language pick (TR/ES/AR/EN)
│   ├── language.tsx             ← Target language pick (EN, V1'de tek)
│   ├── accent.tsx               ← Pick US/GB/SCT/AU etc.
│   ├── motivation.tsx           ← 🆕 "Bu dili neden öğreniyorsun?" — 7 baloncuk
│   ├── placement.tsx            ← 15-question quiz, fetched from /api/placement/start
│   ├── result.tsx               ← CEFR result + package recommendation
│   └── package-select.tsx       ← 🆕 Kullanıcı paket seçer (default = önerilen)
├── (tabs)/
│   ├── _layout.tsx              ← NativeBottomTabs (UITabBarController)
│   ├── learn.tsx                ← Selected package unit list + progress
│   ├── practice.tsx             ← Quick practice options + Online Düello stub
│   ├── tutor.tsx                ← Mode picker: Yazılı / Sesli / Video
│   ├── leaderboard.tsx          ← Top 100 + my rank (sample data only)
│   └── profile.tsx              ← Avatar, stats, settings, sign-out
├── unit/[id].tsx                ← 🆕 Unit Player modal (3-phase: concept → quiz → practice)
├── lesson/[id].tsx              ← Legacy placeholder — silinecek
├── settings/
│   └── app-language.tsx         ← Post-onboarding UI dili değişimi
└── tutor/
    ├── chat.tsx                 ← Yazılı sohbet — streaming gpt-4o-mini
    └── voice.tsx                ← Sesli sohbet (Batch D'de tamamlanacak)
```

Stack screen options registered in root `_layout.tsx`:
- `(onboarding)` and `(tabs)` as default groups
- `lesson/[id]`, `unit/[id]`, `tutor/chat` as `modal`
- `tutor/voice` as `fullScreenModal`

## Onboarding flow (yeni — Batch D'de implement)

Kullanıcı sign-up sonrası sırayla:

```
1. app-language      → UI/açıklama dili (device locale otomatik seçili gelir)
2. language          → Öğrenilecek dil (V1'de sadece EN — atlanabilir)
3. accent            → Aksan tercihi (US/GB/SCT/AU)
4. motivation        → 🆕 "Bu dili neden öğreniyorsun?" — 7 baloncuk (2 sıra)
5. placement         → Mevcut 15 soru
6. result            → CEFR seviyesi + paket önerisi + tüm paketlerin listesi
7. package-select    → Kullanıcı istediğini seçer, default = önerilen
   → (tabs)/learn'e yönlendirir
```

### Motivation ekranı — 7 baloncuk

Grid: 2 sıra, sıra başı 3-4 baloncuk. Her baloncuk emoji + kısa metin.

| Baloncuk | Kod (`motivation_answer`) | Öneri |
|---|---|---|
| 💼 İş için | `is` | Hedef: Profesyonel |
| 🎓 Sınav için | `sinav` | Akademi + Sınav Modu |
| ✈️ Seyahat için | `seyahat` | Hedef: Yolcu |
| 🌍 Yurt dışı için | `yurtdisi` | Akademi (B2 hedefli) |
| 💬 Günlük konuşma | `gunluk` | Hedef: Sokak Dili |
| 🎬 Film/dizi/müzik | `medya` | Akademi (dinleme ağırlıklı) |
| 📚 Dili baştan sona | `komple` | Akademi (full A1→C1) |

Cevap `user_onboarding_answers` tablosuna yazılır ([[02-Database-Schema#user_onboarding_answers]]).

### Result ekranı

Placement sonucu (örn: "Sen B1'e yakınsın") + öneri kartı ("Motivasyonuna göre sana **Hedef: Profesyonel** paketini öneriyoruz") + "Tüm paketleri gör" collapse. Kullanıcı öneriyi kabul edebilir veya "Farklı paket seçmek istiyorum" der.

### Package-select ekranı

Tüm mevcut paketler grid halinde, önerilen paket en üstte "Önerilen" etiketiyle. Her kart: title + description + tahmini süre + hangi seviyeye uygun. Kullanıcı seçim yapar → `user_track_progress`'e enroll yazılır → learn tab'e yönlendirilir.

Kritik: kullanıcı istediği paketi seçebilir, onboarding cevabı **yalnızca öneri**. [[feedback_product_decisions_v1]] "kullanıcıya seçim özgürlüğü" prensibiyle uyumlu.

## Unit Player (yeni — `app/unit/[id].tsx`)

Ünitenin uçtan uca deneyimi. 3 phase, üstte segmented progress indicator.

### Progress indicator (üstte, sabit)

```
[● Anlatım] — [○ Kontrol] — [○ Pratik]
```

Aktif faz filled, geçmiş faz check-mark, gelecek faz outline.

### Faz 1 — Anlatım

- Concept body markdown render (headings, code snippets, örnek diyaloglar)
- Örnek cümlelerin yanında ▶️ butonu — ElevenLabs sentezi ile playback
- Alt navigation: "Anladım" primary CTA → Kontrol'e geçer
- "Konsepti tekrar dinle" secondary — playback restart

Kullanıcı paketine göre variant otomatik seçilir:
- Hedef paketleri → `sprint` variant
- Akademi A1-A2 → `standard`
- Akademi B1+ → `mastery`

Source language render'ı [[11-Curriculum-Design#multi-language-mimarisi]] skeleton pattern ile fetch edilir. Cache miss'te ~2 sn spinner, sonra cache'lenir.

### Faz 2 — Kontrol Quiz

- 5-10 soru, tek soru per ekran
- Multiple choice (4 option)
- Cevap sonrası anında geri bildirim:
  - ✅ Doğru → yeşil highlight + "Devam" butonu
  - ❌ Yanlış → kırmızı highlight + doğru cevap gösterimi + açıklama + "Devam"
- Bitirdikten sonra skor gösterimi (X/N)
- Skor ≥ %60 → Pratik'e geçebilir. < %60 → "Konsepti tekrar oku" veya "Quiz'i tekrar dene" seçenekleri.

Cevaplar `user_unit_progress.quiz_score` ve `quiz_attempts`'a yazılır.

### Faz 3 — Pratik

Ünite için tanımlı `unit_practice_items` liste görünümü. Kullanıcının paketine ve tier'ına göre kilit/açık.

| Item tipi | Kim görebilir | UI |
|---|---|---|
| Drill | Hep açık | Card list — her drill 3-5 dk mini exercise |
| Konuşma rolü | Free için 1, Plus+ hepsini | "Voice tutor'la konuş" CTA → `tutor/voice` fullscreen modal ile role_play mode prompt injection |
| Okuma görevi | Akademi paketleri | Passage + comprehension quiz |
| Yazma görevi | Pro | Prompt + text editor + "AI değerlendir" |
| Gerçek dinleme | Akademi B1+ | VOA/podcast player + transcript + comprehension quiz |

Practice tamamlanma opsiyonel — quiz geçtikten sonra ünite `completed` sayılır, practice bonus XP verir.

## i18n

`lib/i18n.ts` — `react-i18next` wrapper. String dosyaları `locales/*.json`.

V1 kapsamı:
- `tr.json` — Türkçe, tam kapsam
- `en.json` — İngilizce fallback
- `es.json` — İspanyolca (V1'de eklenecek)

Locale detection:
1. Uygulama açılışında `expo-localization.getLocales()`
2. Device dili V1 sette (`tr`/`en`/`es`) → o dil seçilir
3. Değilse → `en` fallback
4. Kullanıcı Settings → App Language'den override edebilir; seçim SecureStore'a persist edilir

Onboarding'in `app-language` ekranı ilk kullanıcı deneyiminde bunu görünür kılar.

## Native iOS UI (no JS imitations)

| | Library | Wraps |
|---|---|---|
| Tab bar | `react-native-bottom-tabs` + `@bottom-tabs/react-navigation` | UITabBarController |
| Nav stack | `react-native-screens` native stack | UINavigationController |
| Icons | `expo-symbols` | SF Symbols |
| Alerts | `react-native` Alert | UIAlertController |
| Audio | `expo-audio` | AVAudioPlayer/Recorder |
| Video | `expo-video` | AVPlayer |
| Storage | `expo-secure-store` | Keychain |
| Auth | `expo-apple-authentication` | ASAuthorizationAppleIDProvider |
| Subscriptions | `react-native-purchases` (RevenueCat) | StoreKit |

Apple Native UI Requirement is a [[10-Security|locked decision]] — see also `feedback_apple_native` memory.

## Brand system

`apps/mobile/theme/index.ts`:
- `FONT`: Sora_400/500/600/700/800 (loaded via `@expo-google-fonts/sora`)
- `SPACING`: xs..xxxl scale
- `RADIUS`: sm..pill
- `TEXT`: display, title, heading, body, bodyMedium, callout, caption, button
- Colors imported from `@ailt/shared/brand`

Theme accessed via `useTheme()` hook ([apps/mobile/hooks/use-theme.ts](../apps/mobile/hooks/use-theme.ts)).

## UI primitives

Under `components/ui/`:
- `Screen` — SafeAreaView wrapper with optional scroll/padded
- `Text` — Sora-typed variant + color + align
- `Button` — primary/secondary/ghost, lg/md/sm, haptics
- `Card` — surface/accent variants
- `IconSymbol` — SF Symbol via expo-symbols (iOS) / vector-icons fallback

## State and data

| Concern | Approach |
|---|---|
| Auth session | `hooks/use-session.ts` — wraps `supabase.auth.onAuthStateChange` |
| Onboarding draft | `state/onboarding.ts` — Zustand store (language, accent, answers) |
| Primary language | `hooks/use-primary-language.ts` — queries `user_languages` |
| Quota + cooldown | `hooks/use-quota-status.ts` — fetches `/api/quota/status` |
| Server queries | TanStack Query (`QueryClientProvider` at root) — currently underused, available for future caching |
| API calls | `lib/api.ts` — wraps fetch, auto-attaches Bearer JWT, 401 handler |
| AI streaming | `@ai-sdk/react` `useChat` + custom `DefaultChatTransport` using `expo/fetch` |

## Chat screen specifics

`app/tutor/chat.tsx` is two components:
1. **Outer** — loads session + primary language. Renders splash/empty states.
2. **Inner `ChatBody`** — only mounts once both are loaded. Owns the `useChat` hook so transport is guaranteed configured.

Why this split: `useChat` initialized with a null transport silently falls back to `localhost/api/chat` and 404s. Lazy mount avoids it.

Other implementation notes:
- `expo/fetch` is mandatory for streaming (RN's default fetch doesn't expose `response.body` as a ReadableStream).
- KeyboardAvoidingView with iOS `padding` behavior.
- Suggestion chips on empty state.
- Typing indicator while `status === 'submitted' | 'streaming'`.
- `onFinish` refreshes quota status (catches strikes that just landed).
- Cooldown card replaces the entire chat UI when `quota.moderation.cooldownUntil` is set.

## Sign-out flow

`lib/auth-actions.ts` `signOut()`:
1. If `session.user.is_anonymous` → POST `/api/account/delete-if-anonymous` (best-effort)
2. `supabase.auth.signOut()` (clears SecureStore)

Result: anonymous users don't accumulate ghost rows; registered users sign out normally.

## Environment

`apps/mobile/.env.local` (gitignored):
```
EXPO_PUBLIC_SUPABASE_URL=https://hhocxlqgsdgbhcruyphp.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc…
EXPO_PUBLIC_API_BASE_URL=http://localhost:3000   # change for LAN device testing
```

Only `EXPO_PUBLIC_*` values are baked into the bundle. Never put AI provider keys here.

## Build artifacts

- `ios/` regenerated by `npx expo prebuild --clean` — do not hand-edit
- iOS app installed via `npx expo run:ios --device "iPhone 17" --port 8082`
- `expo-dev-client` is required; without it the deeplink to Metro is ignored

See [[08-Dev-Workflow]] for full setup commands.
