// Addresses of a home network, usually served without https
const LOCAL_HOST =
    /^(\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:]+\]|[^.]+|.+\.(local|lan|home))$/i;

/**
 * Server URL typed by the user, made usable: spaces and trailing slashes are
 * removed, and the scheme is added when it is missing (http for a local address
 * or when a port is given, https otherwise).
 */
export function normalizeServerUrl(rawUrl: string): string {
    const url = rawUrl.trim().replace(/\/+$/, "");
    if (url === "" || /^[a-z][a-z0-9+.-]*:\/\//i.test(url)) return url;

    const authority = url.split("/")[0];
    const host = authority.replace(/:\d+$/, "");
    const isLocal = host !== authority || LOCAL_HOST.test(host);
    return `${isLocal ? "http" : "https"}://${url}`;
}
