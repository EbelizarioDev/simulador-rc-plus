import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

const migrations = new URL('../drizzle/', import.meta.url);
const schema = readdirSync(migrations)
  .filter(name => name.endsWith('.sql'))
  .sort()
  .map(name => readFileSync(new URL(name, migrations), 'utf8'))
  .join('\n');

export function localDB() {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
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
