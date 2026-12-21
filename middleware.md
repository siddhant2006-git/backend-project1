# Request trace — client to response (actual code only)

Everything below is traced from the files that exist in this repo:
`src/index.js`, `src/app.js`, `src/routes/user_routes.js`,
`middlewares/authmiddleware.js`, `middlewares/multers_middleware.js`,
`src/controller/user_controller.js`, `src/utils/*`, `src/model/*`,
`src/db/db.js`, `public/app/app.js`.

---

## 1. Runtime wiring

```
Browser (public/app/index.html + app.js)
        |
        | fetch("/api/users/...", { credentials: "include" })
        v
Node http server  (app.listen(PORT) in src/index.js, PORT = 8008 from src/.env)
        |
        v
Express app  (src/app.js)  ->  middleware stack, in registration order
        |
        v
Router mounted at "/api/users"  (src/routes/user_routes.js)
        |
        v
[ verifyJwt ] -> [ multer upload ] -> asyncHandler(controller)
        |
        +--> res.status(x).json(new ApiResponse(...))        success
        |
        +--> throw ApiError -> asyncHandler -> next(err)
                 -> 4-arg error handler in src/app.js -> res.status(x).json({...})
        |
        v
MongoDB (mongoose, db "krish") and/or Cloudinary
```

`app.listen` only runs after `connectDB()` resolves (`src/index.js` line 11-16).
If `MONGODB_URI` is missing or the connection fails, `db.js` calls
`process.exit(1)` and the server never starts.

---

## 2. The global chain, in the exact order it is registered

`src/app.js`:

| # | Registration | Kind | Runs on |
|---|---|---|---|
| 1 | `app.use(cors({ origin: process.env.CORS_ORIGIN || "*", credentials: true }))` | library middleware | every request, incl. `OPTIONS` preflight |
| 2 | `app.use(express.json({ limit: "20kb" }))` | body parser | only `Content-Type: application/json` |
| 3 | `app.use(express.urlencoded({ extended: true, limit: "20kb" }))` | body parser | only `application/x-www-form-urlencoded` |
| 4 | `app.use(express.static("public"))` | static file server | every request; serves `public/app/*` and `public/temp/*` |
| 5 | `app.use(cookieParser())` | cookie parser | every request; fills `req.cookies` |
| 6 | `app.use("/api/users", userRouter)` | router mount | paths starting with `/api/users` |
| 7 | `app.use((err, req, res, next) => ...)` | error handler (4 args) | only when something calls `next(err)` or throws |

Because `cors()` is registered first, every response — success or error —
gets the CORS headers. Because the error handler is registered last, it is the
only thing that formats thrown errors; the default Express error page is never
reached for anything inside the router.

`express.json` / `express.urlencoded` are skipped for `multipart/form-data`,
which is why the upload routes still work: multer fills `req.body` for them.

There is **no** 404 middleware. A URL that matches no route falls through to
Express's built-in final handler, which answers with an HTML `Cannot GET /...`
page, not the JSON shape used everywhere else.

---

## 3. What each middleware does to `req` / `res` / `next`

`req`  = the incoming request object: `req.body`, `req.query`, `req.params`,
`req.cookies`, `req.header()`, plus anything a middleware attaches
(`req.files`, `req.file`, `req.user`).

`res`  = the outgoing response object: `res.status()`, `res.json()`,
`res.cookie()`, `res.clearCookie()`. Once a response is sent, the cycle ends.

`next` = "hand control to the next layer". `next()` moves on normally;
`next(err)` skips every remaining normal handler and jumps to the 4-arg
error handler.

### 3.1 `cors`
- Adds `Access-Control-Allow-Origin` (from `CORS_ORIGIN`, falling back to `*`)
  and `Access-Control-Allow-Credentials: true`.
- For a preflight `OPTIONS` request it answers immediately (204) and the router
  is never reached.
- Calls `next()` for everything else.

Note: `process.env.CORS_ORIGIN` is read while `src/app.js` is being imported,
which is before `dotenv.config()` runs in `src/index.js`. At that moment the
variable is undefined, so the value actually used is `"*"`.

### 3.2 `express.json` / `express.urlencoded`
- Parse the raw request stream and set `req.body`.
- Reject bodies over `20kb` with an error carrying a `statusCode`, which the
  error handler turns into that status.
- Call `next()` after parsing.

### 3.3 `express.static("public")`
- Tries to answer the request from disk: `/app/index.html`, `/app/app.js`,
  `/app/styles.css`, and anything currently sitting in `/temp/...`.
- If no file matches, calls `next()` (this is what happens for every `/api/...`
  request).

### 3.4 `cookieParser()`
- Parses the `Cookie` header into `req.cookies`.
- `verifyJwt` reads `req.cookies?.accessToken`, so without this line cookie
  authentication would silently stop working (the optional chaining would make
  it look like "no token").
- Calls `next()`.

### 3.5 `verifyJwt` (route-level, `middlewares/authmiddleware.js`)

```js
export const verifyJwt = asyncHandler(async (req, res, next) => {
  try {
    const token =
      req.cookies?.accessToken ||
      req.header("Authorization")?.replace(/^Bearer\s+/i, "");

    if (!token) {
      throw new ApiError(401, "unauthorised request ");
    }

    const decodeToken = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);

    const user = await User.findById(decodeToken?._id).select(
      "-password -refreshToken"
    );

    if (!user) {
      throw new ApiError(401, "invalid access token ");
    }

    req.user = user;
    next();
  } catch (error) {
    throw new ApiError(401, error?.message || "invalid access token");
  }
});
```

Line by line:

1. `asyncHandler(...)` wraps the function so a rejection becomes `next(error)`
   instead of an unhandled promise.
2. `req.cookies?.accessToken` — cookie set by `POST /login` / `/refresh-token`.
3. `|| req.header("Authorization")?.replace(/^Bearer\s+/i, "")` — fallback for
   `Authorization: Bearer <token>` clients.
4. No token → `ApiError(401)`.
5. `jwt.verify(token, ACCESS_TOKEN_SECRET)` — signature + expiry check; a bad or
   expired token throws here.
6. `User.findById(decodeToken._id).select("-password -refreshToken")` — loads
   the user fresh from MongoDB, without the two sensitive fields.
7. User deleted after the token was issued → `ApiError(401)`.
8. `req.user = user` — this is the handoff: every controller after it uses
   `req.user._id`.
9. `next()` — continue to the next handler in the same route (multer or the
   controller).
10. `catch` re-wraps *any* failure (including Mongo errors) as a 401 whose
    message is the original error message.

If this middleware throws, the controller never runs. The error goes to the
4-arg handler and the client gets `{ success: false, message, errors: [], statusCode: 401 }`.
The frontend (`public/app/app.js` lines 7-10) treats any 401 as "try
`/api/users/refresh-token` once, then replay the request".

Registered on 14 of the 16 routes (everything except `/register` and `/login`).

### 3.6 `upload` (route-level, `middlewares/multers_middleware.js`)

```js
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./public/temp");
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${uniqueSuffix}-${file.originalname}`);
  },
});

export const upload = multer({ storage });
```

- `multer.diskStorage` writes the incoming file to disk instead of memory.
- `destination` → `./public/temp`, resolved against the process working
  directory (the repo root, because the scripts run `node src/index.js`).
- `filename` → `Date.now() + random + original name`, so two uploads with the
  same original name cannot overwrite each other.
- No `fileFilter`, no `limits`: any MIME type and any size is accepted here.
  The only size limit in the app is the 20kb one on JSON/urlencoded bodies,
  which does not apply to multipart.
- On success multer sets `req.files` (for `.fields`) or `req.file` (for
  `.single`), fills the text fields into `req.body`, then calls `next()`.
- On a field-name mismatch multer calls `next(new MulterError("LIMIT_UNEXPECTED_FIELD", field))`.

Three usages, all in `src/routes/user_routes.js`:

| Route | Usage | Result |
|---|---|---|
| `POST /register` | `upload.fields([{name:"avatar",maxCount:4},{name:"coverImage",maxCount:1}])` | `req.files.avatar[]`, `req.files.coverImage[]` |
| `PATCH /avatar` | `upload.single("avatar")` | `req.file` |
| `PATCH /cover-image` | `upload.single("coverImage")` | `req.file` |

The uploaded temp file is later deleted inside `uploadCloudinary()`
(`fs.unlinkSync`) after Cloudinary returns, and also on upload failure.

On `/avatar` and `/cover-image` the order is `verifyJwt` **then** `upload.single`,
so an unauthenticated request is rejected before anything is written to disk.
On `/register` there is no auth, so multer writes first and validation happens
after; if validation fails, those temp files stay on disk.

### 3.7 `asyncHandler` (wrapper around every controller, `src/utils/asyncHandler.js`)

```js
const asyncHandler = (requestHandler) => {
  return (req, res, next) => {
    Promise.resolve(requestHandler(req, res, next)).catch((error) =>
      next(error)
    );
  };
};
```

It is the bridge between `throw new ApiError(...)` inside a controller and the
4-arg error handler in `app.js`. Every controller in
`src/controller/user_controller.js` is exported as `asyncHandler(async (req, res) => ...)`.

### 3.8 Mongoose `pre("save")` hook (`src/model/usermodel.js`)

Document middleware, not HTTP middleware: before any `User.create()` /
`user.save()`, if `password` is modified it is replaced with
`bcrypt.hash(password, 10)`. This is why `changeCurrentPassword` can assign a
plain password and save.

---

## 4. Per-endpoint traces

All URLs are prefixed with `/api/users` because of the mount point.
🔒 = `verifyJwt` runs first.

### 4.1 `POST /register` — `registerUser`

```
fetch(FormData) -> cors -> [json/urlencoded skipped] -> static miss -> cookieParser
-> router "/register" -> upload.fields -> registerUser
```

1. multer stores `avatar` (max 4) and `coverImage` (max 1) in `public/temp`,
   text fields go to `req.body`.
2. Controller trims every key and string value of `req.body`
   (`Object.fromEntries(Object.entries(...).map(...))`).
3. Requires `fullname`, `email`, `username`, `password`; requires an avatar file.
4. `uploadCloudinary(avatarFile.path)` → Cloudinary upload (`resource_type: "auto"`)
   → local temp file deleted → `avatarUpload.url` used.
5. Optional cover image, same flow.
6. `User.create({...})` → `pre("save")` hashes the password → insert into `users`.
7. Re-reads the user with `.select("-password -refreshToken")`.
8. `201` + `ApiResponse(201, createdUser, "User registered successfully")`.

No cookies are set here. Duplicate `username`/`email` is not pre-checked, so
MongoDB's unique index raises an `E11000` error, which has no `statusCode` and
therefore leaves through the error handler as `500`.

### 4.2 `POST /login` — `loginUser`

```
cors -> express.json (req.body) -> static miss -> cookieParser -> "/login" -> loginUser
```

1. Requires `(username || email) && password`.
2. `User.findOne({ $or: [{ username }, { email }] })`.
3. `user.isPasswordCorrect(password)` → `bcrypt.compare`.
4. `generateAccessTokenandRefreshToken(user._id)`:
   `user.generateAccessToken()` (payload `_id,email,username`, expiry
   `ACCESS_TOKEN_EXPIRY=1d`), `user.generateRefreshToken()` (payload `_id`,
   expiry `REFRESH_TOKEN_EXPIRY=10d`), stores the refresh token on the user with
   `save({ validateBeforeSave: false })`.
5. `res.cookie("accessToken", ...)`, `res.cookie("refreshToken", ...)`
   (`httpOnly: true`, `secure: NODE_ENV === "production"` → false here, no
   `maxAge`, so they are session cookies).
6. `200` + `{ user, accesstoken, refreshToken }`.

### 4.3 `POST /logout` 🔒 — `logout`

1. `verifyJwt` sets `req.user`.
2. `User.findByIdAndUpdate(req.user._id, { $unset: { refreshToken: 1 } }, { new: true })`.
3. `res.clearCookie("accessToken")`, `res.clearCookie("refreshToken")`.
4. `200` + `{}`.

The access token itself is not invalidated (JWTs are stateless); only the stored
refresh token is removed and the cookies are cleared.

### 4.4 `POST /refresh-token` — `refreshAceessToken` (no `verifyJwt`)

1. `incomingRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken`.
2. `jwt.verify(token, REFRESH_TOKEN_SECRET)`.
3. Loads the user by `decodedToken._id`.
4. Compares the raw incoming string with `user.refreshToken` — mismatch → 401
   "Refresh token is expired".
5. Generates a new pair, saves the new refresh token, sets both cookies again.
6. `200` + `{ accesstoken, refreshToken }`.

### 4.5 `POST /change-password` 🔒 — `changeCurrentPassword`

`verifyJwt` → `express.json` body `{oldPassword,newPassword}` → load user by
`req.user._id` → `isPasswordCorrect(oldPassword)` (401 if wrong) → assign
`user.password = newPassword` → `save({ validateBeforeSave: false })` → the
`pre("save")` hook hashes the new password → `200` + `{}`.

### 4.6 `GET /current-user` 🔒 — `getcurrentUser`

`verifyJwt` already loaded the document without `password`/`refreshToken`, so the
controller just returns `req.user` with `200`. No extra query.

### 4.7 `PATCH /update-account` 🔒 — `updateAccountDetails`

`{fullname, email}` required → `User.findByIdAndUpdate(req.user._id, {$set:{fullname,email}}, {new:true}).select("-password -refreshToken")`
→ 404 if the document disappeared → `200` + updated user.

`email` is stored exactly as sent here (no lowercasing, unlike register), so a
case-variant of an existing email hits the unique index and surfaces as `500`.

### 4.8 `PATCH /avatar` 🔒 — `updateUserAvatar`

`verifyJwt` → `upload.single("avatar")` → controller:

1. `req.file.path` (falls back to `req.files?.avatar?.[0]?.path`).
2. Loads the user with only `avatar`.
3. If an old avatar URL exists → `deleteFromCloudinary(user.avatar)`:
   the public id is parsed out of the URL (`/upload/`, version segment and file
   extension stripped) and `cloudinary.uploader.destroy(publicId, {resource_type:"image"})`
   is called; failures are logged and return `false`, they do not throw.
4. `uploadCloudinary(newPath)` → new URL.
5. `findByIdAndUpdate` with the new URL → `200` + updated user.

### 4.9 `PATCH /cover-image` 🔒 — `updateUserCoverAvatar`

Same as 4.8 with `upload.single("coverImage")`, field `coverImage`; the local path
lookup also accepts `req.files.avatar[0]` as a fallback.

### 4.10 `POST /create-tweets` 🔒 — `createTweet`

`verifyJwt` → JSON `{content}` → non-empty check → `Tweet.create({content, owner: req.user._id})`
→ `201` + the created tweet.

### 4.11 `GET /tweets` 🔒 — `getUserTweets`

`Tweet.find({ owner: req.user._id }).populate("owner", "username fullname avatar").sort({ createdAt: -1 })`
→ `200` + array. It always returns the **caller's** tweets; there is no
user id parameter on this route.

### 4.12 `GET /c/:username` 🔒 — `getUserChannelProfile`

`req.params.username` → `User.aggregate([...])`:

1. `$match { username: username.toLowerCase() }`
2. `$lookup from "subscription"` on `channel` → `subscribers`
3. `$lookup from "subscription"` on `subscriber` → `subscribersTo`
4. `$addFields` → `subscribersCount`, `channelsSubscribeToCount`,
   `isSubscribed` (`$in: [req.user._id, "$subscribers.subscriber"]`)
5. `$project` → drops `password`, keeps username/fullname/email/avatar/coverImage
   and the three computed fields.

Empty result → 404 "Channel does not exist"; otherwise `200` + `channel[0]`.

The aggregation reads the collection named `subscription`, while the model
`mongoose.model("subscription", ...)` writes to `subscriptions` (verified with
the installed Mongoose 9.10.1). As written, the two `$lookup`s point at a
collection name that the model does not create.

### 4.13 `GET /watch-history` 🔒 — `getWatchHistory`

`User.aggregate([...])`:

1. `$match { _id: new mongoose.Types.ObjectId(req.user._id) }`
2. `$lookup from "videos"` on `watchHistory` → nested pipeline:
   `$lookup from "users"` on `owner` (projecting `fullname username avatar`) then
   `$unwind "$owner"`
3. `$project { _id: 0, watchHistory: 1 }`

Responds `200` with `user[0]?.watchHistory || []` (empty array if the array is
empty or the user document is missing). No route in the project ever writes to
`watchHistory`, so in practice this returns `[]` unless data is inserted
elsewhere.

### 4.14 `POST /comment-message` 🔒 — `createComment`

`{content, tweetId}` → both required → `Comment.create({content, owner: req.user._id, tweet: tweetId})`
→ re-read with `.populate("owner", "username fullname avatar")` → `201` + comment.

No check that the tweet exists; an invalid `tweetId` string fails Mongoose's
ObjectId cast and becomes a `500`.

### 4.15 `GET /comment-message?tweetId=...` 🔒 — `getComment`

`req.query.tweetId` required → `Comment.find({ tweet: tweetId }).populate("owner", "username fullname avatar").sort({ createdAt: -1 })`
→ `200` + array.

### 4.16 `DELETE /comment-message/:commentId` 🔒 — `deleteComment`

`req.params.commentId` → `Comment.findById` → 404 if absent → compares
`req.user._id.toString()` with `comment.owner.toString()` → 403 if they differ →
`findByIdAndDelete` → `200` + `{}`.

---

## 5. Error paths

Three distinct exits:

1. **Validation / auth / not-found inside a controller**
   `throw new ApiError(code, message)` → `asyncHandler` catches →
   `next(error)` → error handler → `res.status(code).json({ success:false, message, errors:[], statusCode: code })`.

2. **Multer failure** (wrong field name, too many files)
   multer calls `next(MulterError)` → controller skipped → error handler's first
   branch → `400`, with a rewritten message when `code === "LIMIT_UNEXPECTED_FIELD"`:
   `Unexpected file field "<field>". Expected "avatar" or "coverImage".`

3. **Anything else** (Mongo duplicate key, cast error, Cloudinary/driver error)
   `statusCode = err.statusCode || 500` → `500` with `err.message` and
   `err.errors || []`.

A successful response never passes through the error handler; `res.json()` ends
the request immediately, so `next()` after it is not reached.

---

## 6. Token / cookie lifecycle in one line each

- Login: tokens created → stored on the user (`refreshToken`) → sent as two
  `httpOnly` cookies **and** in the JSON body.
- Authenticated request: `cookieParser` → `req.cookies.accessToken` → `verifyJwt`
  → `jwt.verify` → `req.user`.
- Expired access token: `verifyJwt` → 401 → frontend calls `/refresh-token` once
  → new cookies → original request replayed (`retried = true`).
- Logout: refresh token removed from the DB, both cookies cleared.

---

## 7. Static/frontend path (same server)

`app.use(express.static("public"))` means the same Express process also serves:

- `/app/index.html`, `/app/app.js`, `/app/styles.css` — the UI in `public/app`
- `/temp/<file>` — anything multer has written and not yet deleted

`public/app/app.js` builds every backend call through one helper:

```js
const res = await fetch(`/api/users${path}`, {
  credentials: "include",
  ...options,
  headers: { ...headers, ...options.headers },
});
```

`credentials: "include"` is what makes the `httpOnly` cookies travel with each
request; the 401 branch (lines 7-10) is what makes `/refresh-token` reachable
from the UI.
