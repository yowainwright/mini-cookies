![mini-cookies](https://user-images.githubusercontent.com/1074042/183312781-79fe7561-5c45-4010-ac2c-14dbf3dbe423.svg)

# [Mini Cookies](https://jeffry.in/mini-cookies) 🍪

![Typed with TypeScript](https://flat.badgen.net/badge/icon/Typed?icon=typescript&label&labelColor=blue&color=555555)
![ci](https://github.com/yowainwright/mini-cookies/actions/workflows/ci.yml/badge.svg)
[![npm](https://img.shields.io/npm/v/mini-cookies)](https://www.npmjs.com/package/mini-cookies)
[![unpkg](https://img.shields.io/badge/unpkg-link-blue.svg)](https://unpkg.com/mini-cookies@latest/dist/mini-cookies.umd.js)
[![Github](https://badgen.net/badge/icon/github?icon=github&label&color=black)](https://github.com/yowainwright/mini-cookies)

<!-- package description from package.json -->

Tiny, worry-free cookie management for browser apps.

Use (or try) it in your \*browser's console right now!

```js
eval(await (await fetch("https://unpkg.com/mini-cookies@latest/dist/mini-cookies.umd.js")).text());
const cookies = miniCookies();
cookies.set("mini", "cookies!");
cookies.get("mini"); // cookies!
```

\*Evaling won't work on sites that don't allow the`unpkg` domain.

---

## Why Mini Cookies?

Mini Cookies is a small browser cookie utility for simple, predictable cookie management.
It helps with common [`document.cookie`](https://developer.mozilla.org/en-US/docs/Web/API/Document/cookie) work without making state tracking mandatory.

### How?

1. It [assists](#smartly-assist-constructing-cookies) in constructing `document.cookie` attributes.
2. It can store `document.cookie` [state](#opt-in-cookie-state-management) when you need to review cookies later—including attributes.
3. State tracking and debugging reuse the same cookie operations.

---

## Install

```bash
npm install mini-cookies --save
# pnpm/yarn add mini-cookies --save
```

---

## Use

Cookies

```javascript
import miniCookies from "mini-cookies";

const cookies = miniCookies();
cookies.set("theme", "dark");
cookies.get("theme"); // "dark"
```

State and debugging

```typescript
import miniCookies from "mini-cookies/state";

const cookies = miniCookies({ debug: true });
cookies.set("theme", "dark");
cookies.review(); // { theme: { name: "theme", value: "dark" } }
```

---

## API

### Entrypoints

| Import               | API                          |
| :------------------- | :--------------------------- |
| `mini-cookies`       | Core by default              |
| `mini-cookies/core`  | Always core                  |
| `mini-cookies/state` | State and optional debugging |

The main import selects state when `development` is enabled in Rolldown's
[`resolve.conditionNames`](https://rolldown.rs/reference/InputOptions.resolve#conditionnames).
Use `mini-cookies/state` for state methods and types in every environment.

### `miniCookies()` from `mini-cookies/core`

Creates a cookie instance with `get`, `set`, and `remove`. The core entrypoint takes
no options and includes no storage or debugging code.

### `miniCookies({options})` from `mini-cookies/state`

Creates a cookie instance with state tracking and optional debugging. It reuses the
core cookie operations and saves write metadata in `localStorage`. Instances with
the same `id` share saved records; use different ids to keep their records separate.

| Option  |   Type    |        Default         | Description                                    |
| :-----: | :-------: | :--------------------: | :--------------------------------------------- |
|  `id`   | `string`  | `'mini-cookies-state'` | The localStorage key for saved cookie records. |
| `debug` | `boolean` |        `false`         | Whether or not to enable debugging.            |

---

### `cookies.set(key, value, attributes?)`

Sets a cookie and returns the instance for chaining. Available from both entrypoints.

#### params

- `<key>`: a string
- `<value>`: a string
- `{attributes}`: an object of cookie attributes.

---

### `cookies.get(key)`

Gets a cookie by string.

#### param

- `<key>`: a string

---

### `cookies.remove(key)`

Removes a cookie by string.

#### param

- `<key>`: a string

---

### `cookies.review()`

Returns saved cookie values and attributes. Available from `mini-cookies/state`.
These records describe writes made through the state API, including records saved
under the same `id` in an earlier instance or page load. They do not refresh when
cookies expire or change outside that API.

---

### `cookies.clearState()`

Clears saved records under the instance's `id` and returns the instance. Browser
cookies remain in place. Available from `mini-cookies/state`.

### `cookies.updateState(key, value, attributes?)`

Updates a saved record without writing a browser cookie. An empty value removes
the record. Returns the instance. Available from `mini-cookies/state`.

### Migration from 1.x

The core API now exposes only `get`, `set`, and `remove`. Import
`mini-cookies/state` when using `id`, `debug`, `review`, `clearState`, or
`updateState`. The `hasState` option and mutable flag are removed; the state
entrypoint always tracks writes. `setCookieList` is an internal helper.

The cookie implementation is shared by both entrypoints. Core users load cookie
operations; state users load those operations plus persistence and debugging.

Run `node tests/e2e/bench.ts --check` to compare minified ESM bundles with identical
Rolldown and compression settings. The check requires the core gzip bundle to be
smaller than pinned `js-cookie@3.0.8`; it also reports the optional state bundle.

---

## Smartly Assist Constructing Cookies

The ability to smartly assist in constructing cookie attributes and store cookie state is awesome because `document.cookie` cookies can't be updated (only overwritten) and `document.cookie` cookies attributes can't be read (only written). With Mini Cookies, `document.cookie` state is accessible and writing the `document.cookie` you want is easy. More to diagrams and such on this to come!

---

## Opt-in Cookie State Management

Import `mini-cookies/state` to save cookie values and attributes in `localStorage`.
Use `review()` to inspect saved records and `clearState()` to clear them. Records
describe writes through Mini Cookies; they do not track later browser changes.

---

## Recipes

Mini Cookies is built form ease of use. It provides ways to keep track of the Cookie attributes and the state of the Cookies you set. Furthermore, Cookie attributes can be confusing. Using simplified convenience attributes, **"smart attributes"**, making the right attribute decisions is just a bit easier.

### Smart attributes

Mini Cookies provides smart attributes which are built to be intuitive to how we generally set cookies.

---

#### `days`

> `days` creates an `expires` cookie attribute.

By adding the `days` attribute, you can set the `expires` attribute to the number of days from now vs having to think about dates, etc.

```typescript
// set expires to 1 day useing `days`
const cookies = miniCookies();
cookies.set("mini", "cookies!!!", { days: 1 });
```

If you want to explicitly set the `expires` attribute, you can still use `expires` attribute.

```typescript
// set expires manually
const timeToAdd = 1000 * 60 * 60 * 24 * 7 * 4 * 6;
const date = new Date();
const expiryTime = `${parseInt(date.getTime())}${timeToAdd}`;
date.setTime(expiryTime);
const expires = date.toUTCString();
const cookies = miniCookies();
cookies.set("mini", "cookies!!!", { expires });
```

---

#### `isSecure`

> `isSecure` creates `secure`, `__Secure-`, and `samesite=strict` cookie attributes.

```typescript
// set isSecure
const cookies = miniCookies();
cookies.set("mini", "cookies!!!", { isSecure: true });
```

If you want to explicitly set secure cookie attributes, you can still provide the following attributes.

```typescript
// set secure attributes manually
cookies.set("mini", "cookies!!!", {
  secure: true,
  __Secure__: true,
  samesite: "strict",
});
```

---

#### `isStrictSecure`

> `isStrictSecure` creates `secure`, `__Secure-`, `__Host-`, `path=/` and `samesite=strict` cookie attributes.

```typescript
// set isStrictSecure
const cookies = miniCookies();
cookies.set("mini", "cookies!!!", { isStrictSecure: true });
```

If you want to explicitly set secure cookie attributes, you can still provide the following attributes.

```typescript
// set secure attributes manually
cookies.set("mini", "cookies!!!", {
  secure: true,
  __Secure__: true,
  samesite: "strict",
  __Host__: true,
  path: "/",
});
```

---

### Opt-in State

A huge benefit to Mini-Cookies is the ability to opt-in for state management. Although, `document.cookies` is only a string api, the fact that attributes are `write-only` and that there is often a misunderstanding that cookies can't be overwritten can be a problem.

With Mini Cookies, you can opt-in for state management.

```typescript
import miniCookies from "mini-cookies/state";

const cookies = miniCookies();
cookies.set("mini", "cookies!!!");
cookies.review(); // { mini: { name: 'mini', value: 'cookies!!!' } }
```

For basic cookie operations in every environment, import the explicit core entrypoint.

```typescript
import miniCookies from "mini-cookies/core";

const cookies = miniCookies();
cookies.set("mini", "cookies!!!");
cookies.get("mini"); // 'cookies!!!'
```

---

## Sandbox Environments

**Note:** cookies are not supported in sandbox environments. Within the StackBlitz sandbox, click the "Open in New Tab" button to view mini-cookies in action! See the image below for visual UI reference.

---

![mini-cooies-stackblitz](https://user-images.githubusercontent.com/1074042/184686402-a880f134-5aaf-4b58-939d-42c4bbc38450.gif)

---

- [mini-cookies basic demo](https://stackblitz.com/edit/mini-cookies?file=index.js)
- [mini-cookies multi-state instance demo](https://stackblitz.com/edit/mini-cookies-multi-state-instances?file=index.js)

[![Mini Cookies—A document.cookie manager - Watch Video](https://cdn.loom.com/sessions/thumbnails/a77bdd325bcf4c399c93d7297988d42b-with-play.gif)](https://www.loom.com/share/a77bdd325bcf4c399c93d7297988d42b)

---

## Site development and deployment

The existing React site lives in `site/` and renders this README directly. Its
cookie demo uses the local package build through `mini-cookies/state`.

```bash
pnpm install --frozen-lockfile
pnpm run build
pnpm run dev:site
```

`pnpm run validate` checks formatting, lint, types, tests, and both builds.
`pnpm test:e2e` tests the library and the built website in Chromium, Firefox,
and WebKit.

After checks pass on `main`, CI automatically deploys the site to GitHub Pages.
Pull requests run checks without deploying. npm publishing remains manual.

For the initial setup:

1. Select **GitHub Actions** under **Settings → Pages → Build and deployment → Source**.
2. Allow `main` under **Settings → Environments → github-pages → Deployment branches and tags**.

See [GitHub's Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-with-a-custom-github-actions-workflow).

## Feature Requests

Yes! I'm happy to add more utility to Mini Cookies!

---

Made by [@yowainwright](https://github.com/yowainwright), MIT 2022
