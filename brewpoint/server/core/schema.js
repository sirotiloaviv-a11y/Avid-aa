// 1 was the English edition, priced in dollars. 2 is the Israeli edition.
// 3 added tips.
export const SCHEMA_VERSION = 3;

/** Upgrades from each older version of this edition. */
export const MIGRATIONS = {
  2: 'ALTER TABLE orders ADD COLUMN tip_cents INTEGER NOT NULL DEFAULT 0 CHECK (tip_cents >= 0); PRAGMA user_version = 3;',
};

export const SCHEMA = `
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','cashier')),
  demo_password TEXT,               -- shown on the sign-in page until the password is changed
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sort INTEGER NOT NULL
);
CREATE TABLE inventory (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL,
  stock REAL NOT NULL CHECK (stock >= 0),
  min_stock REAL NOT NULL CHECK (min_stock >= 0),
  full_stock REAL NOT NULL CHECK (full_stock > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE UNIQUE INDEX inventory_name ON inventory(name COLLATE NOCASE) WHERE deleted_at IS NULL;
CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  icon TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL
);
CREATE TABLE customizations (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('size','temperature','addon')),
  group_code TEXT,                  -- at most one choice per group
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  size_factor REAL,                 -- multiplies recipe rows with scales_with_size
  replaces_inventory_id INTEGER REFERENCES inventory(id),
  replacement_inventory_id INTEGER REFERENCES inventory(id),
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL
);
CREATE TABLE customization_ingredients (
  customization_id INTEGER NOT NULL REFERENCES customizations(id),
  inventory_id INTEGER NOT NULL REFERENCES inventory(id),
  quantity REAL NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (customization_id, inventory_id)
);
CREATE TABLE product_customizations (
  product_id INTEGER NOT NULL REFERENCES products(id),
  customization_id INTEGER NOT NULL REFERENCES customizations(id),
  PRIMARY KEY (product_id, customization_id)
);
CREATE TABLE product_recipes (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id),
  inventory_id INTEGER NOT NULL REFERENCES inventory(id),
  quantity REAL NOT NULL CHECK (quantity > 0),
  scales_with_size INTEGER NOT NULL DEFAULT 0,
  temperature TEXT CHECK (temperature IN ('hot','iced'))   -- NULL applies to both
);
CREATE INDEX product_recipes_product ON product_recipes(product_id);
CREATE INDEX product_recipes_inventory ON product_recipes(inventory_id);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  client_request_id TEXT UNIQUE,    -- makes a retried checkout safe
  user_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('completed','voided')),
  notes TEXT NOT NULL DEFAULT '',
  subtotal_cents INTEGER NOT NULL,
  tip_cents INTEGER NOT NULL DEFAULT 0 CHECK (tip_cents >= 0),
  total_cents INTEGER NOT NULL,     -- subtotal plus tip: what the customer paid
  business_date TEXT NOT NULL,      -- shop-local calendar day
  business_time TEXT NOT NULL,
  created_at TEXT NOT NULL,
  voided_at TEXT,
  voided_by INTEGER REFERENCES users(id)
);
CREATE INDEX orders_business_date ON orders(business_date, status);
CREATE TABLE order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cents INTEGER NOT NULL,
  line_total_cents INTEGER NOT NULL
);
CREATE INDEX order_items_order ON order_items(order_id);
CREATE TABLE order_item_customizations (
  order_item_id INTEGER NOT NULL REFERENCES order_items(id),
  customization_id INTEGER NOT NULL REFERENCES customizations(id),
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  PRIMARY KEY (order_item_id, customization_id)
);
CREATE TABLE inventory_transactions (
  id INTEGER PRIMARY KEY,
  inventory_id INTEGER NOT NULL REFERENCES inventory(id),
  order_id INTEGER REFERENCES orders(id),
  user_id INTEGER REFERENCES users(id),
  type TEXT NOT NULL CHECK (type IN ('opening','sale','restock','adjustment','void')),
  quantity_change REAL NOT NULL,
  stock_after REAL NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX inventory_transactions_item ON inventory_transactions(inventory_id, id);
CREATE INDEX inventory_transactions_order ON inventory_transactions(order_id);
CREATE TABLE payments (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id),
  method TEXT NOT NULL CHECK (method IN ('cash','bit','card')),
  amount_cents INTEGER NOT NULL,
  tendered_cents INTEGER,
  change_cents INTEGER,
  status TEXT NOT NULL CHECK (status IN ('paid','refunded')),
  provider TEXT NOT NULL,
  reference TEXT NOT NULL,
  created_at TEXT NOT NULL
);
PRAGMA user_version = ${SCHEMA_VERSION};
`;
