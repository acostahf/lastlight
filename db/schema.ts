import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
export const campaigns = sqliteTable('campaigns', {id:text('id').primaryKey(),state:text('state').notNull(),revision:integer('revision').notNull().default(0)});
