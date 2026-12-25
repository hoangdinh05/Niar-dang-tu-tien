-- Optional name of the visitor, shown above the message.
-- The pages already open keep working: they send no name.

alter table public.whispers
    add column name text check (char_length(name) between 1 and 16);

comment on column public.whispers.name is 'Optional, typed by the visitor';

grant select (name) on public.whispers to anon, authenticated;

-- Replaced instead of overloaded: two versions would be ambiguous for the pages which send no name
drop function public.send_whisper(uuid, text, real, real, real, text);


-- Returns { "status": "ok", "whisper": { … } } or only a status: invalid, blocked, too_fast, busy
create function public.send_whisper(
    p_visitor uuid,
    p_message text,
    p_x real,
    p_y real,
    p_z real,
    p_country_code text default null,
    p_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_message text;
    v_name text;
    v_text text;
    v_words text;
    v_country text;
    v_whisper public.whispers;
begin
    -- Clean up: one line, no invisible or stacked characters
    v_message := normalize(coalesce(left(p_message, 200), ''), nfc);
    v_message := regexp_replace(v_message, '[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]', '', 'g');
    v_message := btrim(regexp_replace(v_message, '[\s\u0001-\u001f\u007f-\u009f]+', ' ', 'g'));

    v_name := normalize(coalesce(left(p_name, 100), ''), nfc);
    v_name := regexp_replace(v_name, '[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]', '', 'g');
    v_name := nullif(btrim(regexp_replace(v_name, '[\s\u0001-\u001f\u007f-\u009f]+', ' ', 'g')), '');

    if p_visitor is null or char_length(v_message) not between 1 and 30 or char_length(v_name) > 16 then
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

    -- The name and the message are read one after the other, so both are checked together
    v_text := concat_ws(' ', v_name, v_message);

    -- Links and phone numbers
    if v_text ~* '(https?:|www\.|\.(com|net|org|vn|info|xyz|io|me|shop|top|link|site|online|club|app)\M)'
        or regexp_replace(v_text, '[\s.()+-]', '', 'g') ~ '[0-9]{8,}' then
        return jsonb_build_object('status', 'blocked');
    end if;

    -- Bad words
    v_words := ' ' || btrim(regexp_replace(lower(v_text), '[\s[:punct:]]+', ' ', 'g')) || ' ';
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
    insert into public.whispers as w (visitor, message, name, country_code, x, y, z)
    values (p_visitor, v_message, v_name, v_country, p_x, p_y, p_z)
    on conflict (visitor) do update
        set message = excluded.message,
            name = excluded.name,
            country_code = excluded.country_code,
            x = excluded.x,
            y = excluded.y,
            z = excluded.z,
            created_at = now()
    returning w.* into v_whisper;

    return jsonb_build_object('status', 'ok', 'whisper', to_jsonb(v_whisper) - 'visitor' - 'visible');
end;
$$;

revoke all on function public.send_whisper(uuid, text, real, real, real, text, text) from public, anon, authenticated;
grant execute on function public.send_whisper(uuid, text, real, real, real, text, text) to anon;
