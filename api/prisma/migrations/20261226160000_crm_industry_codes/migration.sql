-- Industry becomes a code from the shared list (api/src/shared/constants/industries.ts). No column change:
-- known free-text values are mapped to their code, anything else is cleared (development data only).
CREATE TEMP TABLE _industry_map (raw TEXT PRIMARY KEY, code TEXT NOT NULL);
INSERT INTO _industry_map (raw, code) VALUES
  ('accounting', 'ACCOUNTING'), ('retail', 'RETAIL'), ('logistics', 'LOGISTICS_TRANSPORTATION'), ('healthcare', 'HEALTHCARE'),
  ('energy', 'ENERGY_UTILITIES'), ('media', 'MEDIA_ENTERTAINMENT'), ('cloudinfrastructure', 'SOFTWARE_IT'), ('it', 'SOFTWARE_IT'),
  ('software', 'SOFTWARE_IT'), ('dataanalytics', 'SOFTWARE_IT'), ('robotics', 'MANUFACTURING'), ('foodbeverage', 'FOOD_BEVERAGE'),
  ('hospitality', 'HOSPITALITY'), ('shipping', 'SHIPPING_MARITIME'), ('tourism', 'TRAVEL_TOURISM'), ('education', 'EDUCATION');

UPDATE "crm_companies" c SET "industry" = (
  SELECT m.code FROM _industry_map m WHERE m.raw = lower(regexp_replace(c."industry", '[^a-zA-Z0-9]', '', 'g'))
) WHERE c."industry" IS NOT NULL;

UPDATE "crm_leads" l SET "industry" = (
  SELECT m.code FROM _industry_map m WHERE m.raw = lower(regexp_replace(l."industry", '[^a-zA-Z0-9]', '', 'g'))
) WHERE l."industry" IS NOT NULL;

DROP TABLE _industry_map;
