import { useCallback, useEffect, useState } from 'react';

import { type ErrorResponse, type OAuth2PublicClient, zero } from '@iotopen/node-lynx';

import { useGlobalLynxClient } from '../Contexts';

export const useOAuth2Consent = () => {
    const { lynxClient } = useGlobalLynxClient();
    const [requestedScopes, setRequestedScopes] = useState<string[]>([]);
    const [params] = useState(new URLSearchParams(window.location.search));
    const clientId = params.get('client_id') ?? '';
    // The resource (RFC 8707), such as an MCP server URL, that the client wants a token for.
    // Lynx API checks it against the client's allowed resources.
    const resource = params.get('resource') ?? '';
    const [client, setClient] = useState<OAuth2PublicClient>(zero.getOAuth2PublicClient());
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<ErrorResponse | undefined>();

    // Every user may be asked for consent, so read the client through the endpoint
    // that does not need admin permissions.
    useEffect(() => {
        let active = true;
        void Promise.resolve().then(() => {
            if (!active) {return;}
            setLoading(true);
            setError(undefined);
            lynxClient.getOAuth2PublicClient(clientId).then(fetchedClient => {
                if (active) {
                    setClient(fetchedClient);
                }
            }).catch((e: unknown) => {
                if (active) {
                    setError(e as ErrorResponse);
                }
            }).finally(() => {
                if (active) {
                    setLoading(false);
                }
            });
        });
        return () => {active = false;};
    }, [lynxClient, clientId]);

    const consent = useCallback((scope: string[]) => {
        const consentObject = Object.fromEntries(params);

        consentObject['scope'] = scope.join(' ');
        // Send the resource the page shows. With a repeated parameter, fromEntries keeps the last one.
        if (resource) {
            consentObject['resource'] = resource;
        }
        return lynxClient.consentOAuth2Authorization(consentObject);
    }, [lynxClient, params, resource]);

    useEffect(() => {
        void Promise.resolve().then(() => setRequestedScopes(params.get('scope')?.split(' ').filter(Boolean) ?? []));
    }, [params]);

    return {
        consent,
        client,
        requestedScopes,
        resource,
        loading,
        error,
    };
};
