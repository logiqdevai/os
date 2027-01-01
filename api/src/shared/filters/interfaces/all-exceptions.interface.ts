export interface ErrorBody {
    statusCode: number;
    code: string;
    message: string | string[];
    [key: string]: unknown;
}
