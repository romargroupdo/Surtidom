-- "tipo C" es como se le dice al USB-C.
create or replace function private.normalizar(p text) returns text
language sql stable set search_path = '' as $$
  select regexp_replace(
    trim(regexp_replace(lower(extensions.unaccent(coalesce(p, ''))), '[^a-z0-9]+', ' ', 'g')),
    '\m(usb )?tipo c\M', 'usb c', 'g')
$$;

-- Recalcula el texto de los productos ya guardados.
update public.products set name = name;
