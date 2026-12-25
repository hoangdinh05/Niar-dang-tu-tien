-- "Truyền âm": short messages left by the visitors, one per visitor.
-- Visitors never touch the table directly: they read the visible messages and write through send_whisper().

create table public.whispers (
    id bigint generated always as identity primary key,
    created_at timestamptz not null default now(),
    message text not null check (char_length(message) between 1 and 30),
    country_code text check (country_code ~ '^[a-z]{2,3}$'),
    visible boolean not null default true,
    x real not null,
    y real not null,
    z real not null,
    visitor uuid not null unique
);

comment on column public.whispers.visible is 'Untick to hide the message. Later messages of the same visitor stay hidden too';
comment on column public.whispers.visitor is 'Random code kept by the browser of the visitor, never sent to the others';

create index whispers_created_at_idx on public.whispers (created_at desc);

alter table public.whispers enable row level security;

create policy "Anyone reads the visible whispers"
    on public.whispers for select
    to anon, authenticated
    using (visible);

-- Everything but "visitor"
revoke all on public.whispers from anon, authenticated;
grant select (id, created_at, message, country_code, visible, x, y, z) on public.whispers to anon, authenticated;


-- Words and phrases which are refused. Lowercase, compared as whole words. Add or remove rows at any time
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.blocked_words (
    word text primary key check (word = lower(btrim(word)) and word <> '')
);

alter table private.blocked_words enable row level security;
revoke all on private.blocked_words from anon, authenticated;

insert into private.blocked_words (word) values
    ('địt'), ('đụ'), ('lồn'), ('cặc'), ('buồi'), ('đéo'), ('đĩ'), ('đm'), ('đmm'), ('dmm'), ('đcm'), ('dcm'), ('đkm'), ('dkm'),
    ('vcl'), ('vkl'), ('vlon'), ('clgt'), ('clmm'), ('dit me'), ('du ma'), ('óc chó'), ('oc cho'),
    ('fuck'), ('fucking'), ('fucker'), ('shit'), ('bitch'), ('cunt'), ('dick'), ('whore'), ('slut'), ('porn'), ('rape'),
    ('nigger'), ('nigga'), ('faggot');


-- Returns { "status": "ok", "whisper": { … } } or only a status: invalid, blocked, too_fast, busy
create function public.send_whisper(
    p_visitor uuid,
    p_message text,
    p_x real,
    p_y real,
    p_z real,
    p_country_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_message text;
    v_words text;
    v_country text;
    v_whisper public.whispers;
begin
    -- Clean up: one line, no invisible or stacked characters
    v_message := normalize(coalesce(left(p_message, 200), ''), nfc);
    v_message := regexp_replace(v_message, '[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]', '', 'g');
    v_message := btrim(regexp_replace(v_message, '[\s\u0001-\u001f\u007f-\u009f]+', ' ', 'g'));

    if p_visitor is null or char_length(v_message) not between 1 and 30 then
        return jsonb_build_object('status', 'invalid');
    end if;

    -- Inside the map (also refuses NaN)
    if not coalesce(p_x between -200 and 200 and p_y between -10 and 100 and p_z between -200 and 200, false) then
        return jsonb_build_object('status', 'invalid');
    end if;

    v_country := lower(btrim(p_country_code));
    if v_country !~ '^[a-z]{2,3}$' then
        v_country := null;
    end if;

    -- Links and phone numbers
    if v_message ~* '(https?:|www\.|\.(com|net|org|vn|info|xyz|io|me|shop|top|link|site|online|club|app)\M)'
        or regexp_replace(v_message, '[\s.()+-]', '', 'g') ~ '[0-9]{8,}' then
        return jsonb_build_object('status', 'blocked');
    end if;

    -- Bad words
    v_words := ' ' || btrim(regexp_replace(lower(v_message), '[\s[:punct:]]+', ' ', 'g')) || ' ';
    if exists (select 1 from private.blocked_words b where position(' ' || b.word || ' ' in v_words) > 0) then
        return jsonb_build_object('status', 'blocked');
    end if;

    -- One at a time, so that the limits below cannot be raced
    perform pg_advisory_xact_lock(hashtext('send_whisper'));

    if exists (select 1 from public.whispers w where w.visitor = p_visitor and w.created_at > now() - interval '30 seconds') then
        return jsonb_build_object('status', 'too_fast');
    end if;

    if (select count(*) from public.whispers w where w.created_at > now() - interval '1 minute') >= 10
        or (select count(*) from public.whispers w where w.created_at > now() - interval '1 day') >= 300 then
        return jsonb_build_object('status', 'busy');
    end if;

    -- The new message takes the place of the previous one, and stays hidden if that one was
    insert into public.whispers as w (visitor, message, country_code, x, y, z)
    values (p_visitor, v_message, v_country, p_x, p_y, p_z)
    on conflict (visitor) do update
        set message = excluded.message,
            country_code = excluded.country_code,
            x = excluded.x,
            y = excluded.y,
            z = excluded.z,
            created_at = now()
    returning w.* into v_whisper;

    return jsonb_build_object('status', 'ok', 'whisper', to_jsonb(v_whisper) - 'visitor' - 'visible');
end;
$$;

revoke all on function public.send_whisper(uuid, text, real, real, real, text) from public, anon, authenticated;
grant execute on function public.send_whisper(uuid, text, real, real, real, text) to anon;
