import 'dotenv/config';
import { defineConfig } from 'prisma/config';

const shadowDatabaseUrl = process.env['SHADOW_DATABASE_URL'];

export default defineConfig({
    schema: 'src/prisma/schema.prisma',
    migrations: { path: 'src/prisma/migrations' },
    datasource: {
        url: process.env['DATABASE_URL'] ?? '',
        ...(shadowDatabaseUrl ? { shadowDatabaseUrl } : {}),
    },
});
