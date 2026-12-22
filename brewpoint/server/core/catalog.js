/** Loads the sellable menu with recipes, in the shape shared/pos.js expects. */
export function loadCatalog(db) {
  const group = (rows, key) => {
    const m = new Map();
    for (const { [key]: k, ...rest } of rows) (m.get(k) ?? m.set(k, []).get(k)).push(rest);
    return m;
  };
  const ingredients = group(
    db.all('SELECT customization_id, inventory_id AS inventoryId, quantity FROM customization_ingredients'),
    'customization_id',
  );
  const customizations = db
    .all('SELECT * FROM customizations WHERE active = 1 ORDER BY sort')
    .map((c) => ({
      id: c.id, code: c.code, kind: c.kind, group: c.group_code, name: c.name,
      priceCents: c.price_cents, sizeFactor: c.size_factor,
      replacesInventoryId: c.replaces_inventory_id, replacementInventoryId: c.replacement_inventory_id,
      ingredients: ingredients.get(c.id) ?? [],
    }));
  const byId = new Map(customizations.map((c) => [c.id, c]));
  const links = group(db.all('SELECT product_id, customization_id AS id FROM product_customizations'), 'product_id');
  const recipes = group(
    db.all(`SELECT product_id, inventory_id AS inventoryId, quantity, scales_with_size AS scalesWithSize, temperature
            FROM product_recipes ORDER BY id`),
    'product_id',
  );
  const products = db
    .all(`SELECT p.*, c.slug AS category FROM products p JOIN categories c ON c.id = p.category_id
          WHERE p.active = 1 ORDER BY p.sort`)
    .map((p) => {
      const options = (links.get(p.id) ?? []).map((l) => byId.get(l.id)).filter(Boolean);
      return {
        id: p.id, name: p.name, description: p.description, icon: p.icon, category: p.category,
        priceCents: p.price_cents,
        customizationIds: options.map((c) => c.id),
        requiredGroups: ['size', 'temperature'].filter((k) => options.some((c) => c.kind === k)),
        recipe: (recipes.get(p.id) ?? []).map((r) => ({ ...r, scalesWithSize: !!r.scalesWithSize })),
      };
    });
  return {
    categories: db.all('SELECT slug, name FROM categories ORDER BY sort'),
    products,
    customizations,
    ingredients: db.all('SELECT id, name, unit, stock FROM inventory WHERE deleted_at IS NULL'),
  };
}
