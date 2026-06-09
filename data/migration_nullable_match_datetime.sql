-- Pokreni ovo u OBJE baze (dev i produkcija):
-- Dozvoljava kreiranje utakmice bez datuma i termina

ALTER TABLE public.matches
  ALTER COLUMN match_date DROP NOT NULL,
  ALTER COLUMN match_time DROP NOT NULL;
