const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '.env') });

const { connectDB, disconnectDB, getDBStatus, maskMongoUri } = require('./config/database');

const rawUri = (process.env.MONGODB_URI || '').trim() || 'mongodb://127.0.0.1:27017/hub_learning';

console.log('=== Hub Learning MongoDB Connection Test ===');
console.log('Target URI:', maskMongoUri(rawUri));
console.log('Attempting connection...\n');

connectDB()
  .then(() => {
    const status = getDBStatus();
    console.log('SUCCESS: Connected to MongoDB!');
    console.log('   Host:', status.host);
    console.log('   Port:', status.port);
    console.log('   Database:', status.database);
    console.log('   State:', status.state);
    return disconnectDB();
  })
  .then(() => {
    console.log('\nDisconnected cleanly. MongoDB configuration is valid.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('FAILED:', err.message);
    process.exit(1);
  });
