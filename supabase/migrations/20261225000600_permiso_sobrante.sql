-- Funcion de disparador: nadie necesita ejecutarla directamente.
revoke execute on function private.touch_updated_at() from anon, authenticated, service_role;
