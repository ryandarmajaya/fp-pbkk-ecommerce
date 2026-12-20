import 'reflect-metadata';
import { config } from 'dotenv';

// Tes selalu memakai database tes.
config({ path: '.env.test', override: true, quiet: true });
