import { sql } from "drizzle-orm";
import {
  text,
  integer,
  real,
  sqliteTable,
  index,
} from "drizzle-orm/sqlite-core";

// BetterAuth tables — column names must match what BetterAuth expects (camelCase)
export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("emailVerified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  userId: text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
});

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("accountId").notNull(),
  providerId: text("providerId").notNull(),
  userId: text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("accessToken"),
  refreshToken: text("refreshToken"),
  idToken: text("idToken"),
  accessTokenExpiresAt: integer("accessTokenExpiresAt", { mode: "timestamp" }),
  refreshTokenExpiresAt: integer("refreshTokenExpiresAt", { mode: "timestamp" }),
  scope: text("scope"),
  password: text("password"),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).default(sql`(unixepoch())`),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).default(sql`(unixepoch())`),
});

// TaxBox DE domain tables (using snake_case for app tables — standard practice)

export const documentSource = sqliteTable("document_source", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  name: text("name").notNull(),
  config: text("config"),
  lastSyncedAt: integer("last_synced_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const document = sqliteTable(
  "document",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    sourceId: text("source_id").references(() => documentSource.id),
    originalFilename: text("original_filename").notNull(),
    storedFilename: text("stored_filename").notNull(),
    filePath: text("file_path").notNull(),
    fileSize: integer("file_size"),
    mimeType: text("mime_type"),
    fileHash: text("file_hash"),
    sourceRef: text("source_ref"),
    sourceMetadata: text("source_metadata"),
    status: text("status").notNull().default("pending"),
    isDuplicate: integer("is_duplicate", { mode: "boolean" }).default(false),
    duplicateOfId: text("duplicate_of_id"),
    year: integer("year"),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  },
  (t) => [
    index("doc_user_idx").on(t.userId),
    index("doc_status_idx").on(t.status),
    index("doc_hash_idx").on(t.fileHash),
    index("doc_year_idx").on(t.year),
  ]
);

export const extraction = sqliteTable("extraction", {
  id: text("id").primaryKey(),
  documentId: text("document_id").notNull().references(() => document.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  documentType: text("document_type"),
  documentTypeConfidence: real("document_type_confidence"),
  date: text("date"),
  invoiceNumber: text("invoice_number"),
  vendor: text("vendor"),
  client: text("client"),
  grossAmount: real("gross_amount"),
  netAmount: real("net_amount"),
  vatAmount: real("vat_amount"),
  vatRate: real("vat_rate"),
  currency: text("currency").default("EUR"),
  paymentStatus: text("payment_status"),
  paymentMethod: text("payment_method"),
  category: text("category"),
  subcategory: text("subcategory"),
  categoryConfidence: real("category_confidence"),
  confidence: real("confidence"),
  warnings: text("warnings"),
  reasoning: text("reasoning"),
  rawExtraction: text("raw_extraction"),
  reviewedAt: integer("reviewed_at", { mode: "timestamp" }),
  reviewedBy: text("reviewed_by"),
  reviewNotes: text("review_notes"),
  userOverrides: text("user_overrides"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const duplicateGroup = sqliteTable("duplicate_group", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  documentIds: text("document_ids").notNull(),
  reason: text("reason").notNull(),
  confidence: real("confidence").notNull(),
  resolvedAt: integer("resolved_at", { mode: "timestamp" }),
  resolution: text("resolution"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const matchGroup = sqliteTable("match_group", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  invoiceDocumentId: text("invoice_document_id").references(() => document.id),
  paymentDocumentId: text("payment_document_id").references(() => document.id),
  matchType: text("match_type").notNull(),
  confidence: real("confidence").notNull(),
  notes: text("notes"),
  resolvedAt: integer("resolved_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const customCategory = sqliteTable("custom_category", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  parentCategory: text("parent_category"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});

export const chatMessage = sqliteTable("chat_message", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  citations: text("citations"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(sql`(unixepoch())`),
});
