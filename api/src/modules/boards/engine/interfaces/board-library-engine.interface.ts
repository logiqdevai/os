/** A published library asset as stored in `board_library_versions.manifest` (thumbnails left out). */
export interface LibraryAssetInfo { key: string; type: 'COMPONENT' | 'COMPONENT_SET' | 'STYLE' | 'VARIABLE_COLLECTION'; name: string; description: string; source_id: string; content_hash: string }

export interface LibraryManifestJson { revision_id: string; previous_revision_id: string | null; published_at: string; assets: LibraryAssetInfo[] }

export interface LibraryAssetChange { kind: 'added' | 'modified' | 'removed' | 'renamed' | string; key: string; type: string; name: string; previous_name?: string }
