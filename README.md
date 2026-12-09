# jofotara-kit

[![npm version](https://img.shields.io/npm/v/jofotara-kit)](https://www.npmjs.com/package/jofotara-kit)
[![npm downloads](https://img.shields.io/npm/dm/jofotara-kit)](https://www.npmjs.com/package/jofotara-kit)

**English** · [العربية](README.ar.md) · [Try it in your browser](https://balwahidi.github.io/jofotara-kit/?lang=en)

**Test your JoFotara e-invoicing integration on your own machine, before you send a single real invoice.**

JoFotara (فوترة) is Jordan's national e-invoicing system, run by the Income and Sales Tax
Department (ISTD). It has no test environment: every request you send with real credentials
creates a real tax record. So the usual way to find a mistake in your XML is a rejection from
production, or worse, an invoice that was accepted with the mistake in it.

jofotara-kit is the sandbox that's missing. It checks your documents against the rules in ISTD's
technical guide, runs a local copy of the JoFotara API for your tests, builds correct invoices
and returns for you, and sends them safely when you go live.

> Not affiliated with ISTD. "Passes jofotara-kit" means "follows every rule we know of", not
> "accepted by ISTD".

## Contents

- [What you get](#what-you-get)
- [Start here](#start-here)
- [Check a document](#check-a-document)
- [Test against a local JoFotara](#test-against-a-local-jofotara)
- [Build invoices and returns](#build-invoices-and-returns)
- [Check a return against its original](#check-a-return-against-its-original)
- [Send to JoFotara safely](#send-to-jofotara-safely)
- [Run it without Node.js (Docker)](#run-it-without-nodejs-docker)
- [Use it with AI coding agents](#use-it-with-ai-coding-agents)
- [Rules to live by](#rules-to-live-by)
- [Reference](#reference)
- [Contributing](#contributing)

## What you get

| Tool | What it does | How to use it |
|---|---|---|
| **Checker** | Reads your invoice and lists every rule it breaks, with the page of the ISTD guide and how to fix it | `validate`, or the [browser playground](https://balwahidi.github.io/jofotara-kit/?lang=en) |
| **Local JoFotara** | A copy of the JoFotara API on your machine. It remembers what it accepted, so duplicates and over-returns are rejected as they should be | `serve` |
| **Builder** | Turns sale data into a correct invoice or return: VAT, discounts, exempt and zero-rated items, partial returns that add up exactly | `build`, or `buildInvoice()` in code |
| **Safe sender** | Sends documents and tells accepted, rejected and "unknown" apart, so a timeout never turns into a duplicate tax record | `send`, or `createClient()` in code |
| **Samples** | Ready-made invoices and returns in the guide's exact shape | `template` |
| **AI agent tools** | An MCP server and a skill that teach Claude Code, Cursor, Devin and others how JoFotara works | `mcp`, and the skill in [`skills/jofotara`](skills/jofotara) |

It covers income (011/021), general sales (012/022) and special sales (013/023): invoices, and
full, partial and multiple returns.

## Start here

**Just want to check one invoice?** Paste it into the
[playground](https://balwahidi.github.io/jofotara-kit/?lang=en). There's nothing to install, and
nothing you paste leaves your browser.

**Building an integration in Node.js or TypeScript?** Install the package (Node.js 22.18 or later):

```bash
npm install jofotara-kit
```

**Working in PHP, .NET, Python or Java?** Everything works from the command line, through `npx`
(needs Node.js) or [Docker](#run-it-without-nodejs-docker) (needs nothing else).

### A five-minute tour

```bash
# 1. Get a sample sales invoice in the shape the guide expects
npx jofotara-kit template invoice > invoice.xml

# 2. Check it (edit it first if you want to see a mistake caught)
npx jofotara-kit validate invoice.xml

# 3. Start a local JoFotara on port 8080
npx jofotara-kit serve --port 8080

# 4. In another terminal, send the sample to it
curl -s http://127.0.0.1:8080/core/invoices/ \
  -H "Client-Id: test" -H "Secret-Key: test" -H "Content-Type: application/json" \
  -d "$(npx jofotara-kit template invoice --body)"
```

Then point your own integration at `http://127.0.0.1:8080` instead of
`https://backend.jofotara.gov.jo`. Nothing else changes.

## Check a document

`validate` reads XML, the JSON request body (`{"invoice": "<base64>"}`), or bare base64:

```bash
npx jofotara-kit validate invoice.xml
npx jofotara-kit validate out/*.xml            # several files
cat invoice.xml | npx jofotara-kit validate    # from stdin
```

Each finding names the rule, where it is in the XML, the page of the guide it comes from, and
the fix. Here an exempt line was marked `E`, a common mistake:

```text
FAIL  invoice.xml  (invoice 388/012, 1 errors, 0 warnings)
  error   JOF-LIN-007 InvoiceLine 2: category "E" (use Z for exempt). [manual p.41, 53, 78]
          at /Invoice/cac:InvoiceLine[2]/cac:TaxTotal/cac:TaxSubtotal/cac:TaxCategory/cbc:ID
          fix: Only S, Z and O exist. Note: Z means EXEMPT and O means ZERO-RATED (not E).
```

The exit status is 1 when any document has an error, so it fits straight into CI. Have your
tests save the XML your integration produces, then check all of it:

```bash
npx jofotara-kit validate out/*.xml
```

From code:

```ts
import { validate } from 'jofotara-kit';

const report = validate(xml);
if (!report.ok) throw new Error(report.findings.map((f) => `${f.rule}: ${f.message}`).join('\n'));
```

`npx jofotara-kit rules` lists every rule. Each one says where it comes from:

| Source | Meaning |
|---|---|
| `manual p.N` | Stated in the ISTD technical guide for the e-invoicing API, v1.4 (2023-12-01), page N |
| `verified` | Seen on the live API, from a real response someone shared |
| `inferred` | Follows from UBL 2.1 or accounting, but the guide doesn't say it |

## Test against a local JoFotara

```bash
npx jofotara-kit serve --port 8080
```

The mock answers `POST /core/invoices/` like the real API: the same `Client-Id` and `Secret-Key`
headers, the same `{"invoice": base64}` body, and answers shaped like JoFotara's (`EINV_STATUS`,
`EINV_RESULTS`, `EINV_QR`). It runs every check, and it remembers what it accepted, so it also
rejects:

- the same document sent twice, or a new document that reuses an invoice number;
- a return against an invoice it never accepted;
- returning more than was sold, even when it's spread over several partial returns.

A good test run: send an invoice, a partial return, a second return, then one that returns too
much. The last one must be rejected.

The mock's QR codes decode to `JOFOTARA-KIT MOCK|NOT A TAX DOCUMENT|…`, so they can't be mistaken
for real ones.

<details>
<summary>Options and extras</summary>

- `--client-id ID --secret-key KEY`: accept only these credentials. By default any are accepted.
- `--reject-status 200`: send rejections with HTTP 200, to test that your code doesn't treat
  every 200 as a success.
- `--host`: listen on another address. The default is `127.0.0.1`.
- Each response has an extra `JOFOTARA_KIT` key with every finding and its fix.
- `GET /_kit/invoices` lists what the mock accepted, and `DELETE /_kit/invoices` clears it. These
  two take no credentials, so keep the mock on `127.0.0.1` or on a network of your own.

</details>

## Build invoices and returns

Describe the sale. The builder does the JoFotara math and writes XML that passes every rule.

```ts
import { buildInvoice, buildCreditNote } from 'jofotara-kit';

const invoice = buildInvoice({
  id: 'INV-1001', icv: 57,                       // your invoice number and your invoice counter
  seller: { taxNumber: '…', name: '…', incomeSourceSequence: '…' },
  pricesIncludeTax: true,                        // shelf prices; VAT is taken out exactly
  lines: [
    { name: 'Coffee', quantity: 3, unitPrice: 2.5, taxRate: 16, discount: { percent: 10 } },
    { name: 'Bread', quantity: 2, unitPrice: 0.75, taxRate: 0, taxCategory: 'Z' },
  ],
  orderDiscount: { amount: 1 },                  // spread over the lines for you
});
// invoice.xml, invoice.body (the request body to send), invoice.document (every computed amount)

const ret = buildCreditNote({
  original: storedInvoiceXml,                    // the XML you sent and stored
  previousReturns: [storedReturnXml],            // returns already made against it
  lines: [{ lineId: 1, quantity: 1 }],           // or 'all' for everything not yet returned
  reason: 'Customer return', id: 'RET-1001', icv: 58,
});
```

`seller` is your tax number, your name as registered with ISTD, and the income source sequence
from the JoFotara portal. `icv` is a counter you keep yourself: 1, 2, 3 and so on.

What it handles for you:

- **Money.** Exact arithmetic, to a millionth of a dinar. With `pricesIncludeTax`, each line plus
  its VAT equals what the customer paid.
- **Tax.** `S` at one of the allowed rates. A 0% line must say `Z` (exempt) or `O` (zero-rated).
  Any other rate is refused before XML is written.
- **Discounts.** JoFotara only takes discounts on lines, so an order discount is spread over them.
- **Buyers.** A walk-in cash customer by default, and a named buyer where the guide requires one:
  receivables, and cash sales above 10,000 JOD.
- **Returns.** Built from the original XML you stored. Line numbers, names, prices, tax and buyer
  are copied from it, sales returns get the extra fields they need, and returned quantities are
  tracked across returns. The last return of a line takes exactly what's left, so all the
  returns add up to the invoice.
- **Mistakes.** A `BuildError` whose `code` is the rule the input would break, such as
  `JOF-STA-005` for returning more than was sold.

Keep the UUID of every document you send: a retry after a timeout must send the same XML.
`readDocument(xml)` reads a stored document back into plain amounts.

Special sales (013/023) follow the guide's formulas (p.56–80) but haven't been checked against
the live API yet. Builds say so in `warnings`.

### From PHP, .NET, Python or Java

`jofotara-kit build` takes the same fields as JSON, so any language can call it:

```bash
npx jofotara-kit build invoice.json > INV-1001.xml
npx jofotara-kit build invoice.json --body     # the request body instead of XML
npx jofotara-kit build invoice.json --json     # {xml, body, document, warnings}
```

A return names its original, and any earlier returns, by file path relative to the JSON file:

```json
{
  "type": "credit-note",
  "original": "INV-1001.xml",
  "previousReturns": ["RET-1000.xml"],
  "lines": [{ "lineId": 1, "quantity": 1 }],
  "reason": "Customer return",
  "id": "RET-1001",
  "icv": 58
}
```

If the input breaks a rule, the command exits with status 1 and prints the rule and the reason.

## Check a return against its original

A return can look fine on its own and still be wrong for its invoice: a renumbered line, a
different price, more units than were sold, or a full refund for units that were sold at a
discount. Give `validate` the original invoice and the returns already accepted against it, and
it checks those too. These are the same history checks the mock runs (the `JOF-STA` rules).

```bash
npx jofotara-kit validate RET-1002.xml --original INV-1001.xml --previous RET-1001.xml
```

Repeat `--previous` for each earlier return. To try it with the samples:

```bash
npx jofotara-kit template credit-note > return.xml
npx jofotara-kit template credit-note --original > invoice.xml
npx jofotara-kit validate return.xml --original invoice.xml
```

From code:

```ts
const report = validate(returnXml, { original: invoiceXml, previousReturns: [earlierReturnXml] });
report.checkedAgainst;   // { original: { id, uuid }, previousReturns: 1 }
```

If those documents can't be used (the document isn't a return, a file can't be read, the
original is itself a return, or an earlier return belongs to another invoice), `validate` throws
a `ReturnContextError` with a `code`, and the command exits with status 2 and names the file. The
playground has the same check: paste a return and it asks for the original.

## Send to JoFotara safely

When you go live, the risky part isn't the XML. It's the answer. A timeout doesn't mean the
invoice was rejected, and sending a new document for the same sale can create a duplicate tax
record. The client sorts every answer into one of four outcomes:

```ts
import { createClient, JOFOTARA_PRODUCTION_URL } from 'jofotara-kit';

const jofotara = createClient({
  baseUrl: 'http://127.0.0.1:8080',   // required: the local mock, or JOFOTARA_PRODUCTION_URL on purpose
  clientId: process.env.JOFOTARA_CLIENT_ID!,
  secretKey: process.env.JOFOTARA_SECRET_KEY!,
});

const outcome = await jofotara.submit(invoice);   // XML, a request body, or a build result
```

You get the Client-Id and Secret-Key from the device-linking screen in the JoFotara portal.

| `outcome.status` | When | What to do |
|---|---|---|
| `accepted` | HTTP success **and** an explicit success status **and** a QR code | Store `outcome.qr` and `outcome.raw`, and print the QR on the invoice. |
| `rejected` | A clear rejection with no sign of acceptance, even when it comes with HTTP 200 | Show `outcome.errors`, fix the document, send again. |
| `unknown` | A timeout, a dropped connection, an unreadable or HTML answer, a 5xx error, success without a QR, or a contradictory answer | **Don't send a new document for this sale.** Check the portal. To retry, send this exact XML again (same UUID). |
| `not-sent` | The document failed the checks, or the server couldn't be reached at all | Nothing was recorded. Fix it and send. |

The client checks each document before sending it (turn that off with
`validateBeforeSending: false`), never retries on its own, and never puts the secret key in an
outcome. If you already have your own HTTP code, `classifyResponse(status, body)` applies the
same rules to an answer you received.

From the command line, documents go out in order, and sending stops at the first one that isn't
accepted, so a return is never sent after its invoice failed:

```bash
npx jofotara-kit send INV-1001.xml RET-1001.xml   # to the local mock by default
```

`--production` sends to `https://backend.jofotara.gov.jo` and reads the credentials only from the
`JOFOTARA_CLIENT_ID` and `JOFOTARA_SECRET_KEY` environment variables, never from the command line,
so they don't end up in your shell history. Exit status: 0 accepted, 1 rejected or not sent,
3 unknown.

## Run it without Node.js (Docker)

The image `ghcr.io/balwahidi/jofotara-kit` has the whole command line, for amd64 and arm64.
With no arguments it starts the mock.

```bash
docker run --rm -p 127.0.0.1:8080:8080 ghcr.io/balwahidi/jofotara-kit          # the mock on port 8080
docker run --rm -i ghcr.io/balwahidi/jofotara-kit validate < invoice.xml
docker run --rm -v "$PWD:/work" ghcr.io/balwahidi/jofotara-kit validate out/*.xml
docker run --rm -i ghcr.io/balwahidi/jofotara-kit build < sale.json > invoice.xml
```

The image works in `/work`, so mount the folder that holds your files there. A return's
`original` and `previousReturns` paths must stay inside it.

<details>
<summary>Windows and networking notes</summary>

- PowerShell has no `<` and doesn't expand `*.xml`, so mount the folder and name each file:

  ```powershell
  docker run --rm -v "${PWD}:/work" ghcr.io/balwahidi/jofotara-kit validate invoice.xml
  ```

- Windows PowerShell 5.1 writes anything sent through `>` as UTF-16, which breaks the XML. Use
  PowerShell 7.4 or later, or read the output of `build` from your own code.
- In Git Bash, put `MSYS_NO_PATHCONV=1` before `docker` so the `/work` path isn't rewritten.
- Inside a container, `127.0.0.1` is the container itself. To `send` to a mock running on your
  machine, add `--base-url http://host.docker.internal:8080`. On Linux, also pass
  `--add-host=host.docker.internal:host-gateway` to `docker run`.
- With `--production`, pass the credentials through with `-e JOFOTARA_CLIENT_ID -e JOFOTARA_SECRET_KEY`.

</details>

## Use it with AI coding agents

AI coding agents don't know JoFotara's rules (that `Z` means exempt, for example) unless you give
them a way to check. There are two ways.

**The MCP server** gives Claude Code, Cursor, Devin, Windsurf and other MCP clients the builder
and the checker as tools:

```json
{
  "mcpServers": {
    "jofotara": { "command": "npx", "args": ["-y", "jofotara-kit", "mcp"] }
  }
}
```

Its tools are `build_invoice`, `build_credit_note`, `validate_invoice`, `get_template`,
`list_rules` and `explain_rule`.

**The skill** teaches the agent how JoFotara works and makes it check its own output:

```bash
npx skills add balwahidi/jofotara-kit
```

Or copy [`skills/jofotara`](skills/jofotara) into your agent's skills folder (`.claude/skills/`,
`.devin/skills/`, `.cursor/skills/` and so on).

## Rules to live by

- There's no government test system. **Never send test documents to production.** Use the mock.
- Never put the `Secret-Key` in your code or your logs.
- For every document, store the XML you sent, its UUID and the full response. Returns need the
  original.
- "Unknown" is not "rejected". Check before you send anything again.
- Print the QR code from the response on the invoice.

## Reference

### Commands

| Command | What it does |
|---|---|
| `validate [files...] [--json] [--original FILE [--previous FILE]...]` | Check XML, a request body or base64; reads stdin if no files are given. With `--original`, also check a return against its original and earlier returns. Exit 1 on errors; 2 if that comparison can't be made. |
| `serve [--port] [--host] [--client-id] [--secret-key] [--reject-status]` | Run the local mock. |
| `build [input.json] [--body \| --json]` | Build an invoice or return from JSON; reads stdin if no file is given. Exit 1 if the input breaks a rule. |
| `send <files...> [--production \| --base-url URL] [--json] [--timeout MS] [--no-validate]` | Send documents in order and sort each answer. Goes to the mock unless told otherwise. |
| `template <name> [--body] [--original]` | Print a sample, or its request body. For a return sample, `--original` prints the invoice it was issued against. |
| `rules [--json]` | List every rule. |
| `mcp` | Start the MCP server (over stdio). |

### Samples

| Name | Type | Document |
|---|---|---|
| `invoice` | 388 / 012 | Sales invoice, cash (with `S`, `Z` and `O` lines) |
| `credit-note` | 381 / 012 | Partial sales return |
| `receivable-invoice` | 388 / 022 | Sales invoice, receivable (named buyer) |
| `receivable-credit-note` | 381 / 022 | Partial return of a receivable sales invoice |
| `income-invoice` | 388 / 011 | Income invoice, cash (no VAT) |
| `income-credit-note` | 381 / 011 | Partial income return |
| `income-receivable-invoice` | 388 / 021 | Income invoice, receivable (named buyer) |
| `income-receivable-credit-note` | 381 / 021 | Partial return of a receivable income invoice |

The builder, the checker and the mock also handle special sales (013/023); there are no samples
for those yet.

## Contributing

The most useful thing you can share is **a real JoFotara response**, especially a rejection the
kit didn't predict. Send the XML with tax numbers, names and the income source sequence removed,
along with the response body. That's how `inferred` rules become `verified`. Never share your
Client-Id or Secret-Key.

```bash
npm install
npm test
npm run build
```

## License

MIT
