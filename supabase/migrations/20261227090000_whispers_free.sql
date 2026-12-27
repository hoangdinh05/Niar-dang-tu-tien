-- No more filter on the words, links and phone numbers, and a visitor can leave several messages.
-- Same function signature: the pages already open keep working.

alter table public.whispers drop constraint whispers_visitor_key;
create index whispers_visitor_idx on public.whispers (visitor, created_at desc);


-- Returns { "status": "ok", "whisper": { … } } or only a status: invalid, too_fast, busy
create or replace function public.send_whisper(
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

    -- One at a time, so that the limits below cannot be raced
    perform pg_advisory_xact_lock(hashtext('send_whisper'));

    if exists (select 1 from public.whispers w where w.visitor = p_visitor and w.created_at > now() - interval '30 seconds') then
        return jsonb_build_object('status', 'too_fast');
    end if;

    if (select count(*) from public.whispers w where w.created_at > now() - interval '1 minute') >= 10
        or (select count(*) from public.whispers w where w.created_at > now() - interval '1 day') >= 300 then
        return jsonb_build_object('status', 'busy');
    end if;

    -- Hidden from the start if another message of the same visitor was hidden
    insert into public.whispers as w (visitor, message, name, country_code, x, y, z, visible)
    values (
        p_visitor, v_message, v_name, v_country, p_x, p_y, p_z,
        not exists (select 1 from public.whispers h where h.visitor = p_visitor and not h.visible)
    )
    returning w.* into v_whisper;

    return jsonb_build_object('status', 'ok', 'whisper', to_jsonb(v_whisper) - 'visitor' - 'visible');
end;
$$;

drop table private.blocked_words;
drop schema private;
