# WebTech India architecture

## Tool execution

The catalog in `lib/catalog.ts` combines the original utilities and the SEO form definitions in `lib/seo-catalog.ts`. The same catalog drives the search directory, category pages, static tool routes and sitemap. [Tool manifest](TOOL_MANIFEST.md)

`ToolWork` hosts the original utilities and routes SEO forms to `SeoWork`. Keyword analysis, supplied field metrics and character counting load their processing code in the browser. Image utilities use browser Canvas. HTML inspection supports browser-side analysis where the form accepts pasted source. Live HTTP, RDAP, DNS and certificate tools use the Node route handler. [SEO tool API](#seo-tool-api)

Keyword extraction uses frequencies for a single document and smoothed TF-IDF for the first document when reference documents are provided. Related terms use co-occurrence. Clustering uses Jaccard similarity against the first phrase in each group. Intent rules use explicit English query cues. Corpus prevalence measures how often the phrase appeared in unique supplied documents. Search volume, CPC and search-market competition require data this project does not collect.

## SEO tool API

`POST /api/seo` accepts JSON with a registered remote tool slug and a string array matching the fields on that tool’s page. For example, `{"slug":"redirect-checker","values":["https://example.com/"]}` requests the URL’s HTTP redirect chain. Successful requests return a JSON object with `text` and any relevant structured preview fields.

- HTTP 400 returns an `error` message for invalid input or a failed lookup.
- HTTP 415 indicates an unsupported content type or a cross-site browser request.
- HTTP 429 indicates the per-process concurrency limit was reached.

The handler reads at most 1.2 MB of JSON and applies per-field bounds. The image preview operation accepts one URL and returns a supported raster image when found. Browser-only tools execute without calling this endpoint.

## Data and security

The Neon schema is in `db/001_initial.sql`. Existing sessions, enquiries and test payment orders use parameterized queries. Role checks for the admin view are server-side. The environment template documents the optional database and test payment configuration. [Local setup](README.md#run-locally) [Neon setup](README.md#optional-neon-configuration)

The HTTP fetcher accepts HTTP and HTTPS on standard ports, resolves each destination, rejects reserved or private addresses and pins the connection to a validated address. Redirects are checked independently. The fetcher bounds headers, response bodies, decompression, redirect hops and total request time. The SEO API limits concurrent work per app process. Distributed request budgets and crawler egress isolation are pending.

Browser workers, persistent crawl jobs, the independent link graph and ad management are tracked in the implementation plan. Any future browser worker needs independent network enforcement for navigation, redirects and subresources before rendering arbitrary websites. [Implementation progress](PROGRESS.md)
