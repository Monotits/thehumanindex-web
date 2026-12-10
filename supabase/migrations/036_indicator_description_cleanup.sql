-- 036: indicator copy shown on every country page.
-- work_life_balance: the seed moved to OECD How's Life? 2026 (migration 034 era);
--   the old description quoted 2024 figures (Türkiye 28.1%) that contradict the shown value.
-- gov_debt_pct_gdp: drop internal changelog text ("previously WB lacked coverage…").

UPDATE indicators SET
  source_org  = 'OECD How''s Life? 2026',
  description = 'Share of employees usually working 50 or more hours a week. Long hours erode family time, leisure and recovery, so higher values mean more stress. Source: OECD How''s Life? 2026 (Well-being Data Monitor).'
WHERE id = 'work_life_balance';

UPDATE indicators SET
  description = 'General government gross debt as a share of GDP (IMF World Economic Outlook). High debt limits the fiscal room to absorb shocks and is treated as a structural stress signal.'
WHERE id = 'gov_debt_pct_gdp';
