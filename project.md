# project.md — Existing Backend Project (Codebase Understanding Guide)

> Ye guide **sirf is repository ke actual code, files, functions aur libraries** par based hai. Jo files/controllers/models likhe hue hain lekin kisi route se connected nahi hain, unko clearly **"not wired"** mark kiya gaya hai. Koi imaginary feature ya unused technology explain nahi ki gayi.

---

## 0. Quick Facts (Actual Code Se)

| Item | Actual Value |
|---|---|
| Entry point | `src/index.js` |
| Express app | `src/app.js` |
| Module system | ESM (`"type": "module"`) |
| Dev script | `nodemon src/index.js` |
| Start script | `node src/index.js` |
| Default port (fallback) | `8001` |
| Env file | `./src/.env` via `dotenv.config({ path: "./src/.env" })` |
| Database | MongoDB via Mongoose, DB name `krish` (`src/constants.js`) |
| Mounted route prefix | `/api/users` → `src/routes/user_routes.js` |
| Static files | `public/` via `express.static("public")` |
| Auth | JWT access + refresh tokens (httpOnly cookies aur JSON body dono me) |
| File upload | `multer` diskStorage → `public/temp` → Cloudinary → local file delete |
| Live endpoints | 16 (sab `/api/users` ke andar) |
| Unwired files | `vidio_controller.js`, `tweet.js`, `comment.js`, `playlist.js` (empty) |

**Libraries actually used in code:** `express`, `mongoose`, `jsonwebtoken`, `bcrypt`, `cookie-parser`, `cors`, `dotenv`, `multer`, `cloudinary`, Node built-in `fs`, `mongoose-aggregate-paginate-v2` (sirf `Video` aur `Comment` schema par plugin, `aggregatePaginate()` kahin call nahi hota). `hashlib` aur `path` `package.json` me hain lekin code me import nahi hote.

---

## 1. Project Structure

```text
backend-project1/
├── .gitignore                          # .env, .env.*, node_modules/ ignore
├── .prettierignore / .prettierrc       # formatting config
├── .vscode/settings.json
├── .excalidraw
├── aggrigation.md                      # MongoDB aggregation notes
├── ERROR.MD                            # HTTP status code notes
├── readme.md                           # generic boilerplate readme
├── readme01.md                         # detailed integration guide
├── package.json                        # scripts + dependencies
├── package-lock.json
│
├── middlewares/                        # ROOT level par, src/ ke andar nahi
│   ├── authmiddleware.js               # verifyJwt
│   └── multers_middleware.js           # upload (multer diskStorage)
│
├── postman/
│   └── collections/New Collection/New Folder/New Request.request.yaml
│
├── public/                             # express.static("public") se serve hota hai
│   ├── structure.txt                   # "Invalid drive specification" text
│   ├── temp/                           # multer yahan temporary files rakhta hai
│   │   └── (uploaded images)
│   └── app/                            # static frontend
│       ├── index.html
│       ├── app.js                      # /api/users endpoints call karta hai
│       └── styles.css
│
└── src/
    ├── .env                            # git-ignored secrets
    ├── index.js                        # dotenv → connectDB → app.listen
    ├── app.js                          # express app + global middlewares + error handler
    ├── constants.js                    # export const DB_NAME = "krish"
    │
    ├── db/
    │   └── db.js                       # connectDB()
    │
    ├── routes/
    │   └── user_routes.js              # only mounted router (16 endpoints)
    │
    ├── controller/
    │   ├── user_controller.js          # wired to user_routes.js
    │   ├── vidio_controller.js         # written, NOT wired to any route
    │   ├── tweet.js                    # written, NOT wired to any route
    │   ├── comment.js                  # broken + incomplete, NOT wired
    │   └── playlist.js                 # EMPTY file
    │
    ├── model/
    │   ├── usermodel.js                # User
    │   ├── videomodel.js               # Video
    │   ├── tweets.js                   # Tweet
    │   ├── comment.js                  # Comment
    │   ├── like.js                     # Like
    │   ├── playlist.js                 # Playlist
    │   └── subscription.js             # subscription
    │
    └── utils/
        ├── ApiError.js                 # error class
        ├── ApiResponse.js              # success response class
        ├── asyncHandler.js             # async promise wrapper
        └── cloudinary.js               # uploadCloudinary / deleteFromCloudinary / publicId parser
```

### 1.1 Important Files — Responsibility aur Connections

| File | Role | Kise import karta hai | Kaun use karta hai |
|---|---|---|---|
| `src/index.js` | App startup: env load, DB connect, server listen | `dotenv`, `./db/db.js`, `./app.js` | Node process entry (`npm start`/`npm run dev`) |
| `src/app.js` | Express app banata hai, global middlewares, router mount, error handler | `express`, `cors`, `cookie-parser`, `multer` (`MulterError`), `./routes/user_routes.js` | `src/index.js` |
| `src/constants.js` | Sirf `DB_NAME = "krish"` export | none | `src/db/db.js` |
| `src/db/db.js` | MongoDB connection | `mongoose`, `../constants.js` | `src/index.js` |
| `src/routes/user_routes.js` | 16 routes define karta hai | `express` (`Router`), `../controller/user_controller.js`, `../../middlewares/multers_middleware.js`, `../../middlewares/authmiddleware.js` | `src/app.js` (`app.use("/api/users", userRouter)`) |
| `src/controller/user_controller.js` | Saara live business logic (auth, profile, tweets, comments, aggregations) | `ApiError`, `asyncHandler`, `User`, `Tweet`, `Comment`, `cloudinary utils`, `ApiResponse`, `jsonwebtoken`, `mongoose` | `user_routes.js` |
| `middlewares/authmiddleware.js` | `verifyJwt` — token check karke `req.user` set karta hai | `asyncHandler`, `ApiError`, `jsonwebtoken`, `User` | `user_routes.js` (protected routes par) |
| `middlewares/multers_middleware.js` | `upload` multer instance (diskStorage) | `multer` | `user_routes.js` (`/register`, `/avatar`, `/cover-image`) |
| `src/utils/asyncHandler.js` | Controller/middleware ke rejected promise ko `next(error)` tak pahunchata hai | none | Har controller + `verifyJwt` |
| `src/utils/ApiError.js` | Custom error class with `statusCode` | none | Controllers, `verifyJwt` |
| `src/utils/ApiResponse.js` | Success response envelope class | none | Controllers |
| `src/utils/cloudinary.js` | Cloudinary upload/delete helpers | `cloudinary`, `fs` | `user_controller.js`, `vidio_controller.js` (unwired) |
| `src/model/usermodel.js` | User schema + password hash hook + JWT methods | `mongoose`, `jsonwebtoken`, `bcrypt` | `user_controller.js`, `authmiddleware.js` |
| `src/model/tweets.js` | Tweet schema | `mongoose` | `user_controller.js` |
| `src/model/comment.js` | Comment schema | `mongoose`, `mongoose-aggregate-paginate-v2` | `user_controller.js` |
| `src/model/videomodel.js` | Video schema | `mongoose`, `mongoose-aggregate-paginate-v2` | `vidio_controller.js` (unwired); `User.watchHistory` ref string `"Video"` |
| `src/model/like.js` | Like schema | `mongoose` | **Kisi bhi live code me import nahi** |
| `src/model/playlist.js` | Playlist schema | `mongoose` | **Kisi bhi live code me import nahi** |
| `src/model/subscription.js` | subscription schema | `mongoose` | **Direct import nahi**; `getUserChannelProfile` aggregation me collection "subscription" lookup hota hai |
| `src/controller/vidio_controller.js` | Video CRUD functions | `mongoose`, `Video`, `ApiError`, `ApiResponse`, `asyncHandler`, `cloudinary` | **Koi route import nahi karta** |
| `src/controller/tweet.js` | Tweet CRUD functions | `mongoose`, `Tweet`, utils | **Koi route import nahi karta** |
| `src/controller/comment.js` | Adhura video-comment code | broken/duplicate `Comment` import | **Koi route import nahi karta** (import karne par SyntaxError) |
| `src/controller/playlist.js` | Empty | none | none |
| `public/app/*` | Static frontend UI | browser me chalता hai, `fetch("/api/users...")` | Browser through `express.static` |
| `middlewares/` location | Root me hai, isliye route se import `../../middlewares/...` | — | — |

**Complete connection (short me):**

```text
index.js
 ├── dotenv.config("./src/.env")
 ├── connectDB() ── db.js ── constants.js (DB_NAME)
 └── app.listen(PORT)
       └── app.js
             ├── cors, express.json, express.urlencoded, express.static, cookieParser
             ├── /api/users ── user_routes.js
             │                   ├── upload (multer)
             │                   ├── verifyJwt (authmiddleware)
             │                   └── user_controller.js
             │                         ├── User / Tweet / Comment models
             │                         ├── asyncHandler / ApiError / ApiResponse
             │                         └── cloudinary.js
             └── global error handler (4-arg middleware)
```

---

## 2. Existing Backend Implementation

### 2.1 Server Configuration — `src/index.js`

```js
import dotenv from "dotenv";
import connectDB from "./db/db.js";
import { app } from "./app.js";

dotenv.config({ path: "./src/.env" });

const PORT = process.env.PORT || 8001;

connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.log("Error connecting to the database", error);
  });
```

- `dotenv.config` `./src/.env` se environment variables load karta hai.
- `PORT` env se aata hai, warna `8001`.
- Pehle `connectDB()` hota hai; DB connect hone ke **baad** hi `app.listen(PORT)` server start karta hai.
- **ESM execution nuance:** static `import` statements module body se pehle evaluate hote hain, isliye `app.js` (aur uske imports) `dotenv.config` chalne se pehle load ho jaate hain. Jo env values **module load time** par read hoti hain (jaise `app.js` me `cors({ origin: process.env.CORS_ORIGIN || "*" })`) wo `.env` load hone se pehle read ho jaati hain. Jo env values **request/function call time** par read hoti hain (DB URI, JWT secrets, cloudinary keys, PORT) wo `.env` load hone ke baad milti hain.
- `db.js` andar hi error catch karke `process.exit(1)` kar deta hai, isliye connection fail par `.catch` normally tak pahunchna hi nahi hota (process exit ho jaata hai).

### 2.2 Express Application — `src/app.js`

```js
const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN || "*", credentials: true }));
app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: true, limit: "20kb" }));
app.use(express.static("public"));
app.use(cookieParser());
app.use("/api/users", userRouter);
app.use((err, req, res, next) => { /* error JSON */ });
export { app };
```

- `cors` — CORS headers; `origin` env se ya `"*"`; `credentials: true`.
- `express.json` — JSON body parse, max `20kb`.
- `express.urlencoded` — form-urlencoded body parse (`extended: true`), max `20kb`.
- `express.static("public")` — `public/` folder ki files direct serve (`/app/index.html` etc.).
- `cookieParser()` — `req.cookies` populate karta hai (JWT cookies padhne ke liye zaroori).
- `app.use("/api/users", userRouter)` — saare live API routes.
- Last me 4-argument error handler (details Section 3 me).
- Koi 404 catch-all route nahi hai.

### 2.3 Routes

Sirf ek router file hai: `src/routes/user_routes.js`. Ye `Router()` banata hai, 16 routes define karta hai, default export karta hai. Details Section 4 me.

### 2.4 Controllers

- **`src/controller/user_controller.js`** — live; 16 exported functions jo routes me use hote hain:
  `registerUser`, `loginUser`, `logout`, `refreshAceessToken`, `changeCurrentPassword`, `getcurrentUser`, `updateAccountDetails`, `updateUserAvatar`, `updateUserCoverAvatar`, `getUserChannelProfile`, `getWatchHistory`, `createTweet`, `getUserTweets`, `createComment`, `getComment`, `deleteComment`.
  - Private helper: `generateAccessTokenandRefreshToken(userId)` (export nahi hota).
- **`src/controller/vidio_controller.js`** — unwired; functions: `getAllVideos`, `publishAVideo`, `createVideo`, `uploadvidio`, `getVideoById`, `updateVideo`, `deleteVideo`, `togglePublishStatus`.
- **`src/controller/tweet.js`** — unwired; functions: `createTweet`, `getUserTweets`, `updateTweet`, `deleteTweet`.
- **`src/controller/comment.js`** — unwired/broken; functions: `getVideoComments` (body incomplete), `addComment` (response nahi bhejta), `updateComment`/`deleteComment` empty. Upar do baar `Comment` import hai aur ek path `../models/comment.model.js` exist nahi karta — file import hote hi SyntaxError aayega.
- **`src/controller/playlist.js`** — empty (0 lines).

### 2.5 Middleware

Live middlewares: `cors`, `express.json`, `express.urlencoded`, `express.static`, `cookieParser`, `upload` (multer), `verifyJwt`, `asyncHandler` (wrapper), global error handler. Section 3 me har ek detail me.

### 2.6 Database Connection

`src/db/db.js` — `mongoose.connect(process.env.MONGODB_URI, { dbName: DB_NAME })`; URI missing ho to error throw → catch → log → `process.exit(1)`. Success par `MongoDB connected: <host>` log.

### 2.7 Models and Schemas

7 model files: `User`, `Video`, `Tweet`, `Comment`, `Like`, `Playlist`, `subscription`. Details Section 6 me.

### 2.8 Utilities / Helpers

- `asyncHandler(requestHandler)` — promise wrapper, errors `next(error)` ko forward.
- `ApiError(statusCode, message, errors, stack)` — error object shape.
- `ApiResponse(statusCode, data, message)` — success object shape.
- `cloudinary.js` — `configureCloudinary` (private), `getPublicIdFromCloudinaryUrl`, `deleteFromCloudinary`, `uploadCloudinary`.

### 2.9 Environment Variables (Only Keys Used)

`src/.env` me maujood keys (values secret hain, yahan nahi likhi):

| Key | Kahan use hota hai |
|---|---|
| `PORT` | `src/index.js` (fallback `8001`) |
| `MONGODB_URI` | `src/db/db.js` |
| `CORS_ORIGIN` | `src/app.js` (fallback `"*"`) |
| `ACCESS_TOKEN_SECRET` | `usermodel.js` `generateAccessToken`, `authmiddleware.js` `jwt.verify` |
| `ACCESS_TOKEN_EXPIRY` | `usermodel.js` `generateAccessToken` (`expiresIn`) |
| `REFRESH_TOKEN_SECRET` | `usermodel.js` `generateRefreshToken`, `user_controller.js` refresh verify |
| `REFRESH_TOKEN_EXPIRY` | `usermodel.js` `generateRefreshToken` (`expiresIn`) |
| `CLOUDINARY_CLOUD_NAME` | `cloudinary.js` |
| `CLOUDINARY_API_KEY` | `cloudinary.js` |
| `CLOUDINARY_API_SECRET` | `cloudinary.js` |

Extra notes:
- `DB_NAME` env se nahi, `src/constants.js` se `"krish"` hard-coded.
- `process.env.NODE_ENV` code me use hota hai (`secure: process.env.NODE_ENV === "production"`) lekin `.env` keys list me nahi hai; jab set nahi hota to `secure` `false` rehta hai.

---

## 3. Middleware — Detailed Explanation

### 3.0 `req`, `res`, `next` kya hain?

- `req` (request): incoming HTTP request ka object. Isme `req.body`, `req.params`, `req.query`, `req.cookies`, `req.headers`, `req.file`/`req.files` (multer ke baad), aur custom properties jaise `req.user` (verifyJwt ke baad) milte hain.
- `res` (response): response bhejne ka object. `res.status(...)`, `res.json(...)`, `res.cookie(...)`, `res.clearCookie(...)`.
- `next`: function jo request ko **agli middleware ya route handler** tak pass karta hai. `next()` bina argument = normal next step. `next(err)` = error mode, seedha error-handling middleware (4 args wala) par jump.

Rule: agar middleware ne response bhej diya (`res.json`, `res.send`, etc.) aur `next()` call nahi kiya, to chain wahin ruk jaati hai — aage ka handler nahi chalega. Agar `next()` call kiya to next middleware/controller chalega. Agar `next(err)` call hua to normal handlers skip honge aur error handler chalega.

---

### 3.1 `cors`

**Code (`src/app.js`):**

```js
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "*",
    credentials: true,
  })
);
```

1. **Purpose:** Browser ko cross-origin requests ki permission dena (CORS headers set karna).
2. **Why used:** Frontend (alag origin se) API call kar sake aur cookies (`credentials: true`) bhej sake.
3. **How it works:** Har request par `Access-Control-*` response headers lagata hai. `origin` env se ya `"*"`. Preflight `OPTIONS` request ko khud handle karke response end kar deta hai.
4. **Registered at:** `src/app.js`, sabse pehla `app.use`.
5. **Kaunse routes par:** Saare routes par (global).
6. **req/res/next:** `req` se origin header padhta hai, `res` par CORS headers lagata hai, phir normal request me `next()` call karta hai; `OPTIONS` preflight me response bhej kar khatam kar deta hai.
7. **next() ke baad:** Request agle global middleware (`express.json`) par jaati hai.
8. **Agar response bhej diya:** `OPTIONS` preflight yahin khatam, controller nahi chalta.
9. **Communication:** CORS headers response me add karke aage badhata hai.

---

### 3.2 `express.json({ limit: "20kb" })`

```js
app.use(express.json({ limit: "20kb" }));
```

1. **Purpose:** Request ke JSON body ko parse karke `req.body` me object bana dena.
2. **Why used:** `POST /login`, `PATCH /update-account`, tweets, comments etc. JSON bhejte hain.
3. **How it works:** `Content-Type: application/json` ho to body read karta hai, max 20kb; zyada bada ho to error. Parse success par `req.body` set karta hai.
4. **Registered at:** `src/app.js`, `cors` ke baad.
5. **Routes:** Saare JSON body wale routes.
6. **req/res/next:** `req.body` populate karta hai; `res` use nahi karta; success par `next()`.
7. **next() ke baad:** `express.urlencoded` middleware.
8. **Response bheja?** Normally nahi; invalid/oversize JSON par error `next(err)` ke through error handler ko jaata hai.
9. **Communication:** Parsed body `req.body` me rakh kar aage controller tak pahunchata hai.

---

### 3.3 `express.urlencoded({ extended: true, limit: "20kb" })`

```js
app.use(express.urlencoded({ extended: true, limit: "20kb" }));
```

1. **Purpose:** `application/x-www-form-urlencoded` body parse karke `req.body` me daalna.
2. **Why used:** Normal HTML form submissions ke liye; `extended: true` nested objects allow karta hai.
3. **How it works:** URL-encoded body padhta hai (max 20kb), `req.body` set karta hai.
4. **Registered at:** `src/app.js`.
5. **Routes:** Global.
6. **req/res/next:** `req.body` set; success par `next()`.
7. **next() ke baad:** `express.static`.
8. **Response bheja?** Nahi; error par `next(err)`.
9. **Communication:** Body ko aage available karata hai. (Multipart/form-data ko ye parse nahi karta — wo multer karta hai.)

---

### 3.4 `express.static("public")`

```js
app.use(express.static("public"));
```

1. **Purpose:** `public/` folder ki static files (HTML, CSS, JS, images) directly serve karna.
2. **Why used:** Existing frontend `public/app/index.html`, `app.js`, `styles.css` aur `public/temp` files ko accessible banane ke liye.
3. **How it works:** Request URL path ko `public/` folder se match karta hai (jaise `/app/index.html` → `public/app/index.html`).
4. **Registered at:** `src/app.js`.
5. **Routes:** Koi bhi URL jo static file se match kare, e.g. `GET /app/`.
6. **req/res/next:** File milne par `res` se file bhej deta hai (response end). File na mile to `next()`.
7. **next() ke baad:** Agar file nahi mili to `cookieParser` → router → (na mile to Express default 404).
8. **Response bheja?** Haan, static file milne par response yahin complete, aage nahi jaata.
9. **Communication:** Direct file response.

---

### 3.5 `cookieParser()`

```js
app.use(cookieParser());
```

1. **Purpose:** Request ke `Cookie` header ko parse karke `req.cookies` object me daalna.
2. **Why used:** `verifyJwt` ko `req.cookies.accessToken` chahiye; `refreshAceessToken` ko `req.cookies.refreshToken` chahiye.
3. **How it works:** Cookie header parse karta hai; koi secret pass nahi kiya gaya (signed cookies use nahi ho rahe).
4. **Registered at:** `src/app.js`.
5. **Routes:** Global; especially protected routes aur `/refresh-token`, `/logout`.
6. **req/res/next:** `req.cookies` set karta hai; `next()`.
7. **next() ke baad:** `/api/users` router.
8. **Response bheja?** Nahi.
9. **Communication:** `req.cookies` ke through auth middleware tak token pahunchata hai.

---

### 3.6 `upload` (Multer middleware) — `middlewares/multers_middleware.js`

**Full code:**

```js
import multer from "multer";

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

Line-by-line (Hinglish):

- `import multer from "multer";` → multer library import. Ye `multipart/form-data` (file upload) handle karti hai.
- `multer.diskStorage({...})` → disk storage config; file server ki disk par save hogi (memoryStorage use nahi hota).
- `destination: function (req, file, cb) { cb(null, "./public/temp"); }` → `cb` callback hai; `null` = koi error nahi, dusra argument folder path `./public/temp`. Har uploaded file yahan save hoti hai.
- `filename: function (req, file, cb) { ... }` → saved file ka naam decide karta hai.
  - `uniqueSuffix = ${Date.now()}-${Math.round(Math.random() * 1e9)}` → timestamp + random number se unique suffix; do uploads ka naam clash na kare.
  - `cb(null, `${uniqueSuffix}-${file.originalname}`)` → error null; final filename = unique prefix + original filename.
- `export const upload = multer({ storage });` → configured multer instance export; routes isme `.fields()` / `.single()` call karte hain.
- Comments me multer limits aur memoryStorage vs diskStorage ke notes hain, lekin code me sirf `diskStorage` use hua hai aur koi `limits` config nahi hai.

1. **Purpose:** Multipart form se text fields + files parse karna; files ko `public/temp` me save karna.
2. **Why used:** Register me avatar/coverImage, profile update me avatar/coverImage upload hota hai.
3. **How it works:** `upload.fields([...])` multiple named file fields parse karta hai; `upload.single("avatar")` ek file `req.file` me deta hai. Text fields `req.body` me aate hain.
4. **Registered at:** Route level (`user_routes.js`), app-level nahi:
   - `router.route("/register").post(upload.fields([{name:"avatar",maxCount:4},{name:"coverImage",maxCount:1}]), registerUser)`
   - `router.route("/avatar").patch(verifyJwt, upload.single("avatar"), updateUserAvatar)`
   - `router.route("/cover-image").patch(verifyJwt, upload.single("coverImage"), updateUserCoverAvatar)`
5. **Routes:** `/register`, `/avatar`, `/cover-image`.
6. **req/res/next:** `req.body` (text fields), `req.files` (`fields()` me object of arrays), `req.file` (`single()` me single file) populate karta hai. Success par `next()`.
7. **next() ke baad:** Controller (`registerUser` / `updateUserAvatar` / `updateUserCoverAvatar`) chalta hai.
8. **Response bheja?** Nahi; Multer error hone par `next(err)` karta hai (jaise wrong field name → `MulterError` → global error handler 400 JSON deta hai). File `public/temp` me save hoti hai, controller usse Cloudinary bhejta hai aur local file delete hoti hai (`cloudinary.js`).
9. **Communication:** `req.files`/`req.file`/`req.body` ke through controller ko data deta hai.

⚠️ Actual naming detail: `/register` me `maxCount: 4` avatar ke liye hai lekin controller sirf `req.files?.avatar?.[0]` use karta hai.

---

### 3.7 `verifyJwt` — `middlewares/authmiddleware.js`

**Full code:**

```js
import { asyncHandler } from "../src/utils/asyncHandler.js";
import { ApiError } from "../src/utils/ApiError.js";
import jwt from "jsonwebtoken";
import { User } from "../src/model/usermodel.js";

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

Line-by-line (Hinglish):

- Imports: `asyncHandler`, `ApiError`, `jsonwebtoken`, `User` model.
- `export const verifyJwt = asyncHandler(async (req, res, next) => {` → ek Express middleware bana raha hai jo `asyncHandler` me wrapped hai. Route me `verifyJwt` pass hota hai, Express use `(req, res, next)` ke saath call karta hai.
- `const token = req.cookies?.accessToken || req.header("Authorization")?.replace(/^Bearer\s+/i, "");`
  - Pehle httpOnly cookie `accessToken` try karta hai.
  - Cookie na ho to `Authorization` header leta hai aur `Bearer ` prefix (case-insensitive) hata deta hai. `?.` optional chaining hai (na ho to undefined).
- `if (!token) { throw new ApiError(401, "unauthorised request "); }` → token missing = 401 error throw.
- `const decodeToken = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);` → token ko secret se verify + decode karta hai. Invalid/expired par `jwt.verify` error throw karta hai. Payload me `_id`, `email`, `username` hote hain (signing model me).
- `const user = await User.findById(decodeToken?._id).select("-password -refreshToken");` → token ke `_id` se DB se user nikalta hai; `select` me minus lagane se `password` aur `refreshToken` fields response/user object me nahi aate.
- `if (!user) { throw new ApiError(401, "invalid access token "); }` → token valid ho lekin user DB me na mile to 401.
- `req.user = user;` → user document request object par attach karta hai, taaki controller `req.user._id` use kar sake.
- `next();` → request ko agle middleware ya controller tak pass karta hai. Yahi crucial step hai — `next()` ke bina request hang ho jaati.
- `} catch (error) { throw new ApiError(401, error?.message || "invalid access token"); }` → try ke andar ka koi bhi error (missing token, JWT verify error, DB error) catch hokar `ApiError(401)` me convert hota hai; phir `asyncHandler` ise `next(error)` se error handler tak bhejta hai.

1. **Purpose:** Protected routes par user authenticate karna.
2. **Why used:** Login ke baad hi tweets, comments, profile update, logout etc. allowed hain.
3. **How it works:** Token cookie/header se nikalta hai, verify karta hai, user DB se laata hai, `req.user` set karta hai, `next()`.
4. **Registered at:** Route level, `user_routes.js` me 13 routes par (details Section 4).
5. **Kaunse routes:** `/logout`, `/change-password`, `/current-user`, `/update-account`, `/avatar`, `/cover-image`, `/create-tweets`, `/tweets`, `/c/:username`, `/watch-history`, `/comment-message` (POST & GET), `/comment-message/:commentId` (DELETE). `/register`, `/login`, `/refresh-token` par nahi.
6. **req/res/next:** `req` se cookies/header/`Authorization`; `req.user` set karta hai; `res` se response nahi bhejta; success par `next()`.
7. **next() ke baad:** Us route ka controller chalta hai, jise `req.user` mil jaata hai.
8. **Agar error aaya (token missing/invalid):** `throw new ApiError(401, ...)` → `asyncHandler` → `.catch(error => next(error))` → global error handler → `401` JSON `{ success:false, message, errors:[], statusCode:401 }`. Request controller tak nahi pahunchti.
9. **Communication:** `req.user` ke through controller ko authenticated user deta hai; errors `next(error)` ke through error handler tak.

---

### 3.8 `asyncHandler` — `src/utils/asyncHandler.js`

**Code:**

```js
const asyncHandler = (requestHandler) => {
  return (req, res, next) => {
    Promise.resolve(requestHandler(req, res, next)).catch((error) =>
      next(error)
    );
  };
};

export { asyncHandler };
```

Line-by-line:

- `const asyncHandler = (requestHandler) => {` → ek higher-order function jo ek handler leta hai aur naya handler return karta hai.
- `return (req, res, next) => {` → Express-compatible wrapper `(req, res, next)`.
- `Promise.resolve(requestHandler(req, res, next))` → original async handler call karta hai; agar async function hai to promise return karega; sync value bhi ho to `Promise.resolve` usse promise bana deta hai.
- `.catch((error) => next(error));` → agar promise reject hua (ya handler ne error throw kiya), to error Express ke `next(error)` ko de deta hai, jisse global error handler chalega. Har controller me `try/catch` likhne ki zaroorat nahi padti.
- `export { asyncHandler };` → import karne ke liye export.

1. **Purpose:** Async controller/middleware ki errors ko central error handler tak pahunchana.
2. **Why used:** Controllers `async` hain aur `throw new ApiError(...)` karte hain; agar ye wrap na ho to rejected promise Express error handler tak nahi jaati.
3. **How it works:** Promise ko resolve karke `.catch` me `next(error)` call karta hai.
4. **Registered at:** Har controller (`asyncHandler(async (req,res)=>...)`) aur `verifyJwt` par apply hota hai; app.js me separately register nahi hota. Isliye ye "middleware wrapper" hai, normal route middleware ki tarah `app.use` nahi hota.
5. **Routes:** Saare, kyunki saare controllers isse wrapped hain.
6. **req/res/next:** Original handler ko `(req, res, next)` pass karta hai; success par handler khud response bhejta hai.
7. **next() ke baad:** Error case me global error handling middleware (4 args) chalta hai.
8. **Handler ne response bheja to:** Wrapper kuch nahi karta; response complete ho jaati hai.
9. **Communication:** `next(error)` ke through error ko `src/app.js` ke error handler se connect karta hai.

⚠️ Note: `Promise.resolve(requestHandler(...))` me agar handler **synchronously** throw kare to throw `Promise.resolve` tak jaane se pehle hi bahar nikal sakta hai; is project ke controllers async functions hain, isliye wo rejected promise return karte hain jo `.catch` me pakdi jaati hai.

---

### 3.9 Global Error Handler — `src/app.js`

**Code:**

```js
app.use((err, req, res, next) => {
  if (err instanceof MulterError) {
    const message =
      err.code === "LIMIT_UNEXPECTED_FIELD"
        ? `Unexpected file field "${err.field}". Expected "avatar" or "coverImage".`
        : err.message;
    return res.status(400).json({
      success: false,
      message,
      errors: [],
      statusCode: 400,
    });
  }

  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    success: false,
    message: err.message || "Internal Server Error",
    errors: err.errors || [],
    statusCode,
  });
});
```

Line-by-line:

- `app.use((err, req, res, next) => {` → 4 parameters (`err, req, res, next`) wala middleware; Express sirf error handler ke roop me pehchanta hai jab 4 args ho. Isliye ye route ke baad register hota hai.
- `if (err instanceof MulterError)` → agar error multer ki hai (file upload parsing error).
  - `err.code === "LIMIT_UNEXPECTED_FIELD"` → galat file field name bheja gaya.
  - Message me `err.field` daal kar batata hai ki expected fields `"avatar"` ya `"coverImage"` hain.
  - Warna `err.message` use hota hai.
  - `return res.status(400).json({ ... })` → 400 error JSON bhej kar return (aage na jaye).
- `const statusCode = err.statusCode || 500;` → `ApiError` me statusCode hota hai; normal JS/Mongoose error me nahi hota to 500.
- `res.status(statusCode).json({ success:false, message: err.message || "Internal Server Error", errors: err.errors || [], statusCode })` → standard error shape.
- `next` yahan use nahi hota; response bhej kar handler end.

1. **Purpose:** App ke sabhi errors ka single JSON response.
2. **Why used:** Consistent error format `{ success:false, message, errors, statusCode }`.
3. **How it works:** `asyncHandler`/multer/express middleware se `next(err)` aata hai; MulterError ko 400 me convert karta hai; baaki errors ko `err.statusCode || 500` se.
4. **Registered at:** `src/app.js` me sab routes ke baad, last me.
5. **Routes:** Saare errors.
6. **req/res/next:** Error object `err`; `req` unused yahan; `res` JSON bhejta hai; `next` unused.
7. **next() ke baad:** Yahan `next()` call nahi hota — response bhej kar chain end.
8. **Agar response bheja:** Request end; client ko JSON milta hai.
9. **Communication:** Error objects ko `next(err)` ke through receive karta hai.

---

## 4. Routes and Controllers

Base URL: `http://localhost:<PORT>/api/users` (PORT `src/.env` se, fallback `8001`).
Response format (success): `new ApiResponse(statusCode, data, message)` → `{ statusCode, data, message, success: statusCode < 400 }`.
Error format (global handler): `{ success: false, message, errors, statusCode }`.

### 4.1 Live Endpoint Table (Actual `user_routes.js`)

| # | Method | Endpoint (prefix `/api/users`) | Middleware | Controller |
|---|---|---|---|---|
| 1 | POST | `/register` | `upload.fields([avatar max 4, coverImage max 1])` | `registerUser` |
| 2 | POST | `/login` | none | `loginUser` |
| 3 | POST | `/logout` | `verifyJwt` | `logout` |
| 4 | POST | `/refresh-token` | none | `refreshAceessToken` |
| 5 | POST | `/change-password` | `verifyJwt` | `changeCurrentPassword` |
| 6 | GET | `/current-user` | `verifyJwt` | `getcurrentUser` |
| 7 | PATCH | `/update-account` | `verifyJwt` | `updateAccountDetails` |
| 8 | PATCH | `/avatar` | `verifyJwt`, `upload.single("avatar")` | `updateUserAvatar` |
| 9 | PATCH | `/cover-image` | `verifyJwt`, `upload.single("coverImage")` | `updateUserCoverAvatar` |
| 10 | POST | `/create-tweets` | `verifyJwt` | `createTweet` |
| 11 | GET | `/tweets` | `verifyJwt` | `getUserTweets` |
| 12 | GET | `/c/:username` | `verifyJwt` | `getUserChannelProfile` |
| 13 | GET | `/watch-history` | `verifyJwt` | `getWatchHistory` |
| 14 | POST | `/comment-message` | `verifyJwt` | `createComment` |
| 15 | GET | `/comment-message` | `verifyJwt` | `getComment` |
| 16 | DELETE | `/comment-message/:commentId` | `verifyJwt` | `deleteComment` |

### 4.2 Endpoint-by-Endpoint Details

#### 1) POST `/api/users/register`
- **Route file:** `src/routes/user_routes.js` (lines 25–37)
- **Middleware:** `upload.fields([{ name:"avatar", maxCount:4 }, { name:"coverImage", maxCount:1 }])`
- **Controller:** `registerUser` (`user_controller.js`)
- **Request:** `multipart/form-data`; text fields `fullname`, `username`, `email`, `password` (required); file `avatar` (required, first file used); file `coverImage` (optional).
- **Controller behavior:** `req.body` ke keys aur string values trim; required fields check; avatar file check; `uploadCloudinary(avatarFile.path)`; agar coverImage file hai to `uploadCloudinary`; `User.create({ fullname, username: username.toLowerCase(), email: email.toLowerCase(), password, avatar: avatarUpload.url, coverImage: coverImageUpload?.url || "" })`; `User.findById(user._id).select("-password -refreshToken")`.
- **DB:** `User.create` (insert), `User.findById` (select). `pre("save")` hook password ko bcrypt se hash karta hai.
- **Response 201:** `{ statusCode:201, data: createdUser, message:"User registered successfully", success:true }`
- **Errors:** 400 `"All fields are required"`, 400 `"Avatar file is required"`, 400 `"Avatar upload failed"`, 400 `"Cover image upload failed"`, 500 `"Something went wrong while creating user"`. Duplicate key/DB errors global handler se 500 (err.statusCode na hone par). Multer wrong field → global handler 400.

#### 2) POST `/api/users/login`
- **Middleware:** none
- **Request:** JSON `{ username, password }` ya `{ email, password }`.
- **Controller:** `loginUser`
- **Behavior:** check ki `(username ya email) aur password` maujood hai; `User.findOne({ $or: [{ username }, { email }] })`; `user.isPasswordCorrect(password)` (bcrypt compare); `generateAccessTokenandRefreshToken(user._id)`; `User.findById(user._id).select("-password -refreshToken")`; cookies `accessToken`, `refreshToken` set (`httpOnly:true`, `secure: process.env.NODE_ENV === "production"`).
- **DB:** `findOne`, `findById`, token helper me `findById` + `user.save({ validateBeforeSave:false })` refreshToken save.
- **Response 200:** `data: { user: loggedInUser, accesstoken, refreshToken }`, message `"User logged in successfully"` (note body key `accesstoken` lowercase, cookie `accessToken` camelCase).
- **Errors:** 400 `"Username or email and password are required"`, 404 `"User does not exist"`, 401 `"Password is incorrect"`.

#### 3) POST `/api/users/logout`
- **Middleware:** `verifyJwt`
- **Request:** koi body nahi; valid token cookie/header se.
- **Controller:** `logout`
- **Behavior:** `User.findByIdAndUpdate(req.user._id, { $unset: { refreshToken: 1 } }, { new:true })`; `res.clearCookie("accessToken", options)`, `clearCookie("refreshToken", options)`.
- **Response 200:** `data: {}`, message `"User logged out"`.

#### 4) POST `/api/users/refresh-token`
- **Middleware:** none
- **Request:** cookie `refreshToken` ya JSON body `{ refreshToken }`.
- **Controller:** `refreshAceessToken`
- **Behavior:** token nikalta hai (cookie pehle, warna body); `jwt.verify(incomingRefreshToken, process.env.REFRESH_TOKEN_SECRET)`; `User.findById(decodedToken?._id)`; `incomingRefreshToken !== user?.refreshToken` check; naya pair `generateAccessTokenandRefreshToken(user._id)` se; cookies set karke response.
- **Response 200:** `data: { accesstoken, refreshToken }`, message `"Access token refreshed successfully"`.
- **Errors:** 401 `"Unauthorized request"`, 401 JWT message / `"Invalid refresh token"`, 401 `"Invalid refresh token"` (user nahi mila), 401 `"Refresh token is expired"` (DB token mismatch).

#### 5) POST `/api/users/change-password`
- **Middleware:** `verifyJwt`
- **Request:** JSON `{ oldPassword, newPassword }`.
- **Controller:** `changeCurrentPassword`
- **Behavior:** dono required; `User.findById(req.user?._id)`; `user.isPasswordCorrect(oldPassword)`; `user.password = newPassword; await user.save({ validateBeforeSave:false })` — save par `pre("save")` hook password modified dekh kar naya password hash karta hai.
- **Response 200:** `data: {}`, message `"Password changed successfully"`.
- **Errors:** 400 missing field, 401 `"Password is incorrect"`.

#### 6) GET `/api/users/current-user`
- **Middleware:** `verifyJwt` (sets `req.user` without password/refreshToken)
- **Controller:** `getcurrentUser`
- **Behavior:** koi DB call nahi; seedha `req.user` return.
- **Response 200:** `data: req.user`, message `"Current user fetched successfully"`.

#### 7) PATCH `/api/users/update-account`
- **Middleware:** `verifyJwt`
- **Request:** JSON `{ fullname, email }` (dono required).
- **Controller:** `updateAccountDetails`
- **DB:** `User.findByIdAndUpdate(req.user?._id, { $set: { fullname, email } }, { new:true }).select("-password -refreshToken")`.
- **Response 200:** updated user, message `"Account details updated successfully"`.
- **Errors:** 400 `"Fullname and email are required"`, 404 `"User not found"`.

#### 8) PATCH `/api/users/avatar`
- **Middleware:** `verifyJwt`, `upload.single("avatar")`
- **Request:** `multipart/form-data`, file field `avatar`.
- **Controller:** `updateUserAvatar`
- **Behavior:** file path `req.file?.path || req.files?.avatar?.[0]?.path`; `User.findById(req.user._id).select("avatar")`; purana avatar ho to `deleteFromCloudinary(user.avatar)`; naya `uploadCloudinary(path)`; `findByIdAndUpdate` `$set: { avatar: avatarUpload.url }` with `new:true`, select minus password/refreshToken.
- **Response 200:** updated user, message `"Avatar updated successfully"`.
- **Errors:** 400 `"New avatar file is missing"`, 404 `"User not found"`, 400 `"Error uploading the avatar"`.

#### 9) PATCH `/api/users/cover-image`
- **Middleware:** `verifyJwt`, `upload.single("coverImage")`
- **Request:** `multipart/form-data`, file field `coverImage`.
- **Controller:** `updateUserCoverAvatar`
- **Behavior:** path `req.file?.path || req.files?.avatar?.[0]?.path || req.files?.coverImage?.[0]?.path`; `User.findById(...).select("coverImage")`; purana cover ho to delete; naya upload; `$set: { coverImage: coverImage.url }`.
- **Response 200:** updated user, message `"Cover image updated successfully"`.
- **Errors:** 400 `"Cover avatar file is missing"`, 404 `"User not found"`, 400 `"Error uploading the cover image"`.

#### 10) POST `/api/users/create-tweets`
- **Middleware:** `verifyJwt`
- **Request:** JSON `{ content }`.
- **Controller:** `createTweet` (in `user_controller.js`, not `controller/tweet.js`)
- **DB:** `Tweet.create({ content, owner: req.user._id })`.
- **Response 201:** tweet document, message `"Tweet created successfully"`.
- **Errors:** 400 `"Tweet content is required"`.

#### 11) GET `/api/users/tweets`
- **Middleware:** `verifyJwt`
- **Request:** koi param/body nahi.
- **Controller:** `getUserTweets`
- **DB:** `Tweet.find({ owner: req.user._id }).populate("owner", "username fullname avatar").sort({ createdAt: -1 })`.
- **Response 200:** array of tweets (newest first), message `"Tweets fetched successfully"`.
- Note: ye only logged-in user ke tweets deta hai; kisi aur user ke tweets ka live route nahi hai.

#### 12) GET `/api/users/c/:username`
- **Middleware:** `verifyJwt`
- **Request:** URL param `username`.
- **Controller:** `getUserChannelProfile`
- **DB:** `User.aggregate([...])` — `$match { username: username.toLowerCase() }`, do `$lookup` `from: "subscription"` (`subscribers`, `subscribersTo`), `$addFields` counts + `isSubscribed`, `$project`.
- **Response 200 (intended):** `channel[0]` with `username`, `fullname`, `email`, `avatar`, `coverImage`, `subscribersCount`, `channelsSubscribeToCount`, `isSubscribed`, message `"Channel profile fetched successfully"`.
- **Actual runtime issue (code as written):** `$project` me `password: 0` ke saath `username: 1` etc. mix hain — MongoDB mixed inclusion/exclusion allow nahi karta, to aggregate error throw karta hai → global error handler 500. Saath hi lookup `from: "subscription"` hai jabki model `mongoose.model("subscription", ...)` ka default collection `subscriptions` hota hai; aur `isSubscribed` me `req.user?._id` direct `$in` me use hua hai.

#### 13) GET `/api/users/watch-history`
- **Middleware:** `verifyJwt`
- **Request:** none.
- **Controller:** `getWatchHistory`
- **DB:** `User.aggregate`: `$match { _id: new mongoose.Types.ObjectId(req.user._id) }`; `$lookup from:"videos"` on `watchHistory` → `_id`, nested `$lookup from:"users"` on `owner` → `_id` projecting `fullname username avatar`, `$unwind "$owner"`; `$project { _id:0, watchHistory:1 }`.
- **Response 200:** `data: user[0]?.watchHistory || []`, message `"Watch history fetched successfully"`.
- Note: Code me kahin bhi `watchHistory` array me write nahi hota, isliye practically empty array return hota hai jab tak DB me manually data na ho.

#### 14) POST `/api/users/comment-message`
- **Middleware:** `verifyJwt`
- **Request:** JSON `{ content, tweetId }` (dono required; content trim check).
- **Controller:** `createComment`
- **DB:** `Comment.create({ content, owner: req.user._id, tweet: tweetId })`, phir `Comment.findById(createdComment._id).populate("owner", "username fullname avatar")`.
- **Response 201:** populated comment, message `"Comment created successfully"`.
- **Errors:** 400 `"Comment content is required"`, 400 `"Tweet id is required"`. (Tweet exist karta hai ya nahi, ye check nahi hota; schema me `tweet` required hai.)

#### 15) GET `/api/users/comment-message?tweetId=<id>`
- **Middleware:** `verifyJwt`
- **Request:** query param `tweetId` required.
- **Controller:** `getComment`
- **DB:** `Comment.find({ tweet: tweetId }).populate("owner", "username fullname avatar").sort({ createdAt: -1 })`.
- **Response 200:** comments array, message `"Comments fetched successfully"`.
- **Errors:** 400 `"Tweet id is required"`.

#### 16) DELETE `/api/users/comment-message/:commentId`
- **Middleware:** `verifyJwt`
- **Request:** URL param `commentId`.
- **Controller:** `deleteComment`
- **DB:** `Comment.findById(commentId)`; ownership check `req.user._id.toString() === comment.owner.toString()`; `Comment.findByIdAndDelete(commentId)`.
- **Response 200:** `data: {}`, message `"Comment deleted successfully"`.
- **Errors:** 400 `"Comment id is required"`, 404 `"Comment not found"`, 403 `"You can only delete comments created by you"`.

### 4.3 Request Trace Example (Protected `POST /create-tweets`)

```text
Client (cookie accessToken ya Authorization: Bearer ...)
  → Express app
  → cors → express.json → express.urlencoded → express.static → cookieParser
  → Router /api/users → route /create-tweets (POST)
  → verifyJwt (asyncHandler wrapped)
       token = req.cookies.accessToken || Authorization header
       jwt.verify(token, ACCESS_TOKEN_SECRET)
       User.findById(decode._id).select("-password -refreshToken")
       req.user = user
       next()
  → createTweet (asyncHandler wrapped)
       content check
       Tweet.create({ content, owner: req.user._id })
  → res.status(201).json(new ApiResponse(201, tweet, "Tweet created successfully"))
```

Agar koi step fail hua → `throw new ApiError(...)` → `asyncHandler` ka `.catch` → `next(error)` → `src/app.js` error handler → JSON error response.

---

## 5. Complete Request-Response Flow (Mermaid Diagrams)

### 5.1 Server Startup Flow

```mermaid
flowchart TD
    A["npm run dev / npm start"] --> B["node src/index.js"]
    B --> C["Static imports evaluate: dotenv, db.js, app.js"]
    C --> D["dotenv.config({ path: './src/.env' })"]
    D --> E["PORT = process.env.PORT || 8001"]
    E --> F["connectDB()"]
    F --> G{"MONGODB_URI present?"}
    G -- No --> H["throw Error -> catch -> console.log -> process.exit(1)"]
    G -- Yes --> I["mongoose.connect(MONGODB_URI, { dbName: 'krish' })"]
    I --> J["console.log MongoDB connected host"]
    J --> K["app.listen(PORT)"]
    K --> L["Server running log"]
```

### 5.2 Register Flow (`POST /api/users/register`)

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Express app.js
    participant R as user_routes.js
    participant M as Multer upload.fields
    participant CT as registerUser
    participant CL as Cloudinary util
    participant DB as MongoDB (User)

    C->>A: multipart/form-data (fullname, username, email, password, avatar, coverImage?)
    A->>A: cors, json, urlencoded, static, cookieParser
    A->>R: /api/users + /register
    R->>M: upload.fields(avatar, coverImage)
    M->>M: files save in ./public/temp with unique name
    M->>R: req.body, req.files populated, next()
    R->>CT: registerUser(req, res)
    CT->>CT: trim body keys/values + validation
    CT->>CL: uploadCloudinary(avatarFile.path)
    CL->>CL: cloudinary.uploader.upload(resource_type auto)
    CL->>CL: delete local temp file
    CL-->>CT: response.url
    opt coverImage present
        CT->>CL: uploadCloudinary(coverImageFile.path)
        CL-->>CT: response.url
    end
    CT->>DB: User.create({...})
    DB->>DB: pre('save') hash password with bcrypt (10)
    DB-->>CT: created user
    CT->>DB: User.findById(_id).select('-password -refreshToken')
    DB-->>CT: createdUser
    CT-->>C: 201 ApiResponse{statusCode, data, message, success}
```

### 5.3 Login + Cookie Flow (`POST /api/users/login`)

```mermaid
sequenceDiagram
    participant C as Client
    participant R as Router
    participant CT as loginUser
    participant U as User model
    participant H as token helper
    participant DB as MongoDB

    C->>R: POST /api/users/login {username|email, password}
    R->>CT: loginUser
    CT->>DB: User.findOne({$or:[{username},{email}]})
    DB-->>CT: user document
    CT->>U: user.isPasswordCorrect(password)
    U-->>CT: bcrypt.compare result
    CT->>H: generateAccessTokenandRefreshToken(user._id)
    H->>DB: User.findById(userId)
    H->>U: user.generateAccessToken()
    H->>U: user.generateRefreshToken()
    H->>DB: user.refreshToken = refreshToken; user.save({validateBeforeSave:false})
    H-->>CT: {accesstoken, refreshToken}
    CT->>DB: User.findById(_id).select('-password -refreshToken')
    CT-->>C: 200 + Set-Cookie accessToken, refreshToken (httpOnly) + JSON body
```

### 5.4 Protected Request + Error Handling Flow

```mermaid
flowchart TD
    C["Client request"] --> G["Global middlewares: cors, json, urlencoded, static, cookieParser"]
    G --> RT["Router /api/users match"]
    RT --> MW{"Route has verifyJwt?"}
    MW -- Yes --> V["verifyJwt: cookie/header token -> jwt.verify -> User.findById -> req.user -> next()"]
    V -- Error --> AH["asyncHandler catches -> next(error)"]
    V -- Success --> MU{"Route has multer?"}
    MW -- No --> CT["Controller (asyncHandler wrapped)"]
    MU -- Yes --> M["multer parses files -> req.file(s) -> next()"]
    MU -- Error --> EH["Global error handler 4-arg"]
    M --> CT
    CT --> DB["MongoDB via Mongoose"]
    DB --> CT
    CT -- Success --> RES["res.status(...).json(new ApiResponse(...))"]
    CT -- throw ApiError --> AH
    AH --> EH
    EH --> MERR{"err instanceof MulterError?"}
    MERR -- Yes --> E400["400 JSON success:false"]
    MERR -- No --> E500["status err.statusCode || 500 JSON"]
    RES --> CL["Client receives response"]
    E400 --> CL
    E500 --> CL
```

### 5.5 Comment Delete Ownership Flow

```mermaid
flowchart LR
    A["DELETE /api/users/comment-message/:commentId"] --> B["verifyJwt sets req.user"]
    B --> C["deleteComment"]
    C --> D["Comment.findById(commentId)"]
    D -->|"not found"| E["404 Comment not found"]
    D -->|"found"| F{"req.user._id.toString() === comment.owner.toString()?"}
    F -- No --> G["403 You can only delete comments created by you"]
    F -- Yes --> H["Comment.findByIdAndDelete(commentId)"]
    H --> I["200 ApiResponse data {}"]
```

---

## 6. Database Implementation

### 6.1 Connection Setup — `src/db/db.js`

```js
import mongoose from "mongoose";
import { DB_NAME } from "../constants.js";

const connectDB = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is not configured");
    }

    const connection = await mongoose.connect(process.env.MONGODB_URI, {
      dbName: DB_NAME,
    });

    console.log(`MongoDB connected: ${connection.connection.host}`);
  } catch (error) {
    console.log("mongoose connection error ", error);
    process.exit(1);
  }
};
export default connectDB;
```

- `DB_NAME` `"krish"` `src/constants.js` se aata hai; URI `process.env.MONGODB_URI` se.
- URI missing → Error throw → catch → log → `process.exit(1)`.
- `mongoose.connect` global mongoose connection banata hai; saare models isi connection ko use karte hain.
- Success par host log hota hai; `src/index.js` tabhi `app.listen` karta hai.
- `src/index.js` ka `.catch` practically tabhi chalega jab `connectDB` reject kare, lekin `db.js` andar hi sab catch karke exit kar deta hai.

### 6.2 Models & Schemas (Actual Fields)

Har model me `timestamps: true` hai (except check: saare 7 me hai) → `createdAt` aur `updatedAt` automatic.

#### User — `src/model/usermodel.js` → model name `"User"`, collection `"users"`

| Field | Type | Rules / Default |
|---|---|---|
| `username` | String | required, unique, trim, index |
| `email` | String | required, unique, trim, index |
| `fullname` | String | required, trim, index |
| `avatar` | String | required (Cloudinary URL) |
| `coverImage` | String | optional |
| `watchHistory` | `[ObjectId → "Video"]` | array, default `[]` |
| `password` | String | required; save se pehle bcrypt hash |
| `refreshToken` | String | optional; current refresh token store hota hai |

**Hooks / Methods:**

```js
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.isPasswordCorrect = async function (password) {
  return await bcrypt.compare(password, this.password);
};

userSchema.methods.generateAccessToken = function () {
  return jwt.sign(
    { _id: this._id, email: this.email, username: this.username },
    process.env.ACCESS_TOKEN_SECRET,
    { expiresIn: process.env.ACCESS_TOKEN_EXPIRY }
  );
};

userSchema.methods.generateRefreshToken = function () {
  return jwt.sign(
    { _id: this._id },
    process.env.REFRESH_TOKEN_SECRET,
    { expiresIn: process.env.REFRESH_TOKEN_EXPIRY }
  );
};
```

- `pre("save")`: sirf tab hash karta hai jab `password` modified ho. Async function me `next` parameter nahi liya (promise-based mongoose middleware). `bcrypt.hash(this.password, 10)` → 10 salt rounds. Isliye user create aur password change par password plain save nahi hota; save ke baad DB me hash jaata hai.
- `isPasswordCorrect`: plain password ko hash se compare karta hai.
- `generateAccessToken`: payload `{_id, email, username}`, secret `ACCESS_TOKEN_SECRET`, expiry env se.
- `generateRefreshToken`: payload `{_id}`, secret `REFRESH_TOKEN_SECRET`, expiry env se.

#### Video — `src/model/videomodel.js` → model `"Video"`, collection `"videos"`

| Field | Type | Rules / Default |
|---|---|---|
| `videoFile` | String | required |
| `thumbnail` | String | default `""` |
| `title` | String | required |
| `description` | String | required |
| `duration` | Number | required |
| `views` | Number | default `0` |
| `isPublished` | Boolean | default `true` |
| `owner` | ObjectId → `"User"` | |

- `videoSchema.plugin(mongooseAggregatePaginate)` — plugin registered, lekin code me `aggregatePaginate()` kahin call nahi hota.
- `Video` ko sirf `vidio_controller.js` import karta hai, jo khud kisi route se wired nahi hai. `User.watchHistory` me ref string `"Video"` hai aur aggregation direct collection `"videos"` lookup karta hai.

#### Tweet — `src/model/tweets.js` → model `"Tweet"`, collection `"tweets"`

| Field | Type | Rules |
|---|---|---|
| `owner` | ObjectId → `"User"` | optional (schema me required nahi) |
| `content` | String | required, trim |

#### Comment — `src/model/comment.js` → model `"Comment"`, collection `"comments"`

| Field | Type | Rules / Default |
|---|---|---|
| `owner` | ObjectId → `"User"` | required |
| `tweet` | ObjectId → `"Tweet"` | **required** |
| `content` | String | required, trim |
| `video` | ObjectId → `"Video"` | optional |
| `mediaType` | String | enum `image`/`video`/`gif`, default `"image"` |
| `mediaUrl` | String | default `""` |

- `commentSchema.plugin(mongooseAggregatePaginate)` — plugin lagaya hai, `aggregatePaginate()` call nahi hota.
- `tweet` required hone ki wajah se video-only comment create karna is schema se validation fail karega (aur `src/controller/comment.js` me `tweet` pass bhi nahi hota, wo file waise bhi broken hai).

#### Like — `src/model/like.js` → model `"Like"`, collection `"likes"`

| Field | Type | Rules |
|---|---|---|
| `video` | ObjectId → `"Video"` | optional |
| `comment` | ObjectId → `"Comment"` | optional |
| `tweet` | ObjectId → `"Tweet"` | optional |
| `likedBy` | ObjectId → `"User"` | required |

- Polymorphic structure (video/comment/tweet me se jo set karo), lekin **koi controller/route ise use nahi karta**.

#### Playlist — `src/model/playlist.js` → model `"Playlist"`, collection `"playlists"`

| Field | Type | Rules |
|---|---|---|
| `owner` | ObjectId → `"User"` | required |
| `video` | `[ObjectId → "Video"]` | array (field name singular `video`) |
| `name` | String | required, trim |
| `description` | String | required, trim |

- **Koi controller logic nahi** (`src/controller/playlist.js` empty), koi route nahi.

#### subscription — `src/model/subscription.js` → model `"subscription"`, collection `"subscriptions"`

| Field | Type | Meaning |
|---|---|---|
| `subscriber` | ObjectId → `"User"` | subscriber |
| `channel` | ObjectId → `"User"` | jise subscribe kiya |

- Model file ka variable lowercase `subscription` hai; `mongoose.model("subscription", schema)` ka default collection name `subscriptions` banata hai.
- Koi subscribe/unsubscribe controller ya route nahi hai; sirf `getUserChannelProfile` aggregation is collection ko lookup karta hai (galat naam `"subscription"` se).

### 6.3 Relationships (Jo Actually Implemented Hain)

- Ye relational DB style foreign keys nahi hain; Mongoose **reference** (`ObjectId` + `ref`) use hua hai.
- `User.watchHistory` → `Video` refs array.
- `Video.owner`, `Tweet.owner`, `Comment.owner` → `User`.
- `Comment.tweet` → `Tweet`; `Comment.video` → `Video` (optional field).
- `Like.video`/`comment`/`tweet` → respective models; `Like.likedBy` → `User`.
- `Playlist.owner` → `User`; `Playlist.video` → array of `Video`.
- `subscription.subscriber` aur `subscription.channel` dono → `User`.
- **Populate** sirf `Tweet.find().populate("owner", ...)` aur `Comment.find().populate("owner", ...)` / `Comment.findById().populate("owner", ...)` me use hota hai.
- **Join/aggregation** `getUserChannelProfile` aur `getWatchHistory` me `$lookup` se hota hai.
- Koi cascade delete / transaction / virtual populate implemented nahi hai.

### 6.4 CRUD Operations — Kahan Kya Hota Hai

| Operation | Function | Call |
|---|---|---|
| Create user | `registerUser` | `User.create({...})` |
| Read/login user | `loginUser` | `User.findOne({$or:[{username},{email}]})` |
| Read user by id (auth) | `verifyJwt` | `User.findById(decodeToken._id).select("-password -refreshToken")` |
| Update refresh token | `generateAccessTokenandRefreshToken` | `User.findById` → assign → `user.save({ validateBeforeSave:false })` |
| Delete refresh token (logout) | `logout` | `User.findByIdAndUpdate(..., { $unset:{ refreshToken:1 } })` |
| Update password | `changeCurrentPassword` | `User.findById` → `user.password = newPassword` → `user.save({ validateBeforeSave:false })` |
| Update profile fields | `updateAccountDetails` | `User.findByIdAndUpdate(..., { $set:{ fullname,email } }, { new:true })` |
| Update avatar | `updateUserAvatar` | `findById(...).select("avatar")`, `findByIdAndUpdate($set avatar)` |
| Update cover | `updateUserCoverAvatar` | `findById(...).select("coverImage")`, `findByIdAndUpdate($set coverImage)` |
| Channel profile aggregation | `getUserChannelProfile` | `User.aggregate([...])` (runtime error as written) |
| Watch history aggregation | `getWatchHistory` | `User.aggregate([...])` (read-only; writes kahin nahi) |
| Create tweet | `createTweet` | `Tweet.create({ content, owner:req.user._id })` |
| Read own tweets | `getUserTweets` | `Tweet.find({owner:req.user._id}).populate(...).sort({createdAt:-1})` |
| Create comment | `createComment` | `Comment.create({content, owner, tweet})` + `Comment.findById().populate(...)` |
| Read comments | `getComment` | `Comment.find({tweet:tweetId}).populate(...).sort({createdAt:-1})` |
| Delete comment | `deleteComment` | `Comment.findById` + ownership check + `Comment.findByIdAndDelete` |

Unwired controllers me additional CRUD code hai (Section 8/10 me detail) lekin wo HTTP se reachable nahi.

### 6.5 Controllers ↔ Database Interaction Pattern

- Har controller `asyncHandler(async (req,res)=>{...})` me hota hai; Mongoose calls `await` se hoti hain.
- Error Mongoose throw kare to `asyncHandler` `next(error)` karta hai → global error handler `err.statusCode || 500` deta hai.
- Sensitive fields response me nahi jaate kyunki query par `.select("-password -refreshToken")` lagta hai ya controller `req.user` (jo middleware me select kiya hua hai) return karta hai.
- `registerUser` me `User.create` ke baad `User.findById(...).select(...)` isliye karta hai taaki created doc se password/refreshToken remove hokar response me jaye.

### 6.6 Aggregation Code (Actual)

**`getUserChannelProfile` ka aggregate (as written):**

```js
const channel = await User.aggregate([
  { $match: { username: username.toLowerCase() } },
  { $lookup: { from: "subscription", localField: "_id", foreignField: "channel", as: "subscribers" } },
  { $lookup: { from: "subscription", localField: "_id", foreignField: "subscriber", as: "subscribersTo" } },
  {
    $addFields: {
      subscribersCount: { $size: "$subscribers" },
      channelsSubscribeToCount: { $size: "$subscribersTo" },
      isSubscribed: {
        $cond: {
          if: { $in: [req.user?._id, "$subscribers.subscriber"] },
          then: true,
          else: false,
        },
      },
    },
  },
  {
    $project: {
      password: 0,
      username: 1, fullname: 1, email: 1, avatar: 1, coverImage: 1,
      subscribersCount: 1, channelsSubscribeToCount: 1, isSubscribed: 1,
    },
  },
]);
```

- Stages ka purpose: username match; subscriptions se subscribers aur subscribing channels join; counts aur `isSubscribed` calculate; fields project.
- Actual code ki limitations: mixed `$project` (`password:0` + inclusions) MongoDB error deta hai; lookup collection name `"subscription"` vs actual `"subscriptions"`; `req.user._id` type comparison.

**`getWatchHistory` ka aggregate:**

```js
const user = await User.aggregate([
  { $match: { _id: new mongoose.Types.ObjectId(req.user._id) } },
  {
    $lookup: {
      from: "videos",
      localField: "watchHistory",
      foreignField: "_id",
      as: "watchHistory",
      pipeline: [
        {
          $lookup: {
            from: "users",
            localField: "owner",
            foreignField: "_id",
            as: "owner",
            pipeline: [{ $project: { fullname: 1, username: 1, avatar: 1 } }],
          },
        },
        { $unwind: "$owner" },
      ],
    },
  },
  { $project: { _id: 0, watchHistory: 1 } },
]);
```

- `$match` current user; `$lookup videos` watchHistory ids ke against; andar `$lookup users` owner details; `$unwind` owner ko object banata hai; final project sirf watchHistory array.
- Response `user[0]?.watchHistory || []`.

---

## 7. Code Explanation (Function by Function, Hinglish)

> `verifyJwt`, `upload`, `asyncHandler` aur global error handler ka line-by-line explanation Section 3 me already hai. Yahan baaki important utilities, models, helper aur controller functions hain.

### 7.1 `ApiError` — `src/utils/ApiError.js`

```js
class ApiError extends Error {
  constructor(statusCode, message = "Something went wrong", errors = [], stack = "") {
    super(message);
    this.statusCode = statusCode;
    this.data = null;
    this.message = message;
    this.success = false;
    this.errors = errors;

    if (stack) {
      this.stack = stack;
    } else {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}
export { ApiError };
```

- `extends Error` → built-in Error class se inherit; `throw new ApiError(...)` normal error ki tarah kaam karta hai.
- `super(message)` → parent Error ko message deta hai.
- `this.statusCode = statusCode` → HTTP status code store (global error handler isse read karta hai).
- `this.data = null`, `this.message = message`, `this.success = false`, `this.errors = errors` → response shape ke fields.
- `if (stack) this.stack = stack; else Error.captureStackTrace(this, this.constructor);` → custom stack trace set karna ya current trace capture karna.
- **Called from:** controllers (`throw new ApiError(400, "...")` etc.) aur `verifyJwt`. **Used by:** `asyncHandler` → `next(error)` → global error handler.

### 7.2 `ApiResponse` — `src/utils/ApiResponse.js`

```js
class ApiResponse {
  constructor(statusCode, data, message = "success") {
    this.statusCode = statusCode;
    this.data = data;
    this.message = message;
    this.success = statusCode < 400;
  }
}
export { ApiResponse };
```

- `statusCode`, `data`, `message` store karta hai.
- `success = statusCode < 400` → 2xx/3xx true, 4xx+ false.
- **Called from:** har controller `res.status(...).json(new ApiResponse(...))` me. **Output:** client JSON envelope.

### 7.3 `cloudinary.js` — `src/utils/cloudinary.js`

#### `configureCloudinary` (private, export nahi hota)

```js
const configureCloudinary = () => {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
};
```

- Har upload/delete se pehle env keys se cloudinary configure karta hai. `cloudinary` package ka `v2` import `v2 as cloudinary` se hua hai.

#### `getPublicIdFromCloudinaryUrl(cloudinaryUrl)`

```js
const getPublicIdFromCloudinaryUrl = (cloudinaryUrl) => {
  if (!cloudinaryUrl) return null;
  try {
    const url = new URL(cloudinaryUrl);
    const pathParts = url.pathname.split("/").filter(Boolean);
    const uploadIndex = pathParts.indexOf("upload");
    if (uploadIndex === -1) return null;

    let publicId = pathParts.slice(uploadIndex + 1).join("/");
    if (!publicId) return null;

    publicId = publicId.replace(/^v\d+\//, "");
    const lastDotIndex = publicId.lastIndexOf(".");
    if (lastDotIndex > -1) return publicId.slice(0, lastDotIndex);
    return publicId;
  } catch (error) {
    console.log("Cloudinary public ID parse error:", error);
    return null;
  }
};
```

Line-by-line:

- URL na ho → `null`.
- `new URL(cloudinaryUrl)` → URL object; invalid URL par catch.
- `url.pathname.split("/").filter(Boolean)` → path ke non-empty segments array.
- `indexOf("upload")` → Cloudinary URL me `upload` segment dhundhta hai; na mile → `null`.
- `slice(uploadIndex + 1).join("/")` → `upload` ke baad ka path = public id + version/extension.
- `replace(/^v\d+\//, "")` → shuru ka `v123/` version hata deta hai.
- `lastIndexOf(".")` → extension ka dot; `slice(0, lastDotIndex)` se extension hata kar public id deta hai.
- Error par log + `null`.
- **Used by:** `deleteFromCloudinary`. **Exported:** haan.

#### `deleteFromCloudinary(cloudinaryUrl, resourceType = "image")`

```js
const deleteFromCloudinary = async (cloudinaryUrl, resourceType = "image") => {
  try {
    if (!cloudinaryUrl) return false;
    const publicId = getPublicIdFromCloudinaryUrl(cloudinaryUrl);
    if (!publicId) return false;

    configureCloudinary();
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
    });
    return result?.result === "ok" || result?.result === "not found";
  } catch (error) {
    console.log("Cloudinary delete error:", error);
    return false;
  }
};
```

- URL missing/publicId na mile → `false`.
- Config ke baad `cloudinary.uploader.destroy(publicId, { resource_type })`.
- Success ya already not found → `true`; warna/exception → log + `false`.
- **Called from:** `updateUserAvatar` (purana avatar, default type `"image"`), `updateUserCoverAvatar` (purana cover), aur unwired `deleteVideo` (`"video"`).

#### `uploadCloudinary(localFilePath, resourceType = "auto")`

```js
const uploadCloudinary = async (localFilePath, resourceType = "auto") => {
  try {
    if (!localFilePath) return null;

    configureCloudinary();
    const response = await cloudinary.uploader.upload(localFilePath, {
      resource_type: resourceType,
    });
    console.log("File is uploaded:", response.url);

    if (fs.existsSync(localFilePath)) {
      fs.unlinkSync(localFilePath);
    }
    return response;
  } catch (error) {
    console.log("Cloudinary upload error:", error);
    if (localFilePath && fs.existsSync(localFilePath)) {
      fs.unlinkSync(localFilePath);
    }
    return null;
  }
};
```

- Path missing → `null`.
- Config ke baad Cloudinary upload; default `resource_type: "auto"` (image/video auto detect); unwired video controller `"video"` pass karta hai.
- Success par URL log; `fs.existsSync` check karke local temp file `fs.unlinkSync` se delete; `response` return (isme `url`, video ke liye `thumbnail_url`, `duration` etc. hote hain).
- Catch me bhi temp file delete try karta hai aur `null` return karta hai.
- **Called from:** `registerUser`, `updateUserAvatar`, `updateUserCoverAvatar`, unwired `vidio_controller` functions.

### 7.4 Models ke Important Methods/Hooks

- `userSchema.pre("save", async function () { if (!this.isModified("password")) return; this.password = await bcrypt.hash(this.password, 10); })`
  - `this` = document being saved. `isModified("password")` false (jaise refreshToken save) → return, password dobara hash nahi hota. True (create ya password change) → bcrypt hash with 10 rounds. `next` callback nahi liya kyunki async middleware promise return karta hai.
  - **Called automatically** by Mongoose on `User.create` / `user.save`.
- `isPasswordCorrect(password)` → `bcrypt.compare(plain, this.password)` → boolean. Called in `loginUser`, `changeCurrentPassword`.
- `generateAccessToken()` → `jwt.sign({ _id, email, username }, ACCESS_TOKEN_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRY })`. Called in token helper.
- `generateRefreshToken()` → `jwt.sign({ _id }, REFRESH_TOKEN_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRY })`. Called in token helper.

### 7.5 Private Helper — `generateAccessTokenandRefreshToken(userId)`

```js
const generateAccessTokenandRefreshToken = async (userId) => {
  try {
    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(404, "User not found");
    }

    const accesstoken = user.generateAccessToken();
    const refreshToken = user.generateRefreshToken();
    user.refreshToken = refreshToken;
    await user.save({ validateBeforeSave: false });

    return { accesstoken, refreshToken };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(500, "Something went wrong while generating tokens");
  }
};
```

Line-by-line:

- `User.findById(userId)` → fresh user document (methods ke liye).
- User na mile → `ApiError(404)` throw.
- `user.generateAccessToken()` / `user.generateRefreshToken()` → dono JWT banate hain.
- `user.refreshToken = refreshToken` → document par current refresh token set.
- `user.save({ validateBeforeSave: false })` → refreshToken DB me save; validation skip; password modified nahi hai isliye pre-save hash skip.
- Return `{ accesstoken, refreshToken }`.
- Catch: agar already `ApiError` hai to wahi throw; warna kisi bhi DB/JWT issue ko `ApiError(500, "Something went wrong while generating tokens")` me wrap.
- **Called from:** `loginUser`, `refreshAceessToken`. **Output usage:** response me tokens aur cookies me set.

### 7.6 `registerUser` — `src/controller/user_controller.js`

```js
const registerUser = asyncHandler(async (req, res) => {
  const body = Object.fromEntries(
    Object.entries(req.body).map(([key, value]) => [
      key.trim(),
      typeof value === "string" ? value.trim() : value,
    ])
  );

  const { fullname, username, email, password } = body;
  const avatarFile = req.files?.avatar?.[0];

  if ([fullname, email, username, password].some((field) => !field?.trim())) {
    throw new ApiError(400, "All fields are required");
  }

  if (!avatarFile?.path) {
    throw new ApiError(400, "Avatar file is required");
  }

  const avatarUpload = await uploadCloudinary(avatarFile.path);
  if (!avatarUpload?.url) {
    throw new ApiError(400, "Avatar upload failed");
  }

  const coverImageFile = req.files?.coverImage?.[0];
  let coverImageUpload = null;

  if (coverImageFile) {
    coverImageUpload = await uploadCloudinary(coverImageFile.path);
    if (!coverImageUpload?.url) {
      throw new ApiError(400, "Cover image upload failed");
    }
  }

  const user = await User.create({
    fullname,
    username: username.toLowerCase(),
    email: email.toLowerCase(),
    password,
    avatar: avatarUpload.url,
    coverImage: coverImageUpload?.url || "",
  });

  const createdUser = await User.findById(user._id).select("-password -refreshToken");
  if (!createdUser) {
    throw new ApiError(500, "Something went wrong while creating user");
  }

  return res.status(201).json(new ApiResponse(201, createdUser, "User registered successfully"));
});
```

Line-by-line (Hinglish):

- `Object.fromEntries(Object.entries(req.body).map(...))` → `req.body` ke har key-value ko naye object me daalta hai; key `.trim()`, value agar string hai to `.trim()`. Matlab accidental spaces in field names/values clean ho jaate hain. `req.body` yahan Multer ne populate kiya hota hai (multipart text fields).
- Destructure `fullname, username, email, password` body se; `avatarFile = req.files?.avatar?.[0]` pehli avatar file (`?.` safe access).
- `.some(field => !field?.trim())` → chaaron me se koi missing/empty ho to 400.
- `avatarFile?.path` na ho → 400 "Avatar file is required".
- `avatarUpload = await uploadCloudinary(avatarFile.path)` → local temp file Cloudinary par upload; local file delete ho jaati hai.
- `avatarUpload?.url` na mile → 400 "Avatar upload failed".
- `coverImageFile = req.files?.coverImage?.[0]`; optional hai; agar hai to upload, fail par 400.
- `User.create({...})` → naya user insert; username/email lowercase; avatar URL; coverImage URL ya `""`. Pre-save hook password hash karta hai. Unique indexes duplicate par error denge (global handler 500).
- `User.findById(user._id).select("-password -refreshToken")` → freshly created user bina password/refreshToken ke.
- `res.status(201).json(new ApiResponse(201, createdUser, "User registered successfully"))` → 201 response.
- **Route:** `POST /api/users/register` (multer ke baad).
- **Output:** created user object in envelope.

### 7.7 `loginUser`

```js
const loginUser = asyncHandler(async (req, res) => {
  const { email, username, password } = req.body;

  if ((!username && !email) || !password) {
    throw new ApiError(400, "Username or email and password are required");
  }

  const user = await User.findOne({ $or: [{ username }, { email }] });
  if (!user) {
    throw new ApiError(404, "User does not exist");
  }

  const isPasswordValid = await user.isPasswordCorrect(password);
  if (!isPasswordValid) {
    throw new ApiError(401, "Password is incorrect");
  }

  const { accesstoken, refreshToken } = await generateAccessTokenandRefreshToken(user._id);
  const loggedInUser = await User.findById(user._id).select("-password -refreshToken");

  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  };

  return res
    .status(200)
    .cookie("accessToken", accesstoken, options)
    .cookie("refreshToken", refreshToken, options)
    .json(new ApiResponse(200, { user: loggedInUser, accesstoken, refreshToken }, "User logged in successfully"));
});
```

- Body se fields; username/email me se kam se kam ek aur password zaroori, warna 400.
- `User.findOne({ $or: [{ username }, { email }] })` → matching field se user; na mile 404. (Note: code username/email ko lowercase nahi karta yahan.)
- `user.isPasswordCorrect(password)` → bcrypt compare; false → 401.
- Token helper se naya access+refresh token; DB me refreshToken save.
- `loggedInUser` minus password/refreshToken.
- `options` me `httpOnly:true` (JS se cookie read nahi hogi), `secure` sirf production me true.
- Response me dono cookies set + body me user aur tokens. Body key `accesstoken` lowercase.

### 7.8 `logout`

```js
const logout = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(
    req.user._id,
    { $unset: { refreshToken: 1 } },
    { new: true }
  );

  const options = { httpOnly: true, secure: process.env.NODE_ENV === "production" };

  return res
    .status(200)
    .clearCookie("accessToken", options)
    .clearCookie("refreshToken", options)
    .json(new ApiResponse(200, {}, "User logged out"));
});
```

- `$unset: { refreshToken: 1 }` → DB se stored refreshToken field remove; ab purane refresh token se refresh nahi ho paayega.
- `options` wahi cookie flags; `clearCookie` dono cookies browser se hata deta hai.
- Response 200 empty data. **Route:** `POST /api/users/logout` with `verifyJwt`.

### 7.9 `refreshAceessToken`

```js
const refreshAceessToken = asyncHandler(async (req, res) => {
  const incomingRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

  if (!incomingRefreshToken) {
    throw new ApiError(401, "Unauthorized request");
  }

  let decodedToken;
  try {
    decodedToken = jwt.verify(incomingRefreshToken, process.env.REFRESH_TOKEN_SECRET);
  } catch (error) {
    throw new ApiError(401, error?.message || "Invalid refresh token");
  }

  const user = await User.findById(decodedToken?._id);
  if (!user) throw new ApiError(401, "Invalid refresh token");
  if (incomingRefreshToken !== user?.refreshToken) {
    throw new ApiError(401, "Refresh token is expired");
  }

  const { accesstoken, refreshToken } = await generateAccessTokenandRefreshToken(user._id);
  const options = { httpOnly: true, secure: process.env.NODE_ENV === "production" };

  return res
    .status(200)
    .cookie("accessToken", accesstoken, options)
    .cookie("refreshToken", refreshToken, options)
    .json(new ApiResponse(200, { accesstoken, refreshToken }, "Access token refreshed successfully"));
});
```

- Token cookie ya body se; na mile 401.
- `jwt.verify` refresh secret se; invalid/expired par 401 (JWT ka message).
- `decodedToken._id` se user DB me; na mile 401.
- DB me stored `user.refreshToken` se exact match (`!==`) — mismatch par 401 "Refresh token is expired"; ye logout/rotation ke baad purane token ko invalid kar deta hai.
- Naya pair generate + save + cookies set + body me tokens.

### 7.10 `changeCurrentPassword`

```js
const changeCurrentPassword = asyncHandler(async (req, res) => {
  const { oldPassword, newPassword } = req.body;

  if (!oldPassword || !newPassword) {
    throw new ApiError(400, "Old password and new password are required");
  }

  const user = await User.findById(req.user?._id);
  const isPasswordCorrect = await user.isPasswordCorrect(oldPassword);

  if (!isPasswordCorrect) {
    throw new ApiError(401, "Password is incorrect");
  }

  user.password = newPassword;
  await user.save({ validateBeforeSave: false });

  return res.status(200).json(new ApiResponse(200, {}, "Password changed successfully"));
});
```

- Dono password body se required, warna 400.
- `User.findById(req.user?._id)` → full user doc (isPasswordCorrect method ke liye).
- `user.isPasswordCorrect(oldPassword)` → purana password compare; galat → 401.
- `user.password = newPassword` → plain assign (schema me hashing hook save par karta hai).
- `user.save({ validateBeforeSave:false })` → pre-save hook password modified dekh kar bcrypt hash karta hai; validation skip. Response 200 empty data.

### 7.11 `getcurrentUser`

```js
const getcurrentUser = asyncHandler(async (req, res) => {
  return res.status(200).json(new ApiResponse(200, req.user, "Current user fetched successfully"));
});
```

- Koi DB query nahi; `verifyJwt` ne jo `req.user` (without password/refreshToken) set kiya tha wahi return.

### 7.12 `updateAccountDetails`

```js
const updateAccountDetails = asyncHandler(async (req, res) => {
  const { fullname, email } = req.body;

  if (!fullname || !email) {
    throw new ApiError(400, "Fullname and email are required");
  }

  const user = await User.findByIdAndUpdate(
    req.user?._id,
    { $set: { fullname, email } },
    { new: true }
  ).select("-password -refreshToken");

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return res.status(200).json(new ApiResponse(200, user, "Account details updated successfully"));
});
```

- Dono fields required (partial update nahi).
- `findByIdAndUpdate` with `$set`; `{ new: true }` updated doc return; `.select("-password -refreshToken")` sensitive fields hatao.
- `findByIdAndUpdate` direct DB update hai, isliye `save` middleware/hooks nahi chalte; email lowercase nahi hota yahan.

### 7.13 `updateUserAvatar`

```js
const updateUserAvatar = asyncHandler(async (req, res) => {
  const avatarLocalImage = req.file?.path || req.files?.avatar?.[0]?.path;

  if (!avatarLocalImage) {
    throw new ApiError(400, "New avatar file is missing");
  }

  const user = await User.findById(req.user?._id).select("avatar");
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  if (user.avatar) {
    await deleteFromCloudinary(user.avatar);
  }

  const avatarUpload = await uploadCloudinary(avatarLocalImage);
  if (!avatarUpload?.url) {
    throw new ApiError(400, "Error uploading the avatar");
  }

  const updatedUser = await User.findByIdAndUpdate(
    req.user?._id,
    { $set: { avatar: avatarUpload.url } },
    { new: true }
  ).select("-password -refreshToken");

  return res.status(200).json(new ApiResponse(200, updatedUser, "Avatar updated successfully"));
});
```

- File path `req.file` (single) ya `req.files.avatar[0]` se; missing → 400.
- DB se sirf current `avatar` select; user missing 404.
- Purana avatar URL hai to Cloudinary se delete (`deleteFromCloudinary` default image).
- Naya file Cloudinary upload; URL missing → 400.
- DB update `$set avatar` + updated user return response.
- **Route:** `PATCH /api/users/avatar` with `verifyJwt` then `upload.single("avatar")`.

### 7.14 `updateUserCoverAvatar`

```js
const updateUserCoverAvatar = asyncHandler(async (req, res) => {
  const coverLocalImage =
    req.file?.path ||
    req.files?.avatar?.[0]?.path ||
    req.files?.coverImage?.[0]?.path;

  if (!coverLocalImage) {
    throw new ApiError(400, "Cover avatar file is missing");
  }

  const user = await User.findById(req.user?._id).select("coverImage");
  if (!user) throw new ApiError(404, "User not found");

  if (user.coverImage) {
    await deleteFromCloudinary(user.coverImage);
  }

  const coverImage = await uploadCloudinary(coverLocalImage);
  if (!coverImage?.url) {
    throw new ApiError(400, "Error uploading the cover image");
  }

  const updatedUser = await User.findByIdAndUpdate(
    req.user?._id,
    { $set: { coverImage: coverImage.url } },
    { new: true }
  ).select("-password -refreshToken");

  return res.status(200).json(new ApiResponse(200, updatedUser, "Cover image updated successfully"));
});
```

- Path ka order: `req.file` → `req.files.avatar[0]` → `req.files.coverImage[0]`. Route `upload.single("coverImage")` use karta hai, isliye normally `req.file` set hota hai; `avatar` fallback code me maujood hai.
- Current `coverImage` select; agar truthy hai (register me default `""` hota hai jo falsy hai, isliye pehli baar skip) to purana delete.
- Naya upload; URL na mile 400; DB `$set`; updated user response.
- **Route:** `PATCH /api/users/cover-image` with `verifyJwt` then `upload.single("coverImage")`.

### 7.15 `getUserChannelProfile`

- Route `GET /api/users/c/:username` (`verifyJwt`), URL param `username`; missing → 400.
- `User.aggregate([...])` (Section 6.6 me code): match lowercase username; 2 lookups on `subscription`; counts + `isSubscribed`; project.
- `if (!channel?.length) throw new ApiError(404, "Channel does not exist");`
- Response `channel[0]`.
- **Actual code issues:** mixed `$project` (`password:0` with `1`s) MongoDB error deta hai; `from:"subscription"` actual collection `subscriptions` nahi; `isSubscribed` me `req.user._id` direct. Isliye is route par normally 500 error aata hai jab tak code na badla jaye.

### 7.16 `getWatchHistory`

- Route `GET /api/users/watch-history` (`verifyJwt`).
- `User.aggregate` (Section 6.6): current user match `new mongoose.Types.ObjectId(req.user._id)`; videos lookup with nested users lookup; owner unwind; `$project { _id:0, watchHistory:1 }`.
- Response `new ApiResponse(200, user[0]?.watchHistory || [], "Watch history fetched successfully")`.
- `watchHistory` me data add karne wala koi endpoint/is codebase me nahi hai; isliye array normally `[]` rehta hai.

### 7.17 `createTweet` (in `user_controller.js`, live)

```js
const createTweet = asyncHandler(async (req, res) => {
  const { content } = req.body;
  if (!content?.trim()) {
    throw new ApiError(400, "Tweet content is required");
  }
  const tweet = await Tweet.create({ content, owner: req.user._id });
  return res.status(201).json(new ApiResponse(201, tweet, "Tweet created successfully"));
});
```

- Content missing/blank → 400. `Tweet.create` me owner authenticated user ki `_id`. `content` trim karke save nahi hota, schema ka `trim: true` save par trim karta hai. Response 201 tweet doc.
- **Route:** `POST /api/users/create-tweets` (`verifyJwt`).

### 7.18 `getUserTweets` (live)

```js
const getUserTweets = asyncHandler(async (req, res) => {
  const tweets = await Tweet.find({ owner: req.user._id })
    .populate("owner", "username fullname avatar")
    .sort({ createdAt: -1 });

  return res.status(200).json(new ApiResponse(200, tweets, "Tweets fetched successfully"));
});
```

- Sirf logged-in user ke tweets (`owner: req.user._id`); `populate` owner me sirf `username fullname avatar`; `sort({createdAt:-1})` newest first. Array response.

### 7.19 `createComment`

```js
const createComment = asyncHandler(async (req, res) => {
  const { content, tweetId } = req.body;

  if (!content?.trim()) {
    throw new ApiError(400, "Comment content is required");
  }
  if (!tweetId) {
    throw new ApiError(400, "Tweet id is required");
  }

  const createdComment = await Comment.create({
    content,
    owner: req.user._id,
    tweet: tweetId,
  });

  const populatedComment = await Comment.findById(createdComment._id).populate(
    "owner",
    "username fullname avatar"
  );

  return res.status(201).json(new ApiResponse(201, populatedComment, "Comment created successfully"));
});
```

- Content aur tweetId required checks. `Comment.create` owner = `req.user._id`, tweet = `tweetId`; content trim schema karta hai. Phir populated version DB se laata hai (owner details ke saath) aur 201 return.
- **Note:** yahan check nahi hota ki `tweetId` ka tweet DB me exist karta hai ya nahi; sirf required value check hai.

### 7.20 `getComment`

```js
const getComment = asyncHandler(async (req, res) => {
  const { tweetId } = req.query;

  if (!tweetId) {
    throw new ApiError(400, "Tweet id is required");
  }

  const comments = await Comment.find({ tweet: tweetId })
    .populate("owner", "username fullname avatar")
    .sort({ createdAt: -1 });

  return res.status(200).json(new ApiResponse(200, comments, "Comments fetched successfully"));
});
```

- Query string se `tweetId`; missing → 400. `Comment.find({ tweet:tweetId })`; owner populate; newest first sort; array response.
- **Route:** `GET /api/users/comment-message?tweetId=...`.

### 7.21 `deleteComment`

```js
const deleteComment = asyncHandler(async (req, res) => {
  const { commentId } = req.params;

  if (!commentId) {
    throw new ApiError(400, "Comment id is required");
  }

  const comment = await Comment.findById(commentId);
  if (!comment) {
    throw new ApiError(404, "Comment not found");
  }

  const currentUserId = req.user?._id?.toString();
  const commentOwnerId = comment.owner?.toString();

  if (currentUserId !== commentOwnerId) {
    throw new ApiError(403, "You can only delete comments created by you");
  }

  await Comment.findByIdAndDelete(commentId);

  return res.status(200).json(new ApiResponse(200, {}, "Comment deleted successfully"));
});
```

- Param se commentId; find; not found → 404.
- Dono ids `.toString()` karke compare — ObjectId direct `===` compare nahi hota, isliye string me convert.
- Match nahi → 403. Match → delete; 200 empty data.

### 7.22 Unwired Controllers (Exist, but No Route Imports Them)

Ye functions code me likhe hain lekin `user_routes.js`/`app.js` se connected nahi hain, isliye HTTP se call nahi ho sakte:

**`src/controller/vidio_controller.js`:**
- `getAllVideos` — query params `page=1, limit=10, query, sortBy, sortType, userId`; `filter` object me title regex (`$options:"i"`) aur owner; `sort` createdAt desc default; `Video.find(filter).sort().skip((page-1)*limit).limit(limit)`; 200 array. (`isPublished` filter nahi karta.)
- `publishAVideo` — title/description required; `req.file` ya `req.files.videoFile[0]`; `uploadCloudinary(path, "video")`; `Video.create` with title/description/videoFile URL/thumbnail (`uploadedVideo.thumbnail_url || ""`)/duration Number/owner `req.user?._id`/isPublished true; 201.
- `createVideo` — JSON se title, description, videoFile, thumbnail, duration; title/description required; `Video.create`; 201.
- `uploadvidio` — file path required; Cloudinary upload `"video"`; raw Cloudinary response 200.
- `getVideoById` — `isValidObjectId` check 400; `Video.findById`; not found 404; 200 video.
- `updateVideo` — ObjectId check; `Video.findById`; 404; title/description/thumbnail provided ho to update; `video.save()`; 200. (Ownership check nahi hai.)
- `deleteVideo` — ObjectId check; find; 404; `video.videoFile` ho to `deleteFromCloudinary(..., "video")`; `findByIdAndDelete`; 200 empty data. (Ownership check nahi hai.)
- `togglePublishStatus` — ObjectId check; find; 404; `video.isPublished = !video.isPublished`; `save()`; 200 video + dynamic message. (Ownership check nahi hai.)

**`src/controller/tweet.js`:**
- `createTweet` — content trim required; `Tweet.create({ content: content.trim(), owner: req.user?._id })`; not created 500; 201.
- `getUserTweets` — `req.params.userId` ko `isValidObjectId` check (400); `Tweet.find({ owner:userId }).populate("owner","username fullname avatar").sort({createdAt:-1})`; 200.
- `updateTweet` — `tweetId` ObjectId check; content trim required; `Tweet.findOneAndUpdate({ _id:tweetId, owner:req.user?._id }, { $set:{ content: content.trim() } }, { new:true })`; not found/not owner 404.
- `deleteTweet` — `tweetId` check; `Tweet.findOneAndDelete({ _id:tweetId, owner:req.user?._id })`; 200.

**`src/controller/comment.js`:**
- Duplicate `Comment` import (ek nonexistent path `../models/comment.model.js` se) → file load hote hi SyntaxError.
- `getVideoComments` — params/query destructure karta hai, koi response nahi bhejta (incomplete).
- `addComment` — content check (404), `Video.findById(videoId)` check (404), `Comment.create({ content: content.trim(), video: videoId, owner:req.user._id })` — lekin `tweet` required field missing hai aur response bhi nahi bhejta.
- `updateComment`, `deleteComment` — empty stubs.

**`src/controller/playlist.js`** — 0 lines, kuch nahi.

---

## 8. Existing Project Flow (Startup se API Response tak)

### 8.1 Startup Sequence (Actual)

1. `npm run dev` → `nodemon src/index.js` (ya `npm start` → `node src/index.js`).
2. Node ESM loader static imports evaluate karta hai:
   - `dotenv` load
   - `src/db/db.js` → `mongoose`, `src/constants.js` (`DB_NAME="krish"`)
   - `src/app.js` → `express`, `cors`, `cookie-parser`, `multer` (`MulterError`), `src/routes/user_routes.js` → `user_controller.js` → models/utils + `middlewares/authmiddleware.js` + `middlewares/multers_middleware.js`
3. `src/index.js` body chalti hai:
   - `dotenv.config({ path: "./src/.env" })`
   - `PORT = process.env.PORT || 8001`
   - `connectDB()`:
     - `MONGODB_URI` check; missing → log + `process.exit(1)`
     - `mongoose.connect(MONGODB_URI, { dbName:"krish" })`
     - success log `MongoDB connected: <host>`
   - `.then(() => app.listen(PORT, ...))` → `Server is running on port <PORT>`.
4. HTTP requests ab `app.js` ke middleware stack se process hote hain.

### 8.2 Request Execution Sequence (Har Request)

```text
Client request
  → src/app.js (cors → express.json → express.urlencoded → express.static → cookieParser)
  → route match: app.use("/api/users", userRouter)
  → src/routes/user_routes.js me exact method+path match
  → route-level middlewares (agar hain):
        verifyJwt (protected) → req.user set → next()
        upload.fields/single (multipart routes) → req.files/req.file set → next()
  → controller function (asyncHandler wrapped)
  → Mongoose model query / aggregate / Cloudinary util (jahan code me hai)
  → success: res.status(code).json(new ApiResponse(code, data, message))
    error: throw new ApiError(...) → asyncHandler catch → next(err)
             → app.js global error handler → res.status(err.statusCode || 500).json({...})
```

### 8.3 Har Layer Ka Dependency

| Layer | File | Depends On | Output |
|---|---|---|---|
| Entry | `src/index.js` | `dotenv`, `db.js`, `app.js` | Running server |
| App config | `src/app.js` | middlewares, `user_routes.js` | Express app with routes |
| Router | `src/routes/user_routes.js` | controller functions, `upload`, `verifyJwt` | Route → handler mapping |
| Auth middleware | `middlewares/authmiddleware.js` | `asyncHandler`, `ApiError`, `jwt`, `User` | `req.user` ya 401 error |
| Upload middleware | `middlewares/multers_middleware.js` | `multer` | `req.file(s)` in `public/temp` |
| Controllers | `src/controller/user_controller.js` | models, utils, cloudinary, jwt, mongoose | JSON response ya error |
| Models | `src/model/*.js` | `mongoose` (+ `bcrypt`/`jwt` user me, plugin video/comment me) | DB docs/operations |
| Utils | `src/utils/*.js` | `cloudinary`, `fs` (cloudinary.js) | Helpers used by controllers/middleware |
| DB | `src/db/db.js` | `mongoose`, `constants.js` | Mongo connection |

### 8.4 Actual Code Facts Useful for Debugging

Ye project ke actual code se derive hote hain (koi naya feature nahi):

1. **Dotenv timing (CORS):** ESM imports `dotenv.config` se pehle evaluate hote hain, isliye `app.js` me `process.env.CORS_ORIGIN || "*"` module load par read hota hai; `.env` se CORS_ORIGIN tabhi milega agar wo process environment me pehle se ho ya config imports se pehle ho. Warna `origin` `"*"` rehta hai (credentials true ke saath).
2. **`verifyJwt` catch-all:** try block ka har error (missing token, invalid/expired JWT, DB error) catch hokar `ApiError(401, error.message)` banta hai. Isliye ye route 401 deta hai; error handler `err.statusCode` 401 use karta hai.
3. **Scope of `asyncHandler`:** Sync throw wrapper ke bahar ja sakta hai, lekin saare controllers async functions hain, isliye throw rejected promise ban kar `.catch` → `next(error)` tak pahunchta hai.
4. **Duplicate/DB errors:** `User.create` / `User.findByIdAndUpdate` etc. se aane wale Mongoose errors me `statusCode` nahi hota, to global error handler unhe 500 deta hai (message `err.message`).
5. **`getUserChannelProfile` failure:** mixed `$project` (`password:0` + `field:1`) MongoDB validation error deta hai → 500. Iske alawa lookup collection name `"subscription"` model ke default collection `"subscriptions"` se match nahi karta. `isSubscribed` me `req.user._id` direct compare hota hai.
6. **`watchHistory` always empty (normal use me):** codebase me `User.watchHistory` me push/update karne wala koi code nahi hai.
7. **Unwired files:** `vidio_controller.js`, `tweet.js`, `comment.js`, `playlist.js` kisi route se import nahi hote. `comment.js` import karne par duplicate `Comment` declaration + nonexistent file import ki wajah se SyntaxError aayega.
8. **Model loading:** `Like`, `Playlist`, `subscription` model files kisi live code me import nahi hote; `Video` bhi live routes se register nahi hota (unwired controller me import hai). `getWatchHistory` aggregation direct collection names (`videos`, `users`) par kaam karta hai.
9. **`Comment.tweet` required:** schema me `tweet` required hai; live `createComment` me tweetId diya jaata hai. Tweet exist karta hai ya nahi ye validate nahi hota.
10. **Multer error message hardcoded:** global handler me `LIMIT_UNEXPECTED_FIELD` par message fields `"avatar"` / `"coverImage"` batata hai (chahe error kisi bhi multipart route se aaye).
11. **`accesstoken` vs `accessToken`:** JSON body me lowercase `accesstoken`, cookie name `accessToken`. Refresh response body me bhi `accesstoken`.
12. **`loginUser` case sensitivity:** registration username/email lowercase karta hai, lekin login `User.findOne({$or:[{username},{email}]})` me input lowercase nahi karta.
13. **`getUserTweets` scope:** `owner: req.user._id` — sirf apne tweets; kisi aur ke live route se fetch nahi hote.
14. **Static frontend:** `public/app/app.js` same-origin `/api/users` calls `credentials:"include"` ke saath karta hai aur 401 par ek baar `/refresh-token` call karke retry karta hai.
15. **Password change:** `user.save({ validateBeforeSave:false })` par bhi pre-save hook chalta hai aur modified password hash hota hai; `validateBeforeSave:false` sirf schema validation skip karta hai.
16. **`createComment` invalid ObjectId:** `tweetId` string Mongoose cast karta hai; invalid format par CastError → global handler 500.
17. **`public/temp` leftovers:** `uploadCloudinary` success aur catch dono me local file delete karta hai, lekin request file upload ke baad controller tak pahunchne se pehle error ho to file reh sakti hai (jo existing temp files me dikhta hai).

---

## 9. Project-Based Interview Questions (Actual Implementation Answers)

### 9.1 Basic Questions

**Q1. Is project ka entry point kaunsa hai aur startup par kya hota hai?**
`src/index.js`. Ye `.env` load karta hai, `PORT = process.env.PORT || 8001` leta hai, `connectDB()` se MongoDB connect karta hai, aur DB connect hone ke baad `app.listen(PORT)` se server start karta hai.

**Q2. Is project me module system kya hai?**
ESM (`package.json` me `"type": "module"`), isliye `import/export` use hote hain aur local files ke saath `.js` extension likhna padta hai.

**Q3. Kaunse npm scripts hain?**
`npm run dev` → `nodemon src/index.js` (auto-restart), `npm start` → `node src/index.js`.

**Q4. Database ka naam kaise decide hota hai?**
`src/constants.js` me `export const DB_NAME = "krish"` hard-coded hai; `db.js` me `mongoose.connect(uri, { dbName: DB_NAME })` ke through use hota hai. Ye env se nahi aata.

**Q5. Project me kitne live API routes hain aur prefix kya hai?**
16 live routes, sab `/api/users` prefix ke andar (`app.use("/api/users", userRouter)` in `src/app.js`).

**Q6. Static files kaise serve hoti hain?**
`app.use(express.static("public"))` se `public/` folder serve hota hai; `public/app/` me ek static frontend (HTML/CSS/JS) hai.

**Q7. Kaunsi libraries actually code me use hoti hain?**
`express`, `mongoose`, `jsonwebtoken`, `bcrypt`, `cookie-parser`, `cors`, `dotenv`, `multer`, `cloudinary`, Node `fs`, aur `mongoose-aggregate-paginate-v2` (schema plugin). `hashlib`/`path` installed hain par import nahi hote.

**Q8. Response ka standard format kya hai?**
Success: `new ApiResponse(statusCode, data, message)` → `{ statusCode, data, message, success: statusCode < 400 }`. Error (global handler): `{ success:false, message, errors, statusCode }`.

**Q9. Ye project kaunsa domain handle karta hai (live code ke hisaab se)?**
Live endpoints user auth/profile, tweets (create + own list), tweet comments (create/list/delete), channel profile aggregation, aur watch-history read provide karte hain. Video/playlist/like/subscription controllers/routes wired nahi hain.

**Q10. `src/constants.js` me kya hai?**
Sirf `export const DB_NAME = "krish";`.

### 9.2 Technical Questions

**Q11. Password hash kaise hota hai aur compare kaise?**
`User` schema ke `pre("save")` hook me `bcrypt.hash(this.password, 10)` (sirf jab password modified ho). Compare `user.isPasswordCorrect(password)` me `bcrypt.compare(password, this.password)` se hota hai. Hook async function hai bina `next` parameter ke.

**Q12. Access aur refresh token me kya difference hai is code me?**
`generateAccessToken` payload `{_id, email, username}` ke saath `ACCESS_TOKEN_SECRET` aur `ACCESS_TOKEN_EXPIRY` use karta hai. `generateRefreshToken` sirf `{_id}` ke saath `REFRESH_TOKEN_SECRET` aur `REFRESH_TOKEN_EXPIRY` use karta hai. Refresh token DB me `user.refreshToken` me store hota hai.

**Q13. Password change par naya password hash kaise hota hai jab `validateBeforeSave:false` hai?**
`validateBeforeSave:false` sirf validation skip karta hai, save hooks nahi. `user.password = newPassword` se field modified ho jaati hai, phir `user.save()` par pre-save hook `bcrypt.hash(..., 10)` chala deta hai.

**Q14. File upload ka pura flow kya hai?**
Client `multipart/form-data` bhejta hai → route par multer (`upload.fields`/`upload.single`) → file `public/temp` me unique filename (`Date.now()-random-originalname`) se save → `req.file`/`req.files` + `req.body` fill → controller `uploadCloudinary(path)` call karta hai → Cloudinary par `resource_type` (default `"auto"`) se upload → local file `fs.unlinkSync` se delete → `response.url` DB me save hota hai.

**Q15. Purani image Cloudinary se delete kaise hoti hai?**
`getPublicIdFromCloudinaryUrl` URL ka pathname parse karke `upload` segment ke baad public id nikalta hai, version `v\d+/` aur extension hata deta hai. `deleteFromCloudinary` `cloudinary.uploader.destroy(publicId, { resource_type })` call karta hai aur `"ok"`/`"not found"` par true return karta hai.

**Q16. CORS config me kya set hai?**
`cors({ origin: process.env.CORS_ORIGIN || "*", credentials: true })`. `origin` module load time par read hota hai. Credentials true hone se cookies cross-origin requests me bhejne ki setting hai (frontend `credentials:"include"` karta hai).

**Q17. Body size limit kya hai?**
`express.json` aur `express.urlencoded` dono par `limit: "20kb"`. Isliye bade payload/files JSON me nahi, multipart (multer) se bheje jaate hain.

**Q18. `ApiError` aur `ApiResponse` kyu banaye gaye?**
Consistent response shape ke liye. `ApiError extends Error` me `statusCode`, `success:false`, `errors` fields hote hain jo global handler padhta hai. `ApiResponse` me `statusCode`, `data`, `message`, `success` hote hain.

**Q19. `generateAccessTokenandRefreshToken` me `validateBeforeSave: false` kyu hai?**
Sirf `refreshToken` save karna hai; koi schema validation zaroorat nahi, isliye skip. Password modified nahi hai to pre-save hash hook early return kar deta hai.

**Q20. ESM me `src/index.js` ka dotenv timing kya effect karta hai?**
`import` statements body se pehle evaluate hote hain, isliye module load time par padhi jaane wali env value (`app.js` ka `CORS_ORIGIN`) `.env` load hone se pehle read ho sakti hai. Function/request time par padhi jaane wali values (MONGODB_URI, JWT secrets, cloudinary keys, PORT) `dotenv.config` ke baad milti hain.

**Q21. `verifyJwt` token kahan se nikalta hai?**
Pehle `req.cookies?.accessToken` (cookie-parser se), nahi to `req.header("Authorization")` se `Bearer ` prefix (regex `/^Bearer\s+/i`) hata kar.

**Q22. Aggregation kahan use hua hai?**
`getUserChannelProfile` me `User.aggregate` (`$match`, `$lookup`, `$addFields`, `$size`, `$cond`, `$project`) aur `getWatchHistory` me `User.aggregate` (`$match`, `$lookup` with nested pipeline, `$unwind`, `$project`). `mongoose-aggregate-paginate-v2` plugin `Video`/`Comment` schema par laga hai lekin `aggregatePaginate()` call nahi hota.

### 9.3 Middleware Questions

**Q23. Project me kaun-kaun se middlewares hain?**
Global (`app.js`): `cors`, `express.json`, `express.urlencoded`, `express.static`, `cookieParser`, global error handler. Route-level: `upload` (multer) aur `verifyJwt`. Plus `asyncHandler` har controller/verifyJwt ko wrap karta hai.

**Q24. Middleware order kyu matter karta hai?**
Express request ko registered order me chalata hai. Isliye `cookieParser()` `verifyJwt` se pehle hona zaroori hai (warna `req.cookies` nahi milega), aur error handler (4 args) sab routes ke baad hai taaki `next(err)` usi tak pahunche. `verifyJwt` bhi `upload.single` se pehle hai `/avatar`, `/cover-image` par — pehle auth, phir file parse.

**Q25. `next()` kya karta hai aur na call karne par kya hota hai?**
`next()` request ko agli middleware/controller par pass karta hai. Agar middleware response bhej kar `next()` call na kare to request wahin ruk jaati hai (controller nahi chalta). Agar `next(err)` call ho to normal chain skip hokar error handler chalta hai.

**Q26. `asyncHandler` kaise kaam karta hai?**
`asyncHandler(requestHandler)` ek wrapper return karta hai jo `Promise.resolve(requestHandler(req,res,next)).catch(error => next(error))` karta hai. Async handler ke rejection ko Express ke error pipeline me bhej deta hai.

**Q27. `verifyJwt` success par kya karta hai aur controller ko kya deta hai?**
`jwt.verify` se payload nikalta hai, `User.findById(decodeToken._id).select("-password -refreshToken")` se user laata hai, `req.user` set karta hai, phir `next()` call karta hai. Controller `req.user._id` use karta hai.

**Q28. `verifyJwt` me error aaye to response kaise banta hai?**
Catch block `throw new ApiError(401, error?.message || "invalid access token")` karta hai; `asyncHandler` ka `.catch` `next(error)` call karta hai; `app.js` ka global error handler `statusCode = err.statusCode || 500` (yahan 401) se JSON `{ success:false, message, errors:[], statusCode:401 }` bhejta hai.

**Q29. Multer middleware route par kaise register hai?**
`user_routes.js` me:
- `/register` → `upload.fields([{name:"avatar",maxCount:4},{name:"coverImage",maxCount:1}])`
- `/avatar` → `upload.single("avatar")`
- `/cover-image` → `upload.single("coverImage")`
Multer success par `next()` call karta hai; error par Express ko `MulterError` deta hai jo global handler 400 JSON me convert karta hai. `LIMIT_UNEXPECTED_FIELD` par custom message expected fields `"avatar"`/`"coverImage"` batata hai.

**Q30. Global error handler normal middleware se kaise alag hota hai?**
Uske 4 parameters hain `(err, req, res, next)`. Express isi signature se pehchanta hai ki ye error handler hai aur sirf error aane par (`next(err)`) call karta hai. Normal middleware `(req, res, next)` hota hai.

**Q31. `express.static` middleware kab response bhejta hai aur kab `next()` karta hai?**
Agar request URL se matching file `public/` me mil jaati hai to file bhej kar response end kar deta hai; na mile to `next()` call karke agle middleware/router ko mauka deta hai.

**Q32. `cors` `OPTIONS` preflight par kya karta hai?**
Preflight OPTIONS request ko CORS middleware khud handle karke response bhej deta hai; normal requests par headers add karke `next()` karta hai.

### 9.4 API Flow Questions

**Q33. `POST /api/users/register` ka request flow samjhao.**
Client multipart bhejta hai → global middlewares → `/api/users` router → `/register` par pehle `upload.fields` (files `public/temp`, body populate) → `registerUser` (asyncHandler wrapped) → body trim + validation → avatar/optional cover Cloudinary upload → `User.create` (pre-save bcrypt hash) → `User.findById(...).select("-password -refreshToken")` → 201 `ApiResponse`. Error ho to `asyncHandler` → `next(err)` → global error handler.

**Q34. Login ke baad response me kya milta hai?**
Cookies `accessToken` aur `refreshToken` (httpOnly, secure production me) set hoti hain; JSON body me `data: { user, accesstoken, refreshToken }` aur message `"User logged in successfully"` 200 status ke saath.

**Q35. Protected request me access token expire ho jaye to kya hota hai (is codebase me)?**
`verifyJwt` `jwt.verify` par error throw karega → 401 response. Client `POST /api/users/refresh-token` par cookie/body ka refresh token bhej kar naya pair le sakta hai; `public/app/app.js` bhi 401 par ek baar refresh call karke retry karta hai. Refresh token DB me stored token se mismatch ho to 401 "Refresh token is expired".

**Q36. Logout ke baad purana refresh token kyu kaam nahi karega?**
Logout `User.findByIdAndUpdate(..., { $unset: { refreshToken: 1 } })` se DB se refreshToken hata deta hai aur cookies clear karta hai. Refresh route par `incomingRefreshToken !== user?.refreshToken` check fail hoga.

**Q37. Tweet create aur fetch ka flow kya hai?**
Create: `verifyJwt` → `req.user` → `createTweet` content check → `Tweet.create({ content, owner:req.user._id })` → 201. Fetch: `verifyJwt` → `getUserTweets` → `Tweet.find({owner:req.user._id}).populate("owner","username fullname avatar").sort({createdAt:-1})` → 200 array. Ye sirf current user ke tweets hain.

**Q38. Comment endpoints ka flow samjhao.**
Create: `POST /comment-message` body `{content, tweetId}` → `Comment.create` owner=req.user._id, tweet=tweetId → populated owner ke saath 201. List: `GET /comment-message?tweetId=` query required → `Comment.find({tweet:tweetId})` populate owner sort newest → 200. Delete: `DELETE /comment-message/:commentId` → find → owner string compare (na match 403) → `findByIdAndDelete` → 200 empty data.

**Q39. `GET /api/users/current-user` par kaunsi DB query hoti hai?**
Controller me koi query nahi; `verifyJwt` pehle hi `User.findById(...).select("-password -refreshToken")` kar chuka hota hai aur `req.user` set karta hai; controller wahi return karta hai.

**Q40. `GET /api/users/cover-image` exist karta hai?**
Nahi. Cover image ke liye `PATCH /api/users/cover-image` hai (verifyJwt + `upload.single("coverImage")`). Register par optional coverImage bhi liya jaata hai.

**Q41. `GET /c/:username` ka actual behavior kya hai?**
Code channel aggregate karta hai (`$match` lowercase username, lookups, counts, project) aur 404 deta hai agar empty ho. Lekin jaisa code likha hai, mixed `$project` MongoDB error deta hai (500), lookup collection name `"subscription"` mismatch hai, aur `isSubscribed` comparison type issue hai.

**Q42. Frontend kaise backend se baat karta hai?**
`public/app/app.js` ek `api(path, options)` wrapper rakhta hai jo `/api/users${path}` fetch karta hai `credentials:"include"` ke saath, response JSON parse karta hai, 401 par ek baar `/refresh-token` call karke retry karta hai, aur `body.data` return karta hai. Ye same origin se served static frontend hai.

### 9.5 Database Questions

**Q43. User schema ke fields aur rules batao.**
`username` (String, required, unique, trim, index), `email` (same rules), `fullname` (String, required, trim, index), `avatar` (String required), `coverImage` (String optional), `watchHistory` (`[ObjectId ref "Video"]`), `password` (String required, hashed on save), `refreshToken` (String), `timestamps: true`.

**Q44. Comment schema me `tweet` aur `video` dono fields kyu hain?**
Schema me `tweet` `ObjectId ref "Tweet"` **required** hai, `video` optional `ObjectId ref "Video"` hai, plus `mediaType` enum (`image`/`video`/`gif`, default `"image"`) aur `mediaUrl` (default `""`). Live routes sirf tweet comments create karte hain (`createComment` `tweet` set karta hai). Video comment controller (`controller/comment.js`) unwired aur incomplete hai, aur `tweet` required hone ki wajah se waisa create validation fail karega.

**Q45. `User` aur `Video`/`Tweet` ke beech relation kaise implement hua hai?**
Mongoose refs se: `Tweet.owner`, `Comment.owner` → `"User"`; `Comment.tweet` → `"Tweet"`; `Video.owner` → `"User"`; `User.watchHistory` → array of `"Video"` refs. Reads me `populate` (tweets/comments owner) aur `$lookup` (watch history, channel profile) use hote hain.

**Q46. `watchHistory` kaise populate hota hai?**
`getWatchHistory` `User.aggregate` me current user match karke `watchHistory` ids par `videos` collection lookup karta hai, har video ke `owner` par `users` collection lookup karta hai (`fullname username avatar`), `$unwind "$owner"` karta hai, aur sirf `watchHistory` project karta hai. Code me is array ko write karne wala koi operation nahi hai.

**Q47. `subscription` model ka collection name kya banega aur lookup me kya problem hai?**
`mongoose.model("subscription", subscriptionSchems)` Mongoose default pluralization se collection `subscriptions` banata hai. `getUserChannelProfile` me dono `$lookup` me `from: "subscription"` likha hai, jo is collection se match nahi karta.

**Q48. `Like` aur `Playlist` models ka status kya hai?**
Dono schema `src/model/` me define hain. `Like` me `video`/`comment`/`tweet` optional refs + `likedBy` required `User` ref hai. `Playlist` me `owner` required, `video` array of Video refs, `name`/`description` required trim. Dono ke liye koi controller logic ya route wired nahi hai (`playlist.js` controller empty hai, Like ka controller hi nahi).

**Q49. `select("-password -refreshToken")` kyu use hota hai?**
Mongoose me minus prefix field ko exclude karta hai. Isse user object response me password hash aur refresh token leak nahi hote. Ye `verifyJwt`, `generateAccessTokenandRefreshToken` ke baad login response, register response, updates me use hua hai.

**Q50. `pre("save")` hook me `isModified("password")` check kyu hai?**
Har save par password dobara hash na ho. Sirf create par ya password change par (jab field modified ho) hash hota hai; refreshToken save jaise operations me early return ho jaata hai.

**Q51. Kaunsi DB writes live endpoints se hoti hain?**
User create/update (register, profile, avatar, cover, password, refreshToken set/unset), Tweet create, Comment create/delete. Reads: login findOne, auth findById, own tweets, comments list, watch history aggregate, channel aggregate. `watchHistory`, likes, playlists, subscriptions, videos me koi live write nahi hai.

### 9.6 Code-Based Questions

**Q52. `req.body`, `req.query`, `req.params` ka use is project me kahan hai?**
`req.body`: login/register/account/password/tweets/comment create. `req.query`: `getComment` me `tweetId`; unwired video controller me page/limit/query/sort. `req.params`: `getUserChannelProfile` me `username`, `deleteComment` me `commentId`; unwired controllers me ids.

**Q53. `getPublicIdFromCloudinaryUrl` URL se public id kaise nikalta hai?**
`new URL(url).pathname` ko `/` se split karke `upload` segment dhundhta hai, uske baad ke parts join karta hai, starting `v<number>/` hata deta hai, aur last dot ke baad ka extension hata deta hai. Invalid URL/missing upload segment par `null`.

**Q54. `uploadCloudinary` fail hone par local file ka kya hota hai?**
Catch block me bhi `fs.existsSync(localFilePath)` check karke `fs.unlinkSync` call hota hai, phir `null` return. Success me bhi upload ke baad local file delete hoti hai.

**Q55. `deleteComment` me `.toString()` kyu use hua?**
`req.user._id` aur `comment.owner` Mongoose ObjectId objects hain; direct `===` se reference compare hota hai jo match nahi karta. `.toString()` se dono string ban jaate hain aur value comparison hota hai. Match na hone par 403.

**Q56. `registerUser` me `Object.fromEntries(Object.entries(req.body).map(...))` kya kar raha hai?**
Har body entry ki key aur string value ko trim karta hai aur naya object banata hai. Isse field names/values ke aas-paas ke extra whitespace validation se pehle clean ho jaate hain.

**Q57. `refreshAceessToken` me DB check ka kya role hai?**
JWT verify hone ke baad bhi check hota hai `incomingRefreshToken !== user?.refreshToken`; matlab token DB me stored latest refresh token se exact match hona chahiye. Isse logout ya token rotation ke baad purana token reject hota hai (`401 "Refresh token is expired"`).

**Q58. `getUserTweets` aur unwired `controller/tweet.js` ka `getUserTweets` kaise different hai?**
Live `user_controller.js` wala `Tweet.find({ owner: req.user._id })` karta hai (self only, koi param nahi). Unwired `tweet.js` wala `req.params.userId` leta hai, `isValidObjectId` check karta hai, phir us user ke tweets find karta hai; par wo route se connected nahi hai isliye HTTP se reachable nahi.

**Q59. `getWatchHistory` me `$unwind "$owner"` kyu hai?**
Nested `$lookup` `owner` ko array me deta hai. `$unwind` us single-element array ko object me badal deta hai taaki frontend me `video.owner.fullname` etc. direct object ki tarah mile.

**Q60. `getUserChannelProfile` me `isSubscribed` ka logic kya hai?**
`$cond` ke andar `$in: [req.user?._id, "$subscribers.subscriber"]` — agar current user id subscribers ke subscriber list me hai to `true` warna `false`. `$size` se subscribers aur subscribing channels ki count banti hai. (`req.user._id` direct use hone se type comparison ka issue code me hai.)

**Q61. Agar `verifyJwt` me `next()` hata diya jaye to kya hoga (current code context me)?**
`next()` hi request ko controller tak le jaata hai. Bina `next()` ke, response bhi nahi bheja gaya aur controller bhi nahi chalega — request hang ho jayegi. Isliye middleware successful auth ke baad `next()` call karta hai.

**Q62. Multer route `/register` par 5 avatar files bheji jaayen to kya hoga?**
`upload.fields` me avatar ke liye `maxCount: 4` set hai, isliye 5th file par `MulterError` (`LIMIT_UNEXPECTED_FILE` type) aayega → global error handler 400 JSON deta hai (non-`LIMIT_UNEXPECTED_FIELD` hone par `err.message`). 4 files tak allowed hain lekin controller sirf `req.files.avatar[0]` use karta hai.

**Q63. Agar request `/api/users/unknown` par aaye to kya hota hai?**
Koi matching route nahi milta aur koi catch-all 404 middleware nahi hai; Express default 404 handling response deti hai. Global error handler sirf errors ke liye hai, unmatched route ke liye nahi.

**Q64. `src/controller/comment.js` ko import karne par kya hoga?**
Usme `Comment` do baar import hai (ek `../models/comment.model.js` se jo path exist nahi karta, aur ek `../model/comment.js` se). Duplicate declaration/module resolution error ki wajah se file load nahi hogi (SyntaxError). Abhi app chalta hai kyunki koi file ise import nahi karti.

**Q65. Ye project abhi kaunse features live nahi hain (code ke hisaab se)?**
Video endpoints/controllers wired nahi (`vidio_controller.js` unused), tweet update/delete routes nahi (`controller/tweet.js` unused), video comments broken/unwired, playlists empty/unwired, likes ka controller nahi, subscribe/unsubscribe endpoint nahi (subscription model only), watchHistory write endpoint nahi, public/global tweet feed nahi (live `/tweets` self-only hai), aur channel profile route as-written error karta hai.

---

**Document End** — Ye guide repository ke current code par based hai; koi file modify nahi ki gayi, sirf `project.md` document analyze karke banaya gaya hai.





