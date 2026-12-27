import { createPrismaAdapter } from './create-prisma-adapter';

describe('createPrismaAdapter', () => {
    describe('when the url has no sslmode', () => {
        it('builds an adapter', () => {
            expect(
                createPrismaAdapter('postgresql://u:p@localhost:5432/db'),
            ).toBeDefined();
        });
    });

    describe('when the url has sslmode=require', () => {
        it('builds an adapter without throwing', () => {
            expect(
                createPrismaAdapter(
                    'postgresql://u:p%40ss@host:5432/db?sslmode=require&x=1',
                ),
            ).toBeDefined();
        });
    });
});
