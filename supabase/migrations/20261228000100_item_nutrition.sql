-- Nutrition of one serving, as stated by the restaurant. NULL = not stated (never guessed).
-- Only adds empty columns: nothing that exists changes.

alter table public.menu_items
  add column calories_kcal integer check (calories_kcal between 0 and 5000),
  add column protein_g numeric(5, 1) check (protein_g between 0 and 500),
  add column carbs_g numeric(5, 1) check (carbs_g between 0 and 500),
  add column fat_g numeric(5, 1) check (fat_g between 0 and 500);

-- Staff may edit them like the other display columns (UPDATE is granted per column on this table;
-- row-level security still limits it to their own restaurant).
grant update (calories_kcal, protein_g, carbs_g, fat_g) on public.menu_items to authenticated;
