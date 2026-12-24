-- PostgreSQL da EXECUTE a PUBLIC en toda funcion nueva, y revocarlo "in schema" no anula ese
-- permiso global. Se revoca de forma global y se vuelve a otorgar solo lo previsto.
alter default privileges revoke execute on functions from public;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.quote_cart(jsonb),
  public.variantes_publicas(uuid),
  public.tarjetas_por_id(uuid[]),
  public.buscar_productos(text, text, text[], bigint, bigint, boolean, text, text, integer, integer)
  to anon, authenticated;
grant execute on function
  public.precios_mayor_desde(uuid[]),
  public.review_business(uuid, public.business_status, text)
  to authenticated;
revoke execute on all functions in schema private from public;
