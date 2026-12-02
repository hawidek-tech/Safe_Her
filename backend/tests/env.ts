// Point every test at the isolated test database BEFORE any app module loads.
import 'dotenv/config';

process.env.NODE_ENV = 'test';
if (!process.env.TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL must be set for tests');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.SMS_PROVIDER = 'simulated';
process.env.PUSH_PROVIDER = 'simulated';
process.env.AI_PROVIDER = 'curated';
process.env.ENABLE_SIMULATOR = 'true';
process.env.AUDIO_STORAGE_DIR = './storage/test-audio';
