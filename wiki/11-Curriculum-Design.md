# 11 · Curriculum Design

Suno'nun ürün kimliği burada. Uygulama iki paralel eğitim yolundan oluşuyor: **Hedef** ve **Akademi**. Her ikisi de aynı ünite iskeletini kullanır, farkı derinlik ve seçim mantığındadır. Bu doküman içerik üretimi, kalite kontrolü ve çok dilli mimarinin uçtan uca planıdır.

## Genel Bakış — İki Track

| | **Hedef** | **Akademi** |
|---|---|---|
| Amaç | Belirli bir durum için hızlı yeterlilik | Dili baştan sona öğrenmek |
| Yapı | Senaryo bazlı paketler | CEFR bazlı kademeler (A1 → C1) |
| Süre | 1-3 ay (paket başına) | 6-24 ay (kademe zinciri) |
| Odak | Yüksek frekans + kalıp odaklı | Grammar + 4 beceri (oku/yaz/dinle/konuş) bütünleşik |
| AI tutor rolü | Konuşma partneri (role-play) | Ders arkadaşı (grammar coach + yazma eleştirmeni) |
| Günlük süre | 10-15 dk | 30-60 dk |
| Kullanıcı profili | "1 ay içinde toplantım var" / "seyahat" / "günlük konuşma" | "TOEFL", "yurt dışı", "dili gerçekten öğreneyim" |

Kullanıcı [[04-Mobile-App|onboarding]] sırasında "bu dili neden öğrenmek istiyorsun?" sorusuyla karşılaşır ve 7 baloncuktan birini seçer. Cevap → sistem paket önerir. Kullanıcı istediği paketi seçmekte özgür — öneri yalnızca sinyal, zorlama değil.

## Ünite Anatomisi

Her ünite tek bir kavram öğretir (örn: *past simple*, *ordering food*, *describing people*). Yapısı sabittir, sadece derinlik değişir.

```
Ünite
 ├── 1. ANLATIM (Concept)                          — pakete göre 3 varyant
 │      ├── Sprint sürümü   (Hedef paketleri)       3-5 dk özet + 3 örnek
 │      ├── Standard sürümü (Akademi A1-A2)         8-12 dk normal + 6 örnek
 │      └── Mastery sürümü  (Akademi B1+)           15 dk derin + nüanslar + edge case'ler
 ├── 2. KONTROL (Check Quiz)                       — 5-10 soru, anında geri bildirim
 └── 3. PRATİK (Practice Modules)                  — pakete göre kilidi açılır
        ├── Drill              (her pakette)
        ├── Konuşma rolü       (Hedef+, ElevenLabs voice tutor)
        ├── Okuma görevi       (Akademi+)
        ├── Yazma görevi       (Akademi+, AI-graded)
        └── Gerçek dinleme     (Akademi B1+, VOA/podcast tabanlı)
```

Kritik nokta: **her varyant aynı kavramı öğretir** ama sunuş farklıdır. Sprint kullanıcısı "past simple"'ı 5 dakikada kullanabilir hale gelir; Mastery kullanıcısı aynı kavramı 15 dakikada tüm istisnalarıyla öğrenir. İkisinin de sonunda quiz + pratik geliri aynı ünite ilerlemesine yazılır.

## Hedef Track — Paketler

Her paket senaryo etrafında örgütlenmiş 15-25 üniteden oluşur. Ünitelerin sırası kavramlar arasındaki bağımlılığı takip eder, senaryonun ihtiyacına göre kesilir.

| Paket | Kod | Hedef kitle | ~Ünite | ~Süre |
|---|---|---|---|---|
| **Profesyonel** | `profesyonel` | İş toplantısı, e-posta, iş görüşmesi | 20 | 6-8 hafta |
| **Yolcu** | `yolcu` | Seyahat, otel, restoran, yön sorma | 15 | 4-6 hafta |
| **Sokak Dili** | `sokak_dili` | Günlük konuşma, arkadaşlık, sosyal | 18 | 5-7 hafta |
| **Sınav Hazırlık** | `sinav_hazirlik` | TOEFL/IELTS/Cambridge speaking + writing | 25 | 8-10 hafta |

Örnek — **Profesyonel** paketinin ünite sırası:
1. Tanışma ve rol tanıtımı
2. Küçük konuşma (small talk)
3. Toplantıyı açma
4. Gündem sunma
5. Fikir belirtme (bence, sanırım, ...)
6. Katılma / karşı çıkma
7. Öneri sunma
8. E-posta yazımı — konu + selamlama
9. E-posta yazımı — gövde + kapanış
10. Toplantı özeti çıkarma
11. Kararı takip etme
...

Ünite konuları sabit değildir; içerik pipeline'ıyla ihtiyaca göre eklenip düzenlenir. Paket başına konsept haritası [[curriculum-source]] dosyalarında versiyonlanır.

## Akademi Track — CEFR Kademeleri

CEFR (Common European Framework of Reference for Languages) — Avrupa Konseyi'nin 2001'de yayınladığı, dünya çapında kabul gören dil yeterlilik ölçeği.

| Kademe | Kod | Anlam | ~Ünite | Kümülatif saat |
|---|---|---|---|---|
| **A1 — Temel** | `A1` | Selamlaşma, basit ihtiyaçlar, günlük ifadeler | 12 | ~40 saat |
| **A2 — Başlangıç** | `A2` | Bilinen konularda basit konuşma | 15 | ~90 saat |
| **B1 — Orta** | `B1` | Kendini ifade edebilme, seyahat, iş temeli | 18 | ~180 saat |
| **B2 — İyi** | `B2` | Karmaşık metinleri anlama, akıcı iletişim | 20 | ~300 saat |
| **C1 — İleri** | `C1` | Profesyonel/akademik ortamlarda akıcılık | 22 | ~450 saat |

**C2 kapsam dışı** — %99 kullanıcının ihtiyacı değil, üretim maliyeti yüksek. V3+ için değerlendirilir.

Her kademe önceki kademenin çıktısını girdi kabul eder. Kullanıcı placement quiz'iyle uygun kademeden başlar; alt kademelerdeki üniteleri tekrar etme opsiyonu her zaman açıktır.

## Hibrit İçerik Stratejisi

Cambridge/Oxford lisansı hedefimiz değil. Kendi içeriğimizi üretiriz. Ama sıfırdan yazmak da 5 yıl alır. Çözüm: **iskelet açık lisanslı kaynaklardan + et AI'dan + kontrol insan filtresinden**.

| Katman | Kaynak | Rol |
|---|---|---|
| **İskelet** — ne öğretilecek, hangi sırada | [British Council LearnEnglish](https://learnenglish.britishcouncil.org/) (CC-BY), [Council of Europe CEFR Companion Volume](https://www.coe.int/en/web/common-european-framework-reference-languages) (resmi/free), [Wikiversity](https://en.wikiversity.org/wiki/School:Language_and_Literature) dil müfredatları | "Hangi kavram A1'de? A2'de? B1'de?" sorusunun pedagojik olarak kanıtlanmış cevabı |
| **Et** — açıklamalar, örnek diyaloglar, drill'ler | Claude Opus 4.7 + yapılandırılmış prompt'lar | Hacim + hız. Ünite başına ~2-3 dk üretim. |
| **Kalite kontrol** | Founder + ileride sözleşmeli native speaker spot-check | AI hallucination filtresi. Ünite başına ~10 dk. |
| **Gerçek dünya B1+** | [Project Gutenberg](https://www.gutenberg.org/) (okuma), [VOA Learning English](https://learningenglish.voanews.com/) (dinleme, US federal public domain), CC-lisanslı podcast'ler | Materyal ücretsiz + pedagojik kalite kanıtlanmış |
| **Ses** | ElevenLabs Conversational AI (mevcut entegrasyon) | Native kayıt her ders için impractical |

### Neden bu dört kaynak?

- **British Council LearnEnglish (BC)**: Dünya çapında dil öğretiminde standart. CC-BY 4.0 — atıfla ticari kullanım serbest. A1-C1 için ünite planları, örnek konuşmalar, quiz şablonları var.
- **CEFR Companion Volume**: Avrupa Konseyi'nin resmi dokümanı. "Bu kademe için hangi 'can-do' ifadeleri hedeflenmeli?" sorusunun otoritesi. Ücretsiz PDF olarak indirilir, atıf yeterli.
- **VOA Learning English**: ABD federal hükümetinin özel olarak dil öğrenenlere yönelik ürünü. Federal ürünler public domain — kısıtsız kullanılır. B1+ için gerçek haber materyalinin altın standardı.
- **Project Gutenberg**: 70,000+ public domain kitap. B2+ okuma için Kısaltılmış klasik metinler.

Bu 4 kaynak birleşince: yasal risk sıfır, pedagojik zemin sağlam, üretim maliyeti düşük.

## İçerik Üretim Pipeline

Ünite üretimi 4 aşama, ~15 dk toplam (AI 2-3 dk + founder 10 dk QA + otomatik doğrulama 1-2 dk):

```
1. Konu belirleme
   └─ İskelet dosyasından sıradaki ünite seçilir
   └─ Referans: BC A1 Unit 7 = "Family and relationships"

2. AI draft üretimi (Opus 4.7)
   └─ Yapılandırılmış prompt: {track, cefr, konu, referans_bc, format}
   └─ Çıktı: {concept_body_markdown, examples[], quiz[10], drills[8], role_play_prompts[3]}
   └─ Prompt caching aktif — sabit sistem talimatları cache'e alınır

3. Otomatik doğrulama (round-trip translation)
   └─ Örnek cümleler İngilizce → Türkçe → İngilizce çevirilir
   └─ Semantik uyuşmazlık > eşik ise flag'lenir
   └─ Grammar snapshot: her örnek cümle syntax parser ile check edilir

4. Founder QA (Notion review dashboard, 10 dk hedef)
   └─ Grammatical accuracy (parser flag'lediyse dikkat)
   └─ Natural phrasing (yapay tını var mı?)
   └─ Cultural appropriateness (deyim/örnek toplum-uygun mu?)
   └─ CEFR difficulty calibration (bu gerçekten A2 mi yoksa B1'e mi yakın?)
   └─ Onay → DB insert; ret → prompt düzenleme + tekrar üretim
```

Script: `apps/web/scripts/gen-unit.ts` (Batch C'de yazılacak).

## QA Playbook

Founder ünite başına 10 dakika ayırır. Checklist:

**1. Doğruluk** (her örnek + quiz sorusu için)
- Grammar kurallarına uygun mu?
- Yanlış kelime kullanımı var mı? (`I'm boring` vs `I'm bored` gibi)
- Kültürel yanlış anlaşılma potansiyeli? (US vs UK farkları)

**2. Doğal ses** (native speaker gibi mi konuşuyor?)
- Overly formal veya overly informal mi?
- Yapay/kitabî ifadeler var mı? (`I am fine, thank you.` yerine `I'm good, thanks.`)
- Contractions doğru yerlerde mi?

**3. CEFR uyumu**
- A1 için: kullanılan kelime %90+ [Oxford 3000](https://www.oxfordlearnersdictionaries.com/wordlists/oxford3000-5000) içinde olmalı
- A2 için: temel geçmiş/gelecek zaman, sıfat karşılaştırmaları
- B1 için: koşul cümleleri (1st/2nd conditional), passive voice başlangıcı
- B2 için: 3rd conditional, reported speech, complex noun phrases
- C1 için: nuanced modal usage, cleft sentences, register switching

**4. Pratik uyumu**
- Konsept ünite başlığıyla uyuşuyor mu?
- Quiz soruları konsepti test ediyor mu, alakasız kelime testi mi?
- Role-play prompt'u paket senaryosuyla tutarlı mı? (Profesyonel paket için "kafede sipariş" role-play olmaz)

**Süre bütçesi**: A1-B1 toplam ~65 ünite × 10 dk = ~11 saat founder QA. Native speaker sözleşmelisi bulunduğunda paralelde iki gözlü çalışırız.

## Multi-Language Mimarisi — Skeleton + On-Demand Render

Sorun: kullanıcı Türkse, Türkçe açıklama görsün. İspanyolsa İspanyolca. Arapsa Arapça. 20 dil için ünite başına 20 çeviri = ölçeklenmez.

Çözüm: **skeleton pattern**.

### Nasıl çalışır

Ünite içeriği DB'de üç katmanda saklanır:

```
unit_variant                             (target language: EN, tek kopya)
 ├── concept_body       (İngilizce anlatım — kaynak metin)
 ├── examples[]         (İngilizce örnek cümleler + doğal telaffuz)
 └── slots[]            (yer tutucular: {concept_summary}, {rule_explanation}, {mnemonic})

unit_concepts_i18n                       (source language: TR, ES, AR, ...)
 ├── source_language    ('tr', 'es', 'ar', ...)
 ├── unit_variant_id    (hangi ünite/varyant)
 ├── rendered_body      (AI ile o dile render edilmiş açıklama — cache)
 └── rendered_at        (timestamp)
```

### Akış

1. Kullanıcı A1 Unit 3'ü açar. Ana dili Türkçe.
2. Backend `unit_concepts_i18n WHERE source_language='tr' AND unit_variant_id=X` bakar.
3. **Cache hit** → dönen kayıt kullanıcıya gösterilir. Bitti.
4. **Cache miss** → Opus çağrısı: "Bu İngilizce ünite açıklamasını, Türk kullanıcısı için Türkçe açıklama olarak render et. Örnek cümleler İngilizce kalsın, açıklamalar Türkçe olsun."
5. Çıktı `unit_concepts_i18n`'a insert edilir. Kullanıcıya gösterilir.
6. Aynı ünite bir sonraki Türk kullanıcı için cache hit olur — sıfır AI maliyeti.

**Sonuç**: yeni bir source dil eklemek = 0 ek üretim maliyeti + sadece ilk kullanıcı için ~2 sn gecikme. 20 dile ölçeklenir.

### V1 dil seti

**Target dil** (öğrenilen dil):
- V1: **EN** (İngilizce, tek başına)
- V2: ES, FR
- V3: DE, IT, ZH, JP

**Source dil** (kullanıcının UI + açıklama dili):
- V1: **TR + ES** (Latin alfabesi, hızlı doğrulama)
- V1.5: AR (RTL UI sprint gerekir — ayrı çalışma)
- V2: ZH, FR, DE, PT (non-Latin script hazırlığı ile)

Bkz. [[04-Mobile-App#i18n]].

## Legal / Lisans Notu

**Kullanılan kaynaklar ve lisansları:**

| Kaynak | Lisans | Kısıt |
|---|---|---|
| British Council LearnEnglish | CC-BY 4.0 | Atıfla ticari kullanım serbest — "Content adapted from British Council LearnEnglish" notu |
| CEFR Companion Volume | Council of Europe official document | Standart atıf yeterli, ticari kullanım için özel lisans gerekmez |
| VOA Learning English | US Federal public domain | Kısıtsız kullanım — atıf tavsiye edilir |
| Project Gutenberg | Public domain | Bazı ülkelerde telif kuralları farklı — US kuralı takip edilir |
| ElevenLabs voice output | Commercial license (Suno hesabı üzerinden) | Kayıt/redistribution kısıtları var, uygulama içi streaming OK |
| Oxford 3000/5000 word list | Oxford University Press CC-BY-SA | Atıf + share-alike |

**Kullanılmayan (bilinçli tercih):**
- Cambridge English kaynakları — proprietary, lisans zor
- Duolingo/Babbel içeriği — proprietary, kopya = dava
- Herhangi bir eğitim yayınevi içeriği — yayınevleri dilüzeyi lisanslamaz

**Atıf akışı**: her ünite `sources[]` alanı taşır — kullanılan kaynak+adaptasyon bilgisi. Profil > Hakkında > Kaynaklar ekranında tüm listelenir.

## Bağlantılar

- [[09-Roadmap]] — hangi faz hangi içeriği getirir
- [[02-Database-Schema]] — track/pack/unit/variant tabloları
- [[04-Mobile-App]] — onboarding + unit player UX
- [[07-Quotas-Pricing]] — iki-track quota tasarımı
- [[08-Dev-Workflow]] — content gen script çalıştırma
