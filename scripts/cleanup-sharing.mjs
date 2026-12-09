import { cleanup, openDatabase } from '../src/sharing/server/database.mjs';

const db = openDatabase(process.env.SHARING_DATA_DIR);
try {
  console.log(`Deleted ${cleanup(db, Date.now())} expired or revoked share objects.`);
} finally {
  db.close();
}
