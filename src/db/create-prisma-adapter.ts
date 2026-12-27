import { PrismaPg } from '@prisma/adapter-pg';

const CONNECTION_TIMEOUT_MS = 5000;

export function createPrismaAdapter(databaseUrl: string): PrismaPg {
    const url = new URL(databaseUrl);
    const sslMode = url.searchParams.get('sslmode');

    // Prisma 6 treated sslmode=require as "encrypt, don't verify"; node-pg verifies the chain,
    // which fails against managed Postgres with a private CA.
    if (sslMode === 'require') {
        url.searchParams.delete('sslmode');

        return new PrismaPg({
            connectionString: url.toString(),
            connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
            ssl: { rejectUnauthorized: false },
        });
    }

    return new PrismaPg({
        connectionString: databaseUrl,
        connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    });
}
