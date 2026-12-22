import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function localDB() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../drizzle/0000_rangers.sql',import.meta.url),'utf8'));
  return {
    prepare(query) {
      const statement = db.prepare(query);
      return { bind: (...values) => ({
        all: () => ({results:statement.all(...values)}),
        run: () => statement.run(...values)
      }) };
    },
    batch(statements) {
      db.exec('BEGIN');
      try {
        const result = statements.map(s => s.all());
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };
}
