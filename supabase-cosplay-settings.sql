-- =====================================================================
-- Cosplay settings table (schedule + winner announcement). Safe to re-run.
-- =====================================================================
create table if not exists public."CosplayConfigs" (
  "Id" integer primary key,
  "RegistrationClosesUtc" timestamp without time zone,
  "VotingOpensUtc"        timestamp without time zone,
  "VotingClosesUtc"       timestamp without time zone,
  "WinnerEntryId"         integer,
  "WinnerHeadline"        varchar(120) not null default '2026 Anime Fest Winner',
  "WinnerPublished"       boolean not null default false,
  "WinnerPublishedAt"     timestamp without time zone,
  "UpdatedAt"             timestamp without time zone not null default (now() at time zone 'utc')
);

insert into public."CosplayConfigs" ("Id") values (1) on conflict ("Id") do nothing;

-- same lockdown as the other cosplay tables (the .NET API bypasses RLS, the public REST API can't touch it)
alter table public."CosplayConfigs" enable row level security;
