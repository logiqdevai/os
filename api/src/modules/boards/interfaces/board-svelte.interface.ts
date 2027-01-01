/** A file of the engine's `export_code` result: text as it is, binary as Base64. */
export interface BoardCodeFile {
    path: string;
    content: string;
    encoding?: 'base64';
}
