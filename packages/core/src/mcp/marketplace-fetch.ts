import type { FetchLike } from "@modelcontextprotocol/client"
import { lookup } from "node:dns/promises"
import { BlockList, isIP } from "node:net"
// As in client-tls.node.ts, use undici's own fetch and dispatcher together, including under Bun.
import { Agent, buildConnector, fetch, type Dispatcher } from "undici/index.js"

// Reject private, link-local, documentation, platform metadata and special-use addresses.
const excluded = new BlockList()
for (const cidr of [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.31.196.0/24",
  "192.52.193.0/24",
  "192.88.99.0/24",
  "192.168.0.0/16",
  "192.175.48.0/24",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/4",
  "240.0.0.0/4",
  "168.63.129.16/32",
  "2001::/23",
  "2001:db8::/32",
  "2002::/16",
  "3fff::/20",
  "2620:4f:8000::/48",
]) {
  const [address, bits] = cidr.split("/")
  excluded.addSubnet(address, Number(bits), address.includes(":") ? "ipv6" : "ipv4")
}

export function isPublicAddress(ip: string) {
  if (isIP(ip) === 4) return !excluded.check(ip)
  return isIP(ip) === 6 && /^[23][\da-f]{3}:/i.test(ip) && !ip.includes("%") && !excluded.check(ip, "ipv6")
}

function validate(host: string, protocol: string, port: string) {
  if (
    protocol !== "https:" ||
    (port && String(port) !== "443") ||
    isIP(host) ||
    !/^(?:[a-z0-9-]{1,63}\.)+[a-z]{2,63}$/i.test(host) ||
    /\.(?:localhost|local|lan|home|internal|intranet|localdomain|onion|test|invalid|corp|arpa|nip\.io|sslip\.io)$/i.test(
      host,
    )
  )
    throw new Error("Plugin MCP requires a public HTTPS host on port 443.")
}

type Resolve = (host: string) => Promise<{ address: string }[]>
const systemLookup: Resolve = (host) => lookup(host, { all: true })

async function publicAddress(host: string, resolve: Resolve) {
  const answers = await resolve(host)
  if (!answers.length || answers.some(({ address }) => !isPublicAddress(address)))
    throw new Error("Plugin MCP DNS must resolve only to public addresses.")
  return (answers.find(({ address }) => isIP(address) === 4) ?? answers[0]).address
}

function validateTarget(target: URL) {
  validate(target.hostname, target.protocol, target.port)
  if (target.username || target.password || target.hash) throw new Error("Invalid plugin MCP URL.")
}

// A browser owns its own DNS and redirects. Check the initial sign-in link before handing it off.
export async function checkAuthorizationUrl(target: URL, resolve = systemLookup) {
  validateTarget(target)
  await publicAddress(target.hostname, resolve)
}

export function connector(
  resolve = systemLookup,
  open: buildConnector.connector = buildConnector({ allowH2: false, rejectUnauthorized: true }),
): buildConnector.connector {
  return (options, callback) => {
    void Promise.resolve()
      .then(async () => {
        const { hostname, protocol, port } = options
        validate(hostname, protocol, port)
        const address = await publicAddress(hostname, resolve)
        // Connect to the checked address itself. Retain the original domain for TLS SNI,
        // certificate checks and the HTTP Host header. Never ask the OS to resolve it again.
        open({ hostname: address, servername: hostname, host: hostname, protocol, port }, callback)
      })
      .catch((error) => callback(error, null))
  }
}

// npm undici must receive the dispatcher from the exact same package version.
type PinnedFetch = (
  url: string,
  init: Omit<RequestInit, "dispatcher"> & { dispatcher: Dispatcher },
) => Promise<Response>

export const guardedFetch =
  (dispatcher: Dispatcher): FetchLike =>
  async (url, init) => {
    const target = new URL(url)
    validateTarget(target)
    // SAFETY: undici and the MCP SDK both implement the WHATWG fetch contract. Do not let
    // OAuth discovery responses or a redirect turn a reviewed endpoint into an intranet request.
    const response = await (fetch as unknown as PinnedFetch)(target.href, {
      ...init,
      credentials: "omit",
      redirect: "error",
      dispatcher,
    })
    if (response.ok || response.constructor === Response) return response
    // The OAuth SDK uses instanceof Response when decoding errors. The npm implementation
    // and Bun's global Response are different constructors, even for identical payloads.
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: Array.from(response.headers),
    })
  }

export const marketplaceFetch = guardedFetch(new Agent({ connect: connector(), headersTimeout: 0, bodyTimeout: 0 }))
