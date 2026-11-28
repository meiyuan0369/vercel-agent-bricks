import { parentPort } from 'node:worker_threads';
import { resolve } from 'node:path';
import { fetchForProxy } from '../agent/model-transport.ts';
const { pipeline, env } = await import('@huggingface/transformers');
const transport = fetchForProxy(process.env.HF_HTTPS_PROXY || process.env.HTTPS_PROXY);
env.fetch = async (url, init) => {
  const response = await transport(url, init);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: Object.fromEntries(response.headers),
  });
};
env.cacheDir = resolve(
  process.env.EMBEDDING_CACHE_DIRECTORY || resolve(process.cwd(), 'data/models'),
);
env.backends.onnx.wasm.numThreads = 2;
let extractor;
let queue = Promise.resolve();
parentPort.on('message', ({ id, text, query }) => {
  queue = queue.then(async () => {
    try {
      extractor ??= await pipeline('feature-extraction', 'Xenova/bge-small-zh-v1.5', {
        revision: '75c43b069aac4d136ba6bc1122f995fedcfd2781',
        dtype: 'q8',
        device: 'cpu',
      });
      const result = await extractor(
        query ? `为这个句子生成表示以用于检索相关文章：${text}` : text,
        { pooling: 'cls', normalize: true, truncation: true, max_length: 512 },
      );
      parentPort.postMessage({ id, vector: Array.from(result.data) });
    } catch (error) {
      parentPort.postMessage({ id, error: error.stack || error.message });
    }
  });
});
