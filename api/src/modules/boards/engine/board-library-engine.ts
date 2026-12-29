import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Injectable } from '@nestjs/common';
import { BoardSession, HeadlessBoardEngine } from './headless-board-engine';

const importEsm = new Function('specifier', 'return import(specifier)') as (specifier: string) => Promise<any>;

/** A published library asset as stored in `board_library_versions.manifest` (thumbnails left out). */
export interface LibraryAssetInfo { key: string; type: 'COMPONENT' | 'COMPONENT_SET' | 'STYLE' | 'VARIABLE_COLLECTION'; name: string; description: string; source_id: string; content_hash: string }
export interface LibraryManifestJson { revision_id: string; previous_revision_id: string | null; published_at: string; assets: LibraryAssetInfo[] }
export interface LibraryAssetChange { kind: 'added' | 'modified' | 'removed' | 'renamed' | string; key: string; type: string; name: string; previous_name?: string }

/**
 * 21 §7 Libraries on OpenPencil's own library model (`@open-pencil/core/library`): a publication is a portable revision
 * of the board's components, component sets, styles and variable collections; a subscriber board materializes assets
 * from it (component definitions on its internal library page, then instances) and takes later revisions in place with
 * `updateLibraryDefinitions`, so instances and their overrides survive. Revisions are stored gzip-compressed JSON.
 */
@Injectable()
export class BoardLibraryEngine {
    private lib: Promise<any> | null = null;
    constructor(private readonly engine: HeadlessBoardEngine) { }

    private library() {
        this.lib ??= this.engine.load().then(() => importEsm('@open-pencil/core/library'));
        return this.lib;
    }

    /** Publishable assets of a board right now (for the publish dialog). */
    async publishable(state: Uint8Array) {
        const lib = await this.library();
        const { result } = await this.engine.session(state, (s) => {
            const roots = lib.publishableLibraryRoots(s.graph) as { id: string; name: string; type: string }[];
            const styles = lib.publishableLibraryStyles(s.graph) as { id: string; name: string; sharedStyleType?: string }[];
            const collections = lib.publishableLibraryCollections(s.graph) as { id: string; name: string; variableIds?: string[] }[];
            return {
                components: roots.map((n) => ({ id: n.id, name: n.name, type: n.type })),
                styles: styles.map((n) => ({ id: n.id, name: n.name, kind: n.sharedStyleType ?? null })),
                collections: collections.map((c) => ({ id: c.id, name: c.name, variables: c.variableIds?.length ?? 0 })),
            };
        });
        return result;
    }

    /**
     * Publish inside an edit session of the library board (the document records asset keys and the publication so the
     * next one follows it). Returns the stored revision bytes and manifest.
     */
    async publishIn(s: BoardSession, input: { libraryId: string; name: string; description?: string }): Promise<{ bytes: Buffer; manifest: LibraryManifestJson }> {
        const lib = await this.library();
        const revision = await lib.publishLibraryInDocument(s.graph, { libraryId: input.libraryId, name: input.name, description: input.description ?? '' });
        if (!revision.manifest.assets.length) throw Object.assign(new Error('Nothing to publish: create components, styles or variables first'), { code: 'board_library_empty' });
        const bytes = gzipSync(Buffer.from(JSON.stringify(lib.encodeStoredLibraryRevision(revision))));
        return { bytes, manifest: manifestJson(revision.manifest) };
    }

    private async revision(bytes: Uint8Array) {
        const lib = await this.library();
        return { lib, revision: lib.deserializeLibraryRevision(lib.decodeStoredLibraryValue(JSON.parse(gunzipSync(Buffer.from(bytes)).toString('utf8')))) };
    }

    /**
     * Insert assets of a revision into a subscriber board (inside its edit session): components / sets become instances
     * at x, y on `pageId` (default: the first page); styles and variable collections are brought in for the pickers.
     */
    async insertIn(s: BoardSession, bytes: Uint8Array, assetKeys: string[], opts: { pageId?: string; x?: number; y?: number }) {
        const { lib, revision } = await this.revision(bytes);
        const assets = revision.manifest.assets as { key: string; type: string; sourceId: string; name: string }[];
        const page = opts.pageId ? s.graph.getNode(opts.pageId) : s.graph.getPages()[0];
        if (!page || page.type !== 'CANVAS') throw Object.assign(new Error('Page not found'), { code: 'board_page_not_found' });
        const instances: string[] = [];
        const styles: string[] = [];
        const variables: string[] = [];
        let x = opts.x ?? 0;
        const y = opts.y ?? 0;
        for (const key of assetKeys) {
            const asset = assets.find((a) => a.key === key);
            if (!asset) throw Object.assign(new Error(`The library has no asset "${key}"`), { code: 'board_library_asset_not_found' });
            if (asset.type === 'COMPONENT' || asset.type === 'COMPONENT_SET') {
                const m = lib.materializeLibraryAsset(s.graph, revision, key) as { componentId: string; componentSetId: string | null };
                const id = s.editor.createInstanceFromComponent(m.componentId, x, y, page.id) as string | null;
                if (id) {
                    instances.push(id);
                    x += (s.graph.getNode(id)?.width ?? 100) + 40;
                }
            } else if (asset.type === 'STYLE') {
                styles.push(asset.sourceId);
            } else {
                const collection = revision.graph.variableCollections?.get?.(asset.sourceId) as { variableIds?: string[] } | undefined;
                variables.push(...(collection?.variableIds ?? []));
            }
        }
        if (styles.length || variables.length) lib.importLibraryAssets(s.graph, revision, { styles, variables });
        return { instance_ids: instances, styles: styles.length, variables: variables.length };
    }

    /** Take a newer revision in place (inside the subscriber's edit session); optionally only some assets. */
    async updateIn(s: BoardSession, bytes: Uint8Array, assetKeys?: string[]) {
        const { lib, revision } = await this.revision(bytes);
        const r = lib.updateLibraryDefinitions(s.graph, revision, assetKeys?.length ? { assetKeys: new Set(assetKeys) } : {}) as { updated: string[]; replaced: string[]; missing: string[]; behind: string[] };
        const held = lib.heldLibraryResources(s.graph, revision) as { styles: string[]; variables: string[] };
        if (held.styles.length || held.variables.length) lib.importLibraryAssets(s.graph, revision, held);
        return r;
    }

    /** Per-asset changes between two published manifests (for the "Updates available" review). */
    diff(previous: LibraryManifestJson | null, next: LibraryManifestJson): LibraryAssetChange[] {
        const before = new Map((previous?.assets ?? []).map((a) => [a.key, a]));
        const after = new Map(next.assets.map((a) => [a.key, a]));
        const changes: LibraryAssetChange[] = [];
        for (const a of next.assets) {
            const p = before.get(a.key);
            if (!p) changes.push({ kind: 'added', key: a.key, type: a.type, name: a.name });
            else if (p.content_hash !== a.content_hash) changes.push({ kind: 'modified', key: a.key, type: a.type, name: a.name, ...(p.name !== a.name ? { previous_name: p.name } : {}) });
            else if (p.name !== a.name) changes.push({ kind: 'renamed', key: a.key, type: a.type, name: a.name, previous_name: p.name });
        }
        for (const p of previous?.assets ?? []) if (!after.has(p.key)) changes.push({ kind: 'removed', key: p.key, type: p.type, name: p.name });
        return changes;
    }

    /**
     * Fingerprints of frames' subtrees (21 §7 "Changed after ready"): the content and look of a frame and everything in
     * it, not where the frame sits on the page. Unknown ids map to null.
     */
    async fingerprints(state: Uint8Array, nodeIds: string[]): Promise<Map<string, string | null>> {
        const { result } = await this.engine.session(state, (s) => {
            const out = new Map<string, string | null>();
            for (const id of nodeIds) {
                const root = s.graph.getNode(id);
                if (!root) { out.set(id, null); continue; }
                const hash = createHash('sha256');
                const walk = (n: any, isRoot: boolean) => {
                    const { x, y, parentId, childIds, ...rest } = n;
                    hash.update(JSON.stringify(isRoot ? { ...rest, childIds } : { x, y, ...rest, childIds }, (_k, v) => (v instanceof Map ? [...v.entries()] : ArrayBuffer.isView(v) ? Buffer.from(v as Uint8Array).toString('base64') : v)));
                    for (const c of childIds ?? []) { const child = s.graph.getNode(c); if (child) walk(child, false); }
                };
                walk(root, true);
                out.set(id, hash.digest('hex').slice(0, 32));
            }
            return out;
        });
        return result;
    }
}

function manifestJson(m: { revisionId: string; previousRevisionId: string | null; publishedAt: string; assets: { key: string; type: LibraryAssetInfo['type']; name: string; description: string; sourceId: string; contentHash: string }[] }): LibraryManifestJson {
    return {
        revision_id: m.revisionId, previous_revision_id: m.previousRevisionId, published_at: m.publishedAt,
        assets: m.assets.map((a) => ({ key: a.key, type: a.type, name: a.name, description: a.description, source_id: a.sourceId, content_hash: a.contentHash })),
    };
}
