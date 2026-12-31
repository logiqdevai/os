// Generates src/assets/openapi/responses.json: a JSON schema for the success response of every controller handler,
// derived by the TypeScript checker from the handler's (inferred) return type. Handlers mostly return Prisma results
// or service objects, not response classes, so @nestjs/swagger cannot see their shape. main.ts (src/openapi/openapi.ts)
// attaches these schemas to operations that declare no response type of their own (an explicit @ApiOkResponse wins).
//
// Output: { operations: { "<Controller>_<method>": { schema, binary? } }, schemas: { <Name>: schema } }
// Keys match @nestjs/swagger's default operationId. Run via `npm run openapi:generate`.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const srcDir = join(root, 'src');
const outFile = join(srcDir, 'assets', 'openapi', 'responses.json');

const HTTP_DECORATORS = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete', 'All', 'Options', 'Head']);
const MAX_DEPTH = 6;
// Image key columns that shared/media/media-urls.ts swaps for public URLs in every JSON response.
const MEDIA_KEYS = { profile_photo_key: 'profile_photo_url', logo_key: 'logo_url', logo_dark_key: 'logo_dark_url' };
// Aliases that mean "any JSON value".
const ANY_JSON = new Set(['JsonValue', 'InputJsonValue', 'JsonObject', 'JsonArray', 'InputJsonObject', 'NullableJsonNullValueInput']);
// Generic helper names that must never become component names.
const UNNAMEABLE = new Set(['Promise', 'Record', 'Partial', 'Pick', 'Omit', 'Required', 'Readonly', 'Awaited', 'ReturnType', 'Array', 'Object', 'Function', 'Error']);

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (f !== 'generated') walk(p, out); }
    else if (p.endsWith('.controller.ts')) out.push(p);
  }
  return out;
}

const config = ts.getParsedCommandLineOfConfigFile(join(root, 'tsconfig.build.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n')); } });
const files = walk(srcDir);
const started = Date.now();
// strictNullChecks only here (the project compiles without it): otherwise `Date | null` loses its null and no field
// could be documented as nullable. This program only reads types; it never emits or reports diagnostics.
const program = ts.createProgram(files, { ...config.options, strictNullChecks: true, noEmit: true, incremental: false });
const checker = program.getTypeChecker();

const components = {}; // name → schema
const componentOf = new Map(); // ts.Type → name
const F = ts.TypeFlags;

function decoratorName(d) {
  const e = d.expression;
  if (ts.isCallExpression(e)) return ts.isIdentifier(e.expression) ? e.expression.text : ts.isPropertyAccessExpression(e.expression) ? e.expression.name.text : undefined;
  return ts.isIdentifier(e) ? e.text : undefined;
}
const decoratorsOf = (node) => (ts.canHaveDecorators(node) ? ts.getDecorators(node) ?? [] : []);

function declaredInProject(sym) {
  const decl = sym?.declarations?.[0];
  if (!decl) return false;
  const file = decl.getSourceFile().fileName.split('/').join(sep);
  return file.startsWith(srcDir) && !file.includes(`${sep}generated${sep}`);
}

/** Component name for a named type declared in our code (interfaces, classes, non-generic type aliases), else undefined. */
function nameFor(type) {
  if (type.aliasSymbol && !type.aliasTypeArguments?.length && declaredInProject(type.aliasSymbol)) return type.aliasSymbol.name;
  const sym = type.getSymbol();
  if (!type.aliasSymbol && sym && (sym.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.Class)) && !(type.typeArguments?.length) && declaredInProject(sym)) return sym.name;
  return undefined;
}

function isFunctionLike(type) {
  return type.getCallSignatures().length > 0 && checker.getPropertiesOfType(type).length === 0;
}

function propType(prop) {
  return checker.getTypeOfSymbol(prop);
}

function convert(type, depth, stack) {
  const flags = type.flags;
  if (flags & (F.Any | F.Unknown)) return {};
  if (flags & (F.Void | F.Undefined | F.Never)) return undefined;
  if (flags & F.Null) return { nullable: true };
  if (flags & F.StringLiteral) return { type: 'string', enum: [type.value] };
  if (flags & F.NumberLiteral) return { type: 'number', enum: [type.value] };
  if (flags & F.BooleanLiteral) return { type: 'boolean' };
  if (flags & (F.String | F.TemplateLiteral | F.StringMapping)) return { type: 'string' };
  if (flags & F.Number) return { type: 'number' };
  if (flags & F.Boolean) return { type: 'boolean' };
  if (flags & (F.BigInt | F.BigIntLiteral)) return { type: 'string', format: 'int64' };
  if (flags & F.ESSymbolLike) return undefined;

  if (type.aliasSymbol && ANY_JSON.has(type.aliasSymbol.name)) return {};

  if (type.isUnion()) return convertUnion(type, depth, stack);

  if (flags & F.Object || type.isIntersection()) {
    const symName = type.getSymbol()?.name;
    if (symName === 'Date') return { type: 'string', format: 'date-time' };
    if (symName === 'Decimal') return { type: 'string', format: 'decimal' };
    if (symName === 'Buffer' || symName === 'Uint8Array' || symName === 'StreamableFile' || symName === 'Readable') return { type: 'string', format: 'binary' };
    if (symName === 'Promise') return convert(checker.getAwaitedType(type) ?? type, depth, stack);
    if (checker.isArrayType(type) || symName === 'ReadonlyArray' || symName === 'Set') {
      const [item] = checker.getTypeArguments(type);
      return { type: 'array', items: (item && convert(item, depth + 1, stack)) ?? {} };
    }
    if (checker.isTupleType(type)) {
      const items = checker.getTypeArguments(type).map((t) => convert(t, depth + 1, stack) ?? {});
      return { type: 'array', items: items.length === 1 ? items[0] : items.length ? { oneOf: items } : {}, minItems: items.length, maxItems: items.length };
    }
    if (symName === 'Map') {
      const [, value] = checker.getTypeArguments(type);
      return { type: 'object', additionalProperties: (value && convert(value, depth + 1, stack)) ?? {} };
    }
    if (isFunctionLike(type)) return undefined;

    const name = nameFor(type);
    if (name) {
      if (componentOf.has(type)) return { $ref: `#/components/schemas/${componentOf.get(type)}` };
      let unique = name;
      for (let i = 2; components[unique]; i++) unique = `${name}${i}`;
      componentOf.set(type, unique);
      components[unique] = { type: 'object' }; // placeholder: breaks recursion
      components[unique] = convertObject(type, 0, new Set([type])) ?? { type: 'object' };
      return { $ref: `#/components/schemas/${unique}` };
    }
    if (depth > MAX_DEPTH || stack.has(type)) return { type: 'object' };
    stack.add(type);
    try { return convertObject(type, depth, stack); } finally { stack.delete(type); }
  }
  return {};
}

function convertUnion(type, depth, stack) {
  let nullable = false;
  let hasBool = false;
  const rest = [];
  for (const t of type.types) {
    if (t.flags & F.Null) nullable = true;
    else if (t.flags & (F.Undefined | F.Void | F.Never)) continue;
    else if (t.flags & F.BooleanLiteral) hasBool = true;
    else rest.push(t);
  }
  const withNull = (s) => (nullable && s ? (s.$ref ? { allOf: [s], nullable: true } : { ...s, nullable: true }) : s);
  if (!rest.length) return withNull(hasBool ? { type: 'boolean' } : undefined) ?? (nullable ? { nullable: true } : undefined);
  if (!hasBool && rest.every((t) => t.flags & F.StringLiteral)) return withNull({ type: 'string', enum: rest.map((t) => t.value) });
  if (!hasBool && rest.every((t) => t.flags & F.NumberLiteral)) return withNull({ type: 'number', enum: rest.map((t) => t.value) });
  const parts = rest.map((t) => convert(t, depth, stack)).filter(Boolean);
  if (hasBool) parts.push({ type: 'boolean' });
  // Collapse duplicates ("string" | "foo" → string), and an any-member makes the whole union any.
  if (parts.some((p) => !Object.keys(p).length)) return {};
  const seen = new Map();
  for (const p of parts) {
    const key = JSON.stringify(p.type === 'string' && p.enum ? { type: 'string', enum: true } : p);
    if (!seen.has(key)) seen.set(key, p);
  }
  let unique = [...seen.values()];
  if (unique.some((p) => p.type === 'string' && !p.enum)) unique = unique.filter((p) => !(p.type === 'string' && p.enum));
  if (unique.length === 1) return withNull(unique[0]);
  return withNull({ oneOf: unique });
}

/** The documentation comment of a property, following mapped/derived symbols back to their declaration. */
function docOf(prop) {
  let text = ts.displayPartsToString(prop.getDocumentationComment(checker)).trim();
  if (!text && prop.links?.syntheticOrigin) text = ts.displayPartsToString(prop.links.syntheticOrigin.getDocumentationComment(checker)).trim();
  if (!text) {
    const target = prop.links?.target ?? prop.target;
    if (target && target !== prop) text = ts.displayPartsToString(target.getDocumentationComment(checker)).trim();
  }
  return text ? cleanDoc(text) : undefined;
}

/** Public text from a schema comment: drops internal feature-spec references ("01 §127 —", "(01 §64)"). */
function cleanDoc(text) {
  let t = text.replace(/\s+/g, ' ').trim();
  t = t.replace(/\s*\([^()]*§[^()]*\)/g, '');
  t = t.replace(/^(?:\d{2}\s*)?§\s*[\d–\-, §]+(?:\s*[—:-]\s*|\s+)/, '');
  t = t.replace(/\b\d{2}\s*§\s*\d+(?:\s*[–-]\s*\d+)?(?:\s*,\s*§?\s*\d+)*\s*[—:-]?\s*/g, '');
  t = t.replace(/§\s*\d+(?:[–-]\d+)?/g, '').replace(/\s+([.,;:])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  t = t.replace(/^[—:;,.\-\s]+/, '');
  if (!/[a-z]{3}/i.test(t)) return undefined;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function convertObject(type, depth, stack) {
  const properties = {};
  const required = [];
  for (const prop of checker.getPropertiesOfType(type)) {
    if (prop.flags & (ts.SymbolFlags.Method | ts.SymbolFlags.Prototype)) continue;
    if (prop.name.startsWith('__') || prop.name.startsWith('#')) continue;
    const pt = propType(prop);
    if (isFunctionLike(pt)) continue;
    let schema = convert(pt, depth + 1, stack);
    if (schema === undefined && !(pt.flags & F.Undefined)) continue;
    schema ??= {};
    let key = prop.name;
    if (MEDIA_KEYS[key]) { key = MEDIA_KEYS[key]; schema = { type: 'string', format: 'uri', nullable: true }; }
    // Field documentation (`///` comments in schema.prisma, JSDoc on interfaces) becomes the description, on scalar fields only:
    // object schemas are hoisted into components by their JSON, and a per-field text would split identical shapes.
    const doc = docOf(prop);
    if (doc && !schema.$ref && schema.type !== 'object' && !schema.properties && !(schema.type === 'array' && schema.items?.properties)) schema = { ...schema, description: doc };
    properties[key] = schema;
    const optional = (prop.flags & ts.SymbolFlags.Optional) || (pt.isUnion() && pt.types.some((t) => t.flags & F.Undefined));
    if (!optional) required.push(key);
  }
  const out = { type: 'object' };
  const index = checker.getIndexInfosOfType(type).find((i) => i.keyType.flags & (F.String | F.Number));
  if (Object.keys(properties).length) out.properties = properties;
  if (required.length) out.required = required;
  if (index) out.additionalProperties = convert(index.type, depth + 1, stack) ?? {};
  return out;
}

const operations = {};
let total = 0;
let typed = 0;
const untyped = [];
for (const file of files) {
  const sf = program.getSourceFile(file);
  if (!sf) continue;
  ts.forEachChild(sf, function visit(node) {
    if (!ts.isClassDeclaration(node) || !node.name) return;
    if (!decoratorsOf(node).some((d) => decoratorName(d) === 'Controller')) return;
    for (const member of node.members) {
      if (!ts.isMethodDeclaration(member) || !member.name) continue;
      const decorators = decoratorsOf(member).map(decoratorName);
      if (!decorators.some((d) => HTTP_DECORATORS.has(d))) continue;
      const methodName = member.name.getText(sf);
      const key = `${node.name.text}_${methodName}`;
      total++;
      // @Res() without passthrough: the handler writes the response itself (files, redirects, streams).
      const rawResponse = member.parameters.some((p) => decoratorsOf(p).some((d) => {
        const n = decoratorName(d);
        if (n !== 'Res' && n !== 'Response') return false;
        return !(ts.isCallExpression(d.expression) && d.expression.arguments.some((a) => a.getText(sf).includes('passthrough')));
      }));
      if (rawResponse || decorators.includes('Redirect') || decorators.includes('Sse')) continue;
      const signature = checker.getSignatureFromDeclaration(member);
      if (!signature) continue;
      const returned = checker.getAwaitedType(checker.getReturnTypeOfSignature(signature)) ?? checker.getReturnTypeOfSignature(signature);
      let schema;
      try { schema = convert(returned, 0, new Set()); } catch (e) { console.warn(`  ${key}: ${e.message}`); continue; }
      if (schema === undefined) { operations[key] = { empty: true }; typed++; continue; }
      if (!Object.keys(schema).length) { untyped.push(`${relative(root, file)} ${key}`); continue; }
      operations[key] = schema.format === 'binary' ? { binary: true } : { schema };
      typed++;
    }
  });
}

// ── Shared shapes ────────────────────────────────────────────────────────────────────────────────────────────────
// Handlers return the same Prisma shapes over and over; inlined, the document would be several times larger.
// Object schemas that occur more than once are hoisted into components, innermost first, named after the Prisma model
// whose fields they use (schema.prisma), else after the first operation that returns them.
const MIN_HOIST = 300; // characters of JSON
const models = parsePrismaModels(readFileSync(join(root, 'prisma', 'schema.prisma'), 'utf8'));
const sortedOps = Object.keys(operations).sort();
const isHoistable = (s) => s && s.type === 'object' && s.properties;

for (let pass = 0; pass < 8; pass++) {
  // Count every object schema (by its JSON), remembering where it first occurs.
  const seen = new Map(); // json → { count, where, schema, depth }
  const scan = (s, where, depth) => {
    if (!s || typeof s !== 'object') return;
    if (Array.isArray(s)) { s.forEach((x) => scan(x, where, depth)); return; }
    for (const [k, v] of Object.entries(s)) scan(v, k === 'properties' || k === 'items' || k === 'additionalProperties' || k === 'oneOf' || k === 'allOf' ? where : [...where, k], depth + 1);
    if (isHoistable(s)) {
      const json = JSON.stringify(s);
      if (json.length < MIN_HOIST) return;
      const entry = seen.get(json);
      if (entry) entry.count++; else seen.set(json, { count: 1, where, schema: s, depth });
    }
  };
  for (const key of sortedOps) if (operations[key].schema) scan(operations[key].schema, [key], 0);
  for (const name of Object.keys(components).sort()) scan(components[name], [name], 0);
  // Innermost first: hoist only schemas with no hoistable duplicate left inside them.
  const dupes = [...seen.entries()].filter(([, e]) => e.count > 1);
  if (!dupes.length) break;
  const leaf = dupes.filter(([json]) => !dupes.some(([other]) => other !== json && json.includes(other)));
  const refs = new Map();
  for (const [json, entry] of leaf) {
    const name = uniqueName(shapeName(entry.schema, entry.where));
    components[name] = entry.schema;
    refs.set(json, { $ref: `#/components/schemas/${name}` });
  }
  const replace = (s, top) => {
    if (!s || typeof s !== 'object') return s;
    if (Array.isArray(s)) return s.map((x) => replace(x, false));
    if (!top && isHoistable(s)) { const r = refs.get(JSON.stringify(s)); if (r) return r; }
    return Object.fromEntries(Object.entries(s).map(([k, v]) => [k, replace(v, false)]));
  };
  for (const key of sortedOps) if (operations[key].schema) operations[key].schema = replace(operations[key].schema, false);
  for (const name of Object.keys(components)) components[name] = replace(components[name], true);
}

function parsePrismaModels(schema) {
  const out = [];
  for (const m of schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const fields = new Set();
    const scalars = new Set();
    for (const line of m[2].split('\n')) {
      const f = line.trim().match(/^(\w+)\s+(\w+)(\[\])?(\?)?/);
      if (!f || line.trim().startsWith('@@') || line.trim().startsWith('//')) continue;
      fields.add(f[1]);
      if (!line.includes('@relation') && !/^[A-Z]/.test(f[2]) || ['String', 'Int', 'BigInt', 'Float', 'Decimal', 'Boolean', 'DateTime', 'Json', 'Bytes'].includes(f[2])) scalars.add(f[1]);
    }
    out.push({ name: m[1], fields, scalars });
  }
  return out;
}

function shapeName(schema, where) {
  const keys = Object.keys(MEDIA_KEYS).reduce((ks, k) => ks.map((x) => (x === MEDIA_KEYS[k] ? k : x)), Object.keys(schema.properties));
  let best;
  if (keys.includes('id')) {
    for (const m of models) {
      if (!keys.every((k) => m.fields.has(k))) continue;
      const missing = [...m.scalars].filter((k) => !keys.includes(k)).length;
      if (!best || missing < best.missing) best = { model: m, missing };
    }
  }
  if (best) return best.missing === 0 && keys.every((k) => best.model.scalars.has(k)) ? best.model.name : `${best.model.name}Summary`;
  const [op, ...path] = where;
  const [controller, method = ''] = op.split('_');
  const pascal = (s) => s.replace(/(^|[_\-\s.])(\w)/g, (_, __, c) => c.toUpperCase()).replace(/\W/g, '');
  return `${controller.replace(/Controller$/, '')}${pascal(method)}${path.map(pascal).join('')}` || 'Shape';
}

function uniqueName(name) {
  let unique = name;
  for (let i = 2; components[unique]; i++) unique = `${name}${i}`;
  return unique;
}

mkdirSync(dirname(outFile), { recursive: true });
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(outFile, JSON.stringify({ operations: sorted(operations), schemas: sorted(components) }) + '\n');
console.log(`response schemas: ${typed}/${total} handlers typed, ${Object.keys(components).length} named schemas, ${((Date.now() - started) / 1000).toFixed(1)}s → ${relative(root, outFile)}`);
if (untyped.length && process.argv.includes('--verbose')) console.log(`untyped (return any):\n  ${untyped.join('\n  ')}`);
