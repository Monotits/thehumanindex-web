-- Migration 038 — second Technological indicator: ai_nervousness (2026-12-23)
--
-- Source: Ipsos AI Monitor 2026, p. 15. "Products and services using artificial
-- intelligence make me nervous", % agree, online adults under 75, 20 Mar – 3 Apr 2026.
-- https://www.ipsos.com/sites/default/files/ct/news/documents/2026-06/Ipsos-AI-Monitor-2026.pdf
-- Values live in src/lib/indicators/sources/referenceSeed.ts. 22 of 25 countries;
-- not surveyed in 2026: Norway, Switzerland, UAE.
--
-- Bounds 20–80, symmetric around an even split. Every country value Ipsos
-- published for 2023–2026 (23%–69%) falls inside them, so nothing clamps.
--
-- Goes with methodology v2.4: indicator added, domain weights unchanged
-- (Technological stays at half weight until it has at least three indicators).
-- Run this before deploying that code, which says 30 indicators. Idempotent.
-- REVERT: UPDATE indicators SET active = false WHERE id = 'ai_nervousness';

INSERT INTO indicators (
  id, meta_index, name, description, source_org, source_url, unit,
  normalize_low, normalize_high, normalize_invert,
  weight_within_meta, display_order, icon, active
) VALUES
  ('ai_nervousness', 'technological',
    'Nervousness About AI',
    'Share of online adults who agree that products and services using artificial intelligence make them nervous. It measures unease, not AI use or job losses. In Türkiye, India, Brazil, Mexico, South Africa, Israel and Singapore the sample is more urban, educated or affluent than the population.',
    'Ipsos AI Monitor 2026',
    'https://www.ipsos.com/sites/default/files/ct/news/documents/2026-06/Ipsos-AI-Monitor-2026.pdf',
    '%',
    20, 80, false,
    1.0, 405, '🤖', true)
ON CONFLICT (id) DO UPDATE SET
  meta_index = EXCLUDED.meta_index,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  source_org = EXCLUDED.source_org,
  source_url = EXCLUDED.source_url,
  unit = EXCLUDED.unit,
  normalize_low = EXCLUDED.normalize_low,
  normalize_high = EXCLUDED.normalize_high,
  normalize_invert = EXCLUDED.normalize_invert,
  weight_within_meta = EXCLUDED.weight_within_meta,
  display_order = EXCLUDED.display_order,
  icon = EXCLUDED.icon;

UPDATE indicators SET active = true WHERE id = 'ai_nervousness';
