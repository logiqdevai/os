/** Multer decodes header values as latin1; restores the UTF-8 file name on the uploaded file. */
export function withUtf8Name<T extends { originalname?: string } | undefined>(file: T): T {
    if (file?.originalname) file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
    return file;
}
