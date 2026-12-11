# Restricted Stream playback for Portal HUD

Portal HUD staff can request short-lived playback authorization for a configured Cloudflare Stream video. The Stream API token remains a Worker secret and is never sent to Pages. The signed playback URL itself is a bearer credential and can be shared until its five-minute expiry; do not log it or expose it outside the authenticated HUD.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7870256a02afe76f734aef556475636c74376f1a82fc87408ef493525c25dee3 -->

## Configure the `max-portal` Worker

In Workers & Pages → `max-portal` → Settings → Variables and Secrets, set these production variables:

<!-- /coderabbit-ai-generated:v1 -->

- `CF_STREAM_ACCOUNT_ID`: Cloudflare account ID.
- `CF_STREAM_VIDEO_UID`: UID of the existing Stream video or live input.
- `CF_STREAM_CUSTOMER_CODE`: `customer-<CODE>` host code from that Stream playback configuration; enter only the `<CODE>` portion.
- `CF_STREAM_API_TOKEN`: add as a Worker **secret**, scoped to the minimum Stream permission needed to create signed playback tokens. Never set this on Pages or commit it.

The authenticated endpoint is `GET /api/stream/token`. It issues a five-minute signed token for the configured video and returns HLS and hosted-player URLs with `Cache-Control: no-store`. Until all four settings exist, it responds `503`. The HUD refreshes playback authorization before it expires. It uses native HLS where available and the hosted player iframe otherwise.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ab5c2064988911daea2ee5ef8a3c5e9cd5b8566983d635d9dae1dd229283a8c7 -->

For the standalone Portal Pages deployment, set its production build variable `VITE_API_URL` to `https://max-portal.maxjurrreau1350.workers.dev` and rebuild. The same-origin Portal Worker deployment leaves this variable unset. Configure playback on the Portal Worker alongside staff authentication. See [the deployment guide](05_PAGES_WORKER.md#cloudflare-deployment).

<!-- /coderabbit-ai-generated:v1 -->

This endpoint signs playback access for an already provisioned video/live input. It does not create live inputs, ingest an OBS feed, or provide a telemetry data stream. A signed playback URL is a short-lived bearer URL: staff authentication gates issuance, but a recipient could replay a URL until it expires. Apply Stream allowed-origin restrictions as an additional control where appropriate.

## Verify

- Anonymous requests to `/api/stream/token` return `401`; an authenticated staff request returns `503` until configured.
- After configuration, verify token expiry, playback, HLS and hosted-player behavior, autoplay restrictions, refresh, network failure, and sign-out.
- Confirm audit records capture access outcomes, and no secret or signed playback URL is written to application logs.
