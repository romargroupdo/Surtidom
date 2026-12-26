-- Categorias de ferreteria y hogar. Si ya existe una con ese nombre o direccion, se respeta. Se editan en el panel.
insert into public.categories (name, slug, icon, sort_order) values
  ('Iluminación', 'iluminacion', 'lightbulb', 10),
  ('Energía solar', 'energia-solar', 'sun', 11),
  ('Bombas de agua', 'bombas-de-agua', 'droplets', 12),
  ('Abanicos', 'abanicos', 'fan', 13),
  ('Herramientas manuales', 'herramientas-manuales', 'hammer', 14),
  ('Herramientas eléctricas', 'herramientas-electricas', 'drill', 15),
  ('Electricidad', 'electricidad', 'zap', 16),
  ('Plomería', 'plomeria', 'faucet', 17),
  ('Tornillos y fijaciones', 'tornillos-y-fijaciones', 'bolt', 18),
  ('Pintura', 'pintura', 'paint-roller', 19),
  ('Pegamentos y selladores', 'pegamentos-y-selladores', 'spray-can', 20),
  ('Cerraduras y candados', 'cerraduras-y-candados', 'lock', 21),
  ('Medición', 'medicion', 'ruler', 22),
  ('Pilas y baterías', 'pilas-y-baterias', 'battery', 23),
  ('Equipo de protección', 'equipo-de-proteccion', 'hard-hat', 24),
  ('Jardín y riego', 'jardin-y-riego', 'sprout', 25),
  ('Hogar', 'hogar', 'house', 26)
on conflict do nothing;
-- Los combos van al final de la lista.
update public.categories set sort_order = 99 where slug = 'combos' and sort_order = 6;
