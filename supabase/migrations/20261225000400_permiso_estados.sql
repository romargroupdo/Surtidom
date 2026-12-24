-- El disparador de pedidos corre con los permisos del servidor y necesita esta funcion.
grant execute on function private.valid_transition(public.order_status, public.order_status) to service_role;
