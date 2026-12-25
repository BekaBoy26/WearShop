import { sql } from "drizzle-orm";
import {
  boolean, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex,
} from "drizzle-orm/pg-core";

export const category = pgEnum("category", ["clothing", "shoes", "accessories"]);
export const gender = pgEnum("gender", ["men", "women", "kids"]);

export const products = pgTable("products", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  slug: text().notNull(),
  title: text().notNull(),
  description: text().notNull(),
  price: integer().notNull(),
  oldPrice: integer("old_price"),
  category: category().notNull(),
  gender: gender().notNull(),
  sizes: jsonb().$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  isNew: boolean("is_new").notNull().default(false),
  isHidden: boolean("is_hidden").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("products_slug_unique").on(table.slug)]);

export const productImages = pgTable("product_images", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  url: text().notNull(),
  position: integer().notNull().default(0),
});

export const admins = pgTable("admins", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  email: text().notNull(),
  passwordHash: text("password_hash").notNull(),
}, (table) => [uniqueIndex("admins_email_unique").on(table.email)]);

export const settings = pgTable("settings", {
  id: integer().primaryKey().default(1),
  whatsapp: text(),
  instagram: text(),
  telegram: text(),
  mapUrl: text("map_url"),
});
