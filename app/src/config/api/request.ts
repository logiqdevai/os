import axiosInstance from "./axios";

/** Typed wrappers that return the response body. */
export const apiGet = async <T>(url: string, params?: object): Promise<T> => (await axiosInstance.get(url, { params })).data;
export const apiPost = async <T>(url: string, body?: unknown): Promise<T> => (await axiosInstance.post(url, body ?? {})).data;
export const apiPatch = async <T>(url: string, body: unknown): Promise<T> => (await axiosInstance.patch(url, body)).data;
export const apiPut = async <T>(url: string, body: unknown): Promise<T> => (await axiosInstance.put(url, body)).data;
export const apiDelete = async <T>(url: string): Promise<T> => (await axiosInstance.delete(url)).data;
