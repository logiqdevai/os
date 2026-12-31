/**
 * Writes src/assets/openapi/openapi.json, the static OpenAPI document of the REST API, without connecting to anything: the app is
 * created in preview mode (modules and controllers are scanned, no provider is instantiated).
 *
 *   node dist/openapi/export.js            write src/assets/openapi/openapi.json
 *   node dist/openapi/export.js --check    fail when openapi.json is stale, an operation has no summary or tag, or two
 *                                          DTO classes share a schema name
 *
 * Run through `npm run openapi:generate` / `npm run openapi:check`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';

// The app validates its environment on import. Preview mode connects to nothing, so placeholders are enough.
process.env.NODE_ENV ??= 'test';
process.env.DATABASE_URL ??= 'postgresql://openapi:openapi@localhost:5432/openapi';
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.JWT_SECRET ??= 'openapi-export-placeholder-secret';
process.env.SWAGGER_ENABLED = 'true';

// In assets so builds ship it: the API reference module (modules/api-reference) serves it and its llms.txt files.
const OUT_FILE = join(__dirname, '..', '..', 'src', 'assets', 'openapi', 'openapi.json');
const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

async function main() {
    const check = process.argv.includes('--check');
    const { AppModule } = await import('../app.module');
    const { createOpenApiDocument } = await import('./openapi');
    // Two DTO classes with one name overwrite each other's schema; @nestjs/swagger only warns. Collect those warnings.
    const warnings: string[] = [];
    const logger = {
        log: () => undefined, debug: () => undefined, verbose: () => undefined,
        warn: (message: unknown) => { warnings.push(String(message)); },
        error: (message: unknown, ...rest: unknown[]) => console.error(message, ...rest),
    };
    const app = await NestFactory.create(AppModule, { preview: true, logger, abortOnError: false });
    const document = await createOpenApiDocument(app);
    const json = JSON.stringify(document, null, 2) + '\n';

    const problems: string[] = warnings.filter((w) => w.includes('Duplicate DTO')).map((w) => `${w.split('\n')[0]} Give one of them @ApiSchema({ name: '<Module><Name>' }).`);
    let total = 0;
    let withResponse = 0;
    for (const [path, item] of Object.entries(document.paths)) {
        for (const method of HTTP_METHODS) {
            const op = (item as Record<string, any>)[method];
            if (!op) continue;
            total++;
            const where = `${method.toUpperCase()} ${path} (${op.operationId})`;
            if (!op.summary) problems.push(`${where}: no @ApiOperation summary`);
            if (!op.tags?.length) problems.push(`${where}: no @ApiTags`);
            if (Object.values<any>(op.responses ?? {}).some((r) => r.content)) withResponse++;
        }
    }
    console.log(`openapi: ${total} operations, ${withResponse} with a response schema, ${Object.keys(document.components?.schemas ?? {}).length} schemas`);

    if (check) {
        if (!existsSync(OUT_FILE) || readFileSync(OUT_FILE, 'utf8') !== json) problems.push('openapi.json is stale: run `npm run openapi:generate`');
    } else {
        writeFileSync(OUT_FILE, json);
        console.log(`openapi: wrote ${OUT_FILE}`);
    }
    if (problems.length) {
        console.error(`openapi: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
        process.exitCode = 1;
    }
    await app.close().catch(() => undefined);
    process.exit();
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
