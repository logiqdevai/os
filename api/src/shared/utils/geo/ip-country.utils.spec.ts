import { countryOfIp, ipv6ToBigInt, ipv4ToNumber } from './ip-country.utils';

describe('countryOfIp', () => {
    it('resolves public IPv4 and IPv6 addresses', () => {
        expect(countryOfIp('8.8.8.8')).toBe('US');
        expect(countryOfIp('2001:4860:4860::8888')).toBe('US');
    });

    it('unwraps IPv4-mapped IPv6 addresses (as Express reports them)', () => {
        expect(countryOfIp('::ffff:8.8.8.8')).toBe('US');
    });

    it('returns null for private, loopback, empty and invalid addresses', () => {
        for (const ip of ['127.0.0.1', '10.0.0.1', '192.168.1.1', '172.16.5.4', '100.64.1.1', '::1', 'fe80::1', 'fd00::1', '', null, undefined, 'not-an-ip']) {
            expect(countryOfIp(ip)).toBeNull();
        }
    });
});

describe('address parsing', () => {
    it('converts IPv4 to a number', () => {
        expect(ipv4ToNumber('1.0.0.0')).toBe(16777216);
        expect(ipv4ToNumber('255.255.255.255')).toBe(4294967295);
    });

    it('expands compressed IPv6 and embedded IPv4 tails', () => {
        expect(ipv6ToBigInt('2001:db8::1').toString(16)).toBe('20010db8000000000000000000000001');
        expect(ipv6ToBigInt('::1')).toBe(1n);
        expect(ipv6ToBigInt('64:ff9b::1.2.3.4').toString(16)).toBe('64ff9b000000000000000001020304');
    });
});
