import { fetchForProxy } from '../agent/model-transport.ts';
import { isWeixinEndpoint } from './credentials.ts';

const request = fetchForProxy(process.env.WEIXIN_HTTPS_PROXY);

export const weixinFetch: typeof fetch = (input, options) => {
  const url = URL.parse(input instanceof Request ? input.url : String(input));
  if (!isWeixinEndpoint(url)) throw new Error('微信连接只能访问微信的 HTTPS 服务。');
  return request(input, { ...options, redirect: 'error' });
};
