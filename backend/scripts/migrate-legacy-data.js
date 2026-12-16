const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const dotenv = require('dotenv');
const { MongoClient } = require('mongodb');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const COLLECTIONS = [
  'users',
  'hubs',
  'topics',
  'quizzes',
  'projects',
  'progresses',
  'activities',
];

const findFreePort = () =>
  new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
    srv.on('error', reject);
  });

const findLocalMongodBinary = () => {
  const cacheDir = path.join(os.homedir(), '.cache', 'mongodb-binaries');
  if (fs.existsSync(cacheDir)) {
    const entries = fs
      .readdirSync(cacheDir)
      .filter((name) => name.startsWith('mongod'))
      .sort()
      .reverse();
    if (entries.length > 0) {
      return path.join(cacheDir, entries[0]);
    }
  }
  return 'mongod';
};

const startTempReaderMongod = async (legacyDir) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-legacy-migrate-'));
  fs.cpSync(legacyDir, tmpDir, { recursive: true });

  // Remove any leftover lock file in the temporary copy only
  const lockFile = path.join(tmpDir, 'mongod.lock');
  if (fs.existsSync(lockFile)) {
    fs.writeFileSync(lockFile, '');
  }

  const port = await findFreePort();
  const binary = findLocalMongodBinary();

  const child = spawn(
    binary,
    [
      '--dbpath',
      tmpDir,
      '--port',
      String(port),
      '--bind_ip',
      '127.0.0.1',
      '--noauth',
      '--nounixsocket',
      '--wiredTigerCacheSizeGB',
      '0.25',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Timed out waiting for temporary legacy reader mongod to start.'));
    }, 30000);

    const onData = (chunk) => {
      const text = chunk.toString();
      if (/waiting for connections/i.test(text)) {
        clearTimeout(timeout);
        resolve();
      }
    };

    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
    child.on('exit', (code) => {
      if (code !== null && code !== 0) {
        clearTimeout(timeout);
        reject(new Error(`Temporary legacy reader mongod exited with code ${code}.`));
      }
    });
  });

  const stop = async () => {
    child.stdout?.destroy();
    child.stderr?.destroy();
    await new Promise((resolve) => {
      if (child.killed || child.exitCode !== null) {
        return resolve();
      }
      child.once('close', () => resolve());
      child.kill('SIGTERM');
      const timer = setTimeout(() => {
        if (child.exitCode === null) {
          child.kill('SIGKILL');
        }
        resolve();
      }, 5000);
      timer.unref();
    });
    fs.rmSync(tmpDir, { recursive: true, force: true });
  };

  return { uri: `mongodb://127.0.0.1:${port}/test`, stop };
};

const getConflictQuery = (collectionName, doc) => {
  const orConditions = [{ _id: doc._id }];
  if (collectionName === 'users' && doc.email) {
    orConditions.push({ email: String(doc.email).toLowerCase() });
  } else if ((collectionName === 'hubs' || collectionName === 'topics') && doc.slug) {
    orConditions.push({ slug: String(doc.slug).toLowerCase() });
  } else if (collectionName === 'quizzes' && doc.topicSlug) {
    orConditions.push({ topicSlug: String(doc.topicSlug).toLowerCase() });
  } else if (collectionName === 'progresses' && doc.user && doc.topicSlug) {
    orConditions.push({ user: doc.user, topicSlug: doc.topicSlug });
  }
  return orConditions.length === 1 ? orConditions[0] : { $or: orConditions };
};

const migrate = async () => {
  const fromArgIndex = process.argv.indexOf('--from-uri');
  const explicitFromUri = fromArgIndex !== -1 ? process.argv[fromArgIndex + 1] : null;
  const targetUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hub_learning';
  const legacyDir = path.join(__dirname, '..', '.mongodb_data');

  let tempReader = null;
  let sourceClient = null;
  let targetClient = null;

  try {
    const clientOpts = (uri) => ({
      serverSelectionTimeoutMS: 20000,
      ...( /^mongodb\+srv:/i.test(uri) ? {} : { family: 4 } ),
    });

    targetClient = new MongoClient(targetUri, clientOpts(targetUri));
    await targetClient.connect();

    let sourceUri = explicitFromUri;
    if (!sourceUri) {
      if (!fs.existsSync(legacyDir)) {
        console.log('[Migrate] No legacy .mongodb_data directory found; nothing to migrate.');
        return;
      }
      console.log(`[Migrate] Reading legacy data safely from copy of: ${legacyDir}`);
      tempReader = await startTempReaderMongod(legacyDir);
      sourceUri = tempReader.uri;
    }

    sourceClient = new MongoClient(sourceUri, clientOpts(sourceUri));
    await sourceClient.connect();

    const sourceDb = sourceClient.db();
    const targetDb = targetClient.db();

    console.log(`[Migrate] Source DB: ${sourceDb.databaseName} -> Target DB: ${targetDb.databaseName}`);

    const available = new Set((await sourceDb.listCollections().toArray()).map((c) => c.name));

    for (const colName of COLLECTIONS) {
      if (!available.has(colName)) {
        console.log(`[Migrate] ${colName}: not present in source, skipping.`);
        continue;
      }

      const docs = await sourceDb.collection(colName).find({}).toArray();
      const targetCol = targetDb.collection(colName);
      let inserted = 0;
      let skipped = 0;

      for (const doc of docs) {
        const exists = await targetCol.findOne(getConflictQuery(colName, doc), { projection: { _id: 1 } });
        if (exists) {
          skipped++;
          continue;
        }
        await targetCol.insertOne(doc);
        inserted++;
      }

      console.log(`[Migrate] ${colName}: ${inserted} migrated, ${skipped} already existed.`);
    }

    console.log('[Migrate] Non-destructive legacy data migration completed.');
  } finally {
    if (sourceClient) await sourceClient.close().catch(() => {});
    if (targetClient) await targetClient.close().catch(() => {});
    if (tempReader) await tempReader.stop().catch(() => {});
  }
};

if (require.main === module) {
  migrate()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Migrate] Error:', err.message);
      process.exit(1);
    });
}

module.exports = migrate;
