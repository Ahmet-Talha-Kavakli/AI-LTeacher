-- =============================================================================
-- TTS cache bucket
-- Suno stores ElevenLabs-synthesised example audio in a public Supabase Storage
-- bucket, keyed by hash(text + voice_id). Public read (mp3 URL is safe to
-- share; no PII); writes are limited to the service role via the API.
-- =============================================================================

insert into storage.buckets (id, name, public)
values ('tts-cache', 'tts-cache', true)
on conflict (id) do nothing;

-- Anyone (including anonymous) can read cached TTS audio.
drop policy if exists "tts_public_read" on storage.objects;
create policy "tts_public_read"
  on storage.objects for select
  using (bucket_id = 'tts-cache');
