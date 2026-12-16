import * as SQLite from 'expo-sqlite';
import { CREATE_TABLES_SQL, DATABASE_NAME } from './schema';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
      await db.execAsync(CREATE_TABLES_SQL);
      return db;
    })();
  }
  return dbPromise;
}
