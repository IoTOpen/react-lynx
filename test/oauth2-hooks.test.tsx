import type { ReactNode } from 'react';

import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    getOAuth2Client: vi.fn(),
    getOAuth2PublicClient: vi.fn(),
    consentOAuth2Authorization: vi.fn(),
}));

vi.mock('@iotopen/node-lynx', () => {
    class LynxClient {
        getOAuth2Client = mocks.getOAuth2Client;
        getOAuth2PublicClient = mocks.getOAuth2PublicClient;
        consentOAuth2Authorization = mocks.consentOAuth2Authorization;
    }

    const zero = {
        getOAuth2PublicClient: () => ({ id: '', name: '', trusted: false, icon_uri: '', tos_uri: '', policy_uri: '', redirect_uris: [] }),
        getOAuth2Client: () => ({
            id: '', client_secret: '', name: '', trusted: false, public: false, allowed_scopes: [], icon_uri: '',
            tos_uri: '', policy_uri: '', redirect_uris: [], id_token_alg: '', kid: '', created: 0, updated: 0,
        }),
    };

    return { LynxClient, zero };
});

import { LynxClientProvider } from '../src/Contexts/LynxClientProvider';
import { useOAuth2Client } from '../src/Hooks/useOAuth2Client';
import { useOAuth2Consent } from '../src/Hooks/useOAuth2Consent';

const wrapper = ({ children }: { children: ReactNode }) => (
    <LynxClientProvider url="https://api.example" apiKey="token">
        {children}
    </LynxClientProvider>
);

const publicClient = {
    id: 'client-1',
    name: 'Client',
    trusted: false,
    icon_uri: '',
    tos_uri: '',
    policy_uri: '',
    redirect_uris: ['http://127.0.0.1/callback'],
};

describe('useOAuth2Consent', () => {
    beforeEach(() => {
        Object.values(mocks).forEach(mock => mock.mockReset());
        window.history.replaceState(null, '', '/oauth2?client_id=client-1&scope=openid%20device:read&state=abc');
    });

    afterEach(() => {
        window.history.replaceState(null, '', '/');
    });

    it('reads the client through the endpoint that does not need admin permissions', async () => {
        mocks.getOAuth2PublicClient.mockResolvedValue(publicClient);

        const { result } = renderHook(() => useOAuth2Consent(), { wrapper });

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(mocks.getOAuth2PublicClient).toHaveBeenCalledWith('client-1');
        expect(mocks.getOAuth2Client).not.toHaveBeenCalled();
        expect(result.current.client).toEqual(publicClient);
        expect(result.current.requestedScopes).toEqual(['openid', 'device:read']);
        expect(result.current.error).toBeUndefined();
    });

    it('exposes the error when the client cannot be read', async () => {
        const error = { status: 404, message: 'not found' };
        mocks.getOAuth2PublicClient.mockRejectedValue(error);

        const { result } = renderHook(() => useOAuth2Consent(), { wrapper });

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.error).toBe(error);
    });

    it('sends all request parameters with the consented scopes', async () => {
        mocks.getOAuth2PublicClient.mockResolvedValue(publicClient);
        mocks.consentOAuth2Authorization.mockResolvedValue({ redirect_to: 'http://127.0.0.1:5000/callback' });

        const { result } = renderHook(() => useOAuth2Consent(), { wrapper });
        await waitFor(() => expect(result.current.loading).toBe(false));

        await result.current.consent(['openid']);

        expect(mocks.consentOAuth2Authorization).toHaveBeenCalledWith({ client_id: 'client-1', scope: 'openid', state: 'abc' });
        expect(result.current.resource).toBe('');
    });

    it('exposes the requested resource and sends the one it exposes', async () => {
        window.history.replaceState(null, '', '/oauth2?client_id=client-1&scope=openid' +
            '&resource=https%3A%2F%2Fmcp.example.com%2Fmcp&resource=https%3A%2F%2Fother.example.com%2Fmcp');
        mocks.getOAuth2PublicClient.mockResolvedValue(publicClient);
        mocks.consentOAuth2Authorization.mockResolvedValue({ redirect_to: 'http://127.0.0.1:5000/callback' });

        const { result } = renderHook(() => useOAuth2Consent(), { wrapper });
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(result.current.resource).toBe('https://mcp.example.com/mcp');
        await result.current.consent(['openid']);

        expect(mocks.consentOAuth2Authorization).toHaveBeenCalledWith({
            client_id: 'client-1', scope: 'openid', resource: 'https://mcp.example.com/mcp',
        });
    });
});

describe('useOAuth2Client', () => {
    beforeEach(() => {
        Object.values(mocks).forEach(mock => mock.mockReset());
    });

    it('always has the public flag, so that an update does not clear it', async () => {
        const { public: _public, ...withoutPublic } = { ...publicClient, public: false, allowed_scopes: [], id_token_alg: '', kid: '', created: 1, updated: 1 };
        mocks.getOAuth2Client.mockResolvedValue(withoutPublic);

        const { result } = renderHook(() => useOAuth2Client('client-1'), { wrapper });

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.client).toMatchObject({ id: 'client-1', public: false });
    });
});
