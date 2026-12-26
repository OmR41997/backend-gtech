
import { networkInterfaces } from 'node:os';

export class IpUtil {
  static getBaseUrl(
    domain: string,
    protocol: 'http' | 'https',
    port: number,
  ): string {
    const configuredDomain = domain.trim();
    let host = configuredDomain;

    if (!host) {
      for (const addresses of Object.values(networkInterfaces())) {
        const address = addresses?.find(
          (item) => item.family === 'IPv4' && !item.internal,
        );
        if (address) {
          host = address.address;
          break;
        }
      }
    }

    host = host || '127.0.0.1';
    const portSuffix = configuredDomain ? '' : `:${port}`;
    return `${protocol}://${host}${portSuffix}`;
  }
}
