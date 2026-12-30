// Generates src/openapi/plugin-metadata.ts: the @nestjs/swagger CLI plugin's output (DTO properties from their
// TypeScript types and class-validator decorators, controller parameters, JSDoc comments). The SWC build cannot run
// the plugin inline, so main.ts loads this file with SwaggerModule.loadPluginMetadata(). Run via `npm run openapi:generate`.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { PluginMetadataGenerator } = require('@nestjs/cli/lib/compiler/plugins/plugin-metadata-generator');
const { ReadonlyVisitor } = require('@nestjs/swagger/plugin');

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const started = Date.now();
new PluginMetadataGenerator().generate({
  visitors: [
    new ReadonlyVisitor({
      pathToSource: join(root, 'src', 'openapi'), // import paths in the generated file are relative to this
      introspectComments: true,
      classValidatorShim: true,
      dtoFileNameSuffix: ['.dto.ts', '.entity.ts'],
      controllerFileNameSuffix: ['.controller.ts'],
    }),
  ],
  outputDir: join(root, 'src', 'openapi'),
  filename: 'plugin-metadata.ts',
  tsconfigPath: join(root, 'tsconfig.build.json'),
  watch: false,
  printDiagnostics: false,
});
console.log(`plugin metadata written in ${((Date.now() - started) / 1000).toFixed(1)}s`);
