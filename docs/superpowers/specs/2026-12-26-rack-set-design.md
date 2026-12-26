# Rack set: outline and first three articles — design

Date: 2026-12-26 · Status: approved

## Context and goal

Rack becomes the third set, after Rails and React. It is a full set about Rack's own internals that also works as background reading for the Rails set.

**This PR ships** the 12-chapter outline and three articles:

1. **AN · 03** Anatomy of the env hash
2. **GT · 04** From config.ru to a callable stack
3. **GT · 07** From query string to params

**Goal:** a reader opens `/rack/`, sees what the set will cover, and can follow one request from `config.ru` to parsed params. Every excerpt, and every field and constant listed from one, is checked at build time against `rack/rack@52941a0` (v3.2.9).

**Success:** `pnpm repos:sync`, `verify`, `check`, `test`, `test:e2e` and `build` all pass. The three chapters show as Up to date on the Rack set home and the other nine as Planned. The Rails and React pages render as before, except for the set number on their set homes: sets are ordered by folder name, so Rack becomes Set 01, Rails Set 02 and React Set 03.

**Out of scope:** the other nine chapters. Formats that are not built yet (QT, SR, FG, RN). Puma, the `rackup` gem and Rails' own middleware, which appear only as named counterparts. A `related:` field linking one set to another.

## What to review first

Reading the code at the pin turned up seven points where the approved plan was wrong or incomplete. This spec already includes the fixes.

| # | The plan said | The code at the pin | This spec |
|---|---|---|---|
| 1 | `new_from_string` runs the script with `instance_eval` | It calls `eval` with a binding made for the builder, and a comment says why `instance_eval(String)` would be wrong (`builder.rb:105-108`) | Chapter 04 explains the binding |
| 2 | The request enters through `Builder#call` | `parse_file` returns the finished stack, so the server calls the outermost middleware. `Builder#call` rebuilds the app on every call (`builder.rb:279-284`) | Chapter 04 goes from `to_app` to `Rack::ETag#call`, and mentions `Builder#call` in one sentence |
| 3 | `rack.input` appears under both RK and BD | The parser allows a field in one group only | It goes in BD |
| 4 | A reference grid shows Lint's checks | Rows must match `name = value`. `QUERY_STRING` is required but its result is never assigned (`lint.rb:237`) | The grid shows the assigned checks; the section text covers `QUERY_STRING` |
| 5 | Only `src/lib/anatomy.ts` changes | Grid values are set at 36px with no wrapping, which suits React's one-digit tags. `'SERVER_PROTOCOL'` needs about 300px and a phone card has about 135px (calculated, not rendered) | **One more code change:** a smaller, wrapping style for long values in `ReferenceGrid.astro` |
| 6 | Ruby keys look like `env[KEY] =` | `env_for` also has `env["CONTENT_LENGTH"] \|\|=` and `env[field] =` | The Ruby rule covers the first and skips the second (§3) |
| 7 | `docs/formats.md` not listed | It documents the JavaScript-only checks | It is updated in the same commit as the parser |

Point 5 is the only one that adds code beyond what was approved.

## Decisions made

| Question | Decision |
|---|---|
| Purpose of the set | A full set that also reads as Rails background |
| First delivery | Outline plus three flagship articles |
| Links to Rails | In prose only; no schema change |
| Ruby in Anatomy | Extend the parser, chosen by file extension |
| Release | v3.2.9, because v3.2.8 and v3.2.9 are security releases and change `query_parser.rb`, which chapter 07 walks through |

## 1. The set (`content/sets/rack/set.yaml`)

- `id: rack`, `title: Rack`, `subtitle: in depth`, `repo: rack/rack`.
- **Pin:** commit `52941a02842fd956e3c5532147116354a0240149`, release `v3.2.9`, `synced_at` the day of the sync.
- **Accent:** `#B8A2F2`, hover `#CDBDF7`. Contrast, measured:

  | | `#2E3549` text on it | As text on `#222838` |
  |---|---|---|
  | `#B8A2F2` | 5.51:1 | 6.64:1 |
  | `#CDBDF7` | 7.10:1 | 8.55:1 |

- **Blurb:** "How a Ruby web request becomes a hash, a stack of callables, and a three-part reply."
- **Description:** says the set is also the layer underneath Rails, and that Rails replaces some of it, such as the params parser.
- **Reading paths:** the same three as Rails and React (QT / GT + AN / SR + FG), reworded for Rack.

| Part | Chapter | `path_hint` | Formats |
|---|---|---|---|
| I · Protocol | `01-repository-map` The repository map | `lib/rack/` | FG |
| | `02-spec-and-lint` The SPEC and Rack::Lint | `SPEC.rdoc · lib/rack/lint.rb` | QT, SR |
| | **`03-env-hash` Anatomy of the env hash** | `lib/rack/lint.rb` | **AN** |
| II · Building | **`04-builder` From config.ru to a callable stack** | `lib/rack/builder.rb` | QT, **GT** |
| | `05-urlmap-cascade` Mounting apps: URLMap and Cascade | `lib/rack/urlmap.rb` | QT, SR |
| III · Request | `06-request` Rack::Request and its helpers | `lib/rack/request.rb` | AN |
| | **`07-query-params` From query string to params** | `lib/rack/query_parser.rb` | **GT**, SR |
| | `08-multipart` Parsing multipart uploads | `lib/rack/multipart/parser.rb` | GT, SR |
| IV · Response | `09-response` Rack::Response and Rack::Headers | `lib/rack/response.rb` | QT, AN |
| | `10-body-proxy` The body's way out: BodyProxy and close | `lib/rack/body_proxy.rb` | GT, SR |
| V · Middleware | `11-middleware-tour` A tour of the bundled middleware | `lib/rack/` | QT, SR |
| | `12-mock-request` Testing with MockRequest | `lib/rack/mock_request.rb` | QT, GT |

Bold marks what this PR writes.

## 2. The articles

All three are Practitioner level. Line ranges below were read at the pin. The loader enforces them, and wording is written from the excerpt, never from memory.

### AN · 03 Anatomy of the env hash (about 10 min)

**Struct:** `Rack::MockRequest.env_for`, `lib/rack/mock_request.rb:98-159`. It builds a whole env from nothing, so each key can be seen being set. The article says plainly that this is Rack's test helper: a real server fills the same keys from the socket.

| Key | Group | Fields |
|---|---|---|
| RQ | Request line | `REQUEST_METHOD`, `SCRIPT_NAME`, `PATH_INFO`, `QUERY_STRING` |
| SV | Server | `SERVER_NAME`, `SERVER_PORT`, `SERVER_PROTOCOL`, `HTTPS` |
| RK | Rack's own keys | `RACK_URL_SCHEME`, `RACK_ERRORS` |
| BD | Body | `RACK_INPUT`, `CONTENT_LENGTH` |

These are all 12 keys the method assigns by name.

**Sections:**

1. `request-keys`, reference grid. The request-key constants, `lib/rack/constants.rb:5-16`. Each row's example is that key's value for one sample request.
   - The text points out a trap: `Rack::CONTENT_LENGTH` is `'content-length'`, the *response* header. That is why `env_for` writes the string `"CONTENT_LENGTH"` instead of the constant.
2. `lint-checks`, reference grid. What `Rack::Lint::Wrapper#check_environment` checks, inside `lib/rack/lint.rb:176-458`, with the lines between checks elided.
   - Required: `REQUEST_METHOD`, `SERVER_NAME`, `SERVER_PROTOCOL`, `rack.url_scheme`, `rack.errors`. The text adds `QUERY_STRING`, which may be empty but must be present.
   - Checked only when present: `SCRIPT_NAME`, `SERVER_PORT`, `CONTENT_LENGTH`, `HTTP_HOST`. `PATH_INFO` is always examined: either it or `SCRIPT_NAME` must be non-empty.

**Rails hand-off, in the last section's text:** `ActionDispatch::Request` wraps this same hash. It does not inherit from `Rack::Request`; it includes `Rack::Request::Helpers` and `Rack::Request::Env`.

### GT · 04 From config.ru to a callable stack (about 12 min)

**Example:** a three-line `config.ru` (`use Rack::ETag`, `use Rack::ContentLength`, `run App`), then one `GET /`.

| Step | Symbol | Source | What it shows |
|---|---|---|---|
| 1 | `Rack::Builder.parse_file` | `builder.rb:65-72` | `.ru` files are evaluated, anything else is required |
| 2 | `Rack::Builder.load_file` | `builder.rb:87-98` | Reads the file and drops everything after `__END__` |
| 3 | `Rack::Builder.new_from_string` | `builder.rb:102-111` | `eval` with the builder as `self`, then `to_app` |
| 4 | `Rack::Builder#use` | `builder.rb:159-167` | Stores a proc that will wrap the next app; nothing is built yet |
| 5 | `Rack::Builder#run` | `builder.rb:195-201` | Stores the innermost app |
| 6 | `Rack::Builder#to_app` | `builder.rb:270-277` | Folds the procs in reverse, so the first `use` ends up outermost |
| 7 | `Rack::ETag#call` | `etag.rb:28-29` | The request arrives and goes straight down |
| 8 | `Rack::ContentLength#call` | `content_length.rb:19-32` | The app replies, and the length is added on the way up |
| 9 | `Rack::ETag#call` | `etag.rb:31-48` | The body is hashed, and the finished triple goes back to the server |

**Hand-off:** `ActionDispatch::MiddlewareStack#build` does the same reverse fold over Rails' own middleware list.

### GT · 07 From query string to params (about 12 min)

**Example:** `GET /search?tags[]=ruby&tags[]=rack&user[name]=ada`, which gives `{"tags"=>["ruby", "rack"], "user"=>{"name"=>"ada"}}`.

| Step | Symbol | Source | What it shows |
|---|---|---|---|
| 1 | `Rack::Request#params` | `request.rb:72-74` | Remembers the result |
| 2 | `Rack::Request::Helpers#params` | `request.rb:558-560` | `GET` merged with `POST` |
| 3 | `Rack::Request::Helpers#GET` | `request.rb:493-495` | Caches the parsed hash in the env itself |
| 4 | `Rack::Request::Helpers#parse_query` | `request.rb:676-678` | Despite its name, calls `parse_nested_query` |
| 5 | `Rack::QueryParser#parse_nested_query` | `query_parser.rb:109-117` | One loop over the pairs |
| 6 | `Rack::QueryParser#each_query_pair` | `query_parser.rb:229-265` | Size and count limits, split, unescape |
| 7 | `Rack::QueryParser#_normalize_params` | `query_parser.rb:128-194` | `tags[]` appends to an array |
| 8 | `Rack::QueryParser#_normalize_params` | `query_parser.rb:128-194` | `user[name]` recurses one level; the depth limit, 32 by default, is checked first |
| 9 | `Rack::QueryParser::Params` | `query_parser.rb:271-273` | `to_h` turns the outer object into a plain `Hash` |

Steps 7 and 8 quote the same method with different lines elided, so each shows only its own branch.

**Hand-off, as a contrast:** Rails does not use this parser for `query_parameters`. It has its own `ActionDispatch::ParamBuilder`, whose source says it is based on `Rack::QueryParser`.

### Rails names

Nothing in the build checks Rails names in a Rack article: a GT `next` and an AN `body` are free text, and tracked symbols belong to the article's own repository. Each Rails name is therefore checked by hand at `rails/rails@c3466ea` and listed in the PR description. The drift checker will not follow them.

## 3. Ruby in the Anatomy format (`src/lib/anatomy.ts`)

**Struct fields.** The language comes from the struct source's extension:

| Extension | Counts as a field | Skips |
|---|---|---|
| `.js` | `this.x =` (as today) | `//` comment lines, elisions |
| `.rb` | `env[KEY] =`, `env["KEY"] =`, `@ivar =`, and each with `\|\|=` | `#` comment lines, elisions |
| anything else | nothing; the build fails with `struct: no field rule for <file>` | |

- An env field is named by the key as written, without quotes: `REQUEST_METHOD`, `CONTENT_LENGTH`. Keys start with a capital, so `env[field] = value`, where the key is a variable, is not a field. The article explains that line in words.
- An instance variable keeps its `@` (`"@use"`), so it can't be confused with an env key.
- `==`, `=~` and `=>` are not assignments.
- `assignedFields(code)` with no language still means JavaScript, so its existing tests stay as they are.
- The error for an ungrouped field names it the way its language does: `"this.next"`, `"env[HTTPS]"` or `"@use"`.

**Reference rows.** The word boundary after the value is required only when the value ends in a word character. `'HTTPS'` and `assert_required(SERVER_NAME)` then match, while `1` still doesn't match `10`. In `.rb` files, `#` comment lines are skipped.

These rules were tried on the real files at the pin: `env_for` gives exactly the 12 fields above, all the listed rows match, and `HTTPS = 'HTTP'` is rejected.

**Long values in `ReferenceGrid.astro`.** When any value in a grid is longer than four characters, the whole grid uses 15px mono with `overflow-wrap: anywhere`. React's tags are one digit, so that page does not change.

## 4. What fails the build

As today, with the file and line range named:

- an excerpt that doesn't match the pin
- a grouped field that isn't assigned in the struct excerpt, or an assigned field in no group or in two
- a reference row that isn't in its excerpt
- a duplicate group key, section id or step id
- a release tag that doesn't point at the pin (from `repos:sync`)

A chapter with no article shows as Planned and has no link.

## 5. Testing

**`tests/anatomy.test.ts`** (new cases; existing ones unchanged)
- Ruby fields: constant keys, string keys, `||=`, instance variables, a key set twice.
- Not fields: `env[field] =`, `env[HTTPS] == "on"`, `#` comments, `# ...` elisions.
- An unknown extension fails with the message above.
- An ungrouped Ruby key is named as `env[KEY]`.
- A quoted value and a value ending in `)` match; a wrong quoted value does not; a row found only in a `#` comment does not.

**`tests/rack-content.test.ts`** (skipped when `.repos/rack` is missing, like the React file)
- The pin and release, and the five part titles.
- 03 has an Anatomy with groups RQ, SV, RK, BD and two reference grids. 04 and 07 have Guided Traces.
- The other nine chapters have no articles.

**`e2e/pages.spec.ts`**
- Library home links to the Rack set, and the set home shows the pin, three chapters Up to date and nine Planned.
- 04 and 07 join the `TRACES` table, which already walks every step at phone width.
- The env hash page shows four groups, links to `mock_request.rb#L98-L159` at the pin, and doesn't scroll sideways at 390px or 1280px.

## 6. Delivery

One branch and one draft PR, in this order:

1. Ruby support in the Anatomy parser, the long-value style, their tests, and `docs/formats.md`
2. `set.yaml`
3. One commit per article, each passing `pnpm verify` by itself
4. Content and browser tests, and the status line in `README.md`

The implementation plan is written after this spec is approved, and no article or parser code before that.

## Risks

- **`env_for` is a test helper, not a server.** The article could suggest that servers call it. The deck and the struct text say otherwise.
- **The Ruby field rule only knows a hash called `env`.** That fits chapter 03. The Anatomies planned for 06 and 09 can use instance variables; anything else needs its own rule then.
- **Rails names can go stale unnoticed.** If that happens in practice, it is the reason to add `related:`.
