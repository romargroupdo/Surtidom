-- Datos minimos para operar. Lo marcado como ejemplo se edita en el panel.
insert into public.sellers (name) values ('surtidom');
insert into public.warehouses (seller_id, name, province_code, is_primary)
select id, 'Santo Domingo', 'DO0801', true from public.sellers
union all select id, 'La Vega', 'DO0401', false from public.sellers;

insert into public.categories (name, slug, icon, sort_order) values
  ('Cargadores', 'cargadores', 'plug-zap', 1),
  ('Cables', 'cables', 'cable', 2),
  ('Protectores', 'protectores', 'shield', 3),
  ('Audífonos', 'audifonos', 'headphones', 4),
  ('Carro', 'carro', 'car', 5),
  ('Combos', 'combos', 'package', 6);

insert into public.payment_methods (code, name, description, max_amount_cents, is_active, is_configured, sort_order) values
  ('transferencia', 'Transferencia bancaria', 'Sube el comprobante y confirmamos tu pedido.', null, true, true, 1),
  ('contra_entrega', 'Pago al recibir', 'Disponible en zonas seleccionadas.', 500000, true, true, 2),
  ('tarjeta', 'Tarjeta', 'Pendiente de conectar con Azul o CardNET.', null, false, false, 3);

insert into public.store_settings (key, value, label, is_public, is_example) values
  ('whatsapp', '"8090000000"', 'EJEMPLO: WhatsApp de la tienda', true, true),
  ('cuentas_bancarias', '[{"banco":"EJEMPLO","tipo":"EJEMPLO","numero":"EJEMPLO","titular":"EJEMPLO"}]', 'EJEMPLO: cuentas para transferencias', false, true),
  ('horas_para_transferir', '24', 'Horas para enviar la transferencia', true, false),
  ('minimo_mayor_centavos', '300000', 'EJEMPLO: pedido mínimo al por mayor', false, true),
  ('envio_itbis', 'false', 'El envío lleva ITBIS (confirmar con el contador)', false, false);

insert into public.help_pages (slug, title, sort_order, content) values
  ('envios', 'Envíos', 1, E'Entregamos en la dirección que indiques, según las zonas con cobertura.\n\nEl costo y el tiempo estimado dependen de tu municipio o sector y se muestran antes de pagar.\n\nSi tu zona no tiene cobertura, te avisamos antes del pago y puedes escribirnos por WhatsApp.'),
  ('garantia', 'Garantía de 30 días', 2, E'Tienes 30 días desde la entrega para reportar un defecto de fábrica.\n\nGuarda el número de pedido y el empaque. Revisaremos el artículo y te indicaremos los pasos a seguir.\n\nLa garantía no cubre golpes, humedad ni uso indebido.'),
  ('devoluciones', 'Devoluciones', 3, E'Escríbenos con tu número de pedido y el motivo antes de enviar un artículo de vuelta.\n\nEl artículo se revisa al recibirlo. Después te confirmamos si corresponde un cambio o un reembolso.'),
  ('terminos', 'Términos', 4, E'Los precios al público incluyen ITBIS y están en pesos dominicanos.\n\nUn pedido queda confirmado cuando aprobamos el pago o, en pago al recibir, cuando lo confirmamos contigo.\n\nEl resumen de pedido no es un comprobante fiscal.'),
  ('privacidad', 'Privacidad', 5, E'Usamos tu nombre, teléfono y dirección para procesar y entregar tus pedidos.\n\nCompartimos con el repartidor o la empresa de envío solo los datos necesarios para la entrega.\n\nPuedes pedirnos corregir o eliminar tus datos.');
