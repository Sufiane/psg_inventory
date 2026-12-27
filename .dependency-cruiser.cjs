/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
    forbidden: [
        {
            name: 'no-orm-outside-db',
            comment:
                'Prisma may only be imported by the db layer: anything under src/db/, or any *.db.ts file wherever it lives (so a colocated *.usecase.db.ts under src/api/ stays legal). Api services and controllers go through a db token.',
            severity: 'error',
            from: {
                pathNot: ['^src/db/', '^src/prisma/generated/', '\\.db\\.ts$', '\\.(int-)?spec\\.ts$', '/test-support/'],
            },
            to: {
                path: ['^src/prisma/generated/', '^node_modules/@prisma/(client|adapter-pg)'],
                dependencyTypesNot: ['type-only'],
            },
        },
        {
            name: 'no-db-from-controller',
            comment:
                'Controllers are the http boundary; they must call api services, never the db layer directly. Type-only imports are exempt — they are erased at compile time (mirrors no-orm-outside-db).',
            severity: 'error',
            from: { path: '\\.controller\\.ts$' },
            to: { path: ['^src/db/', '\\.db\\.ts$'], dependencyTypesNot: ['type-only'] },
        },
        {
            name: 'no-prisma-service-outside-db',
            comment:
                "PrismaService is the db layer's own handle on the ORM. Api services, controllers and their modules reach the database through a db token, never by importing PrismaService. PrismaModule is listed too: importing it hands PrismaService to every provider in the importing module, which is the same leak by another route. Usecase modules are exempt because they wire PrismaModule into usecase-db providers that own their own transactions.",
            severity: 'error',
            from: { pathNot: ['^src/db/', '\\.db\\.ts$', '\\.module\\.ts$', '\\.(int-)?spec\\.ts$', '/test-support/'] },
            to: {
                path: ['^src/db/prisma\\.service\\.ts$', '^src/db/prisma\\.module\\.ts$'],
            },
        },
        {
            name: 'no-api-from-db',
            comment:
                'The db layer is a leaf — it must never import upward from src/api. Prevents tangling http concerns into data access.',
            severity: 'error',
            from: { path: '^src/db/' },
            to: { path: '^src/api/' },
        },
        {
            name: 'no-circular',
            comment: 'Circular dependencies are usually a sign of a missing abstraction.',
            severity: 'error',
            from: {},
            to: { circular: true },
        },
        {
            name: 'no-orphans',
            comment: 'Files that nothing imports are usually dead code.',
            severity: 'warn',
            from: {
                orphan: true,
                pathNot: [
                    '\\.d\\.ts$',
                    '\\.(int-)?spec\\.ts$',
                    '/test-support/',
                    '(^|/)tsconfig\\.json$',
                    '(^|/)\\.[^/]+\\.(js|cjs|mjs|ts)$',
                    '^src/main\\.ts$',
                ],
            },
            to: {},
        },
        {
            name: 'no-domain-exception-in-db',
            comment:
                'db files return raw query results or null; deciding to throw a DomainException belongs to the service/usecase (CLAUDE.md hexagonal split).',
            severity: 'error',
            from: { path: ['^src/db/', '\\.db\\.ts$'], pathNot: ['\\.(int-)?spec\\.ts$', '/test-support/'] },
            to: { path: ['^src/common/exceptions/(domain\\.exception|error-codes\\.enum)\\.ts$'] },
        },
    ],
    options: {
        doNotFollow: { path: ['node_modules', '^src/prisma/generated/'] },
        tsConfig: { fileName: 'tsconfig.json' },
        tsPreCompilationDeps: true,
        enhancedResolveOptions: {
            exportsFields: ['exports'],
            conditionNames: ['import', 'require', 'node', 'default'],
        },
        reporterOptions: {
            text: { highlightFocused: true },
        },
    },
};
