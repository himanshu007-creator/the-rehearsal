import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

/**
 * Neon over HTTP: one round trip per query, no pool to keep warm, which is what
 * a serverless function wants. Thirty people pressing at once is thirty short
 * queries, not thirty held connections.
 */
const sql = neon(process.env.DATABASE_URL!);

export const db = drizzle(sql, { schema });
export * from "./schema";
