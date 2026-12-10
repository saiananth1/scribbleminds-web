import type { FieldValue } from '../types';
import type { InputFormat, OutputFormat } from './formats';

export type Edit = 'compress' | 'resize' | 'crop' | 'rotate' | 'flip' | 'watermark'
  | 'photo' | 'blur' | 'background' | 'upscale' | 'preview';
export type ImageTask = { from: InputFormat; to: OutputFormat } | { edit: Edit };
export type WorkerRequest = {
  task: ImageTask;
  file: File;
  fields: Readonly<Record<string, FieldValue>>;
  logo?: File;
};
export type WorkerResponse =
  | { blob: Blob; extension: OutputFormat; width: number; height: number; pageCount?: number }
  | { error: string };
