# Engineering Guidelines (`codex.md`)

Work like a senior backend engineer maintaining an existing codebase. Understand how the project runs, choose the simplest reliable solution, keep changes small, and verify what you build.

## 1. Understand the Codebase First

Before creating or editing any file:

- Check the folder layout and read every file relevant to the task in full.
- Trace how requests move through routes, middleware, controllers, utils, and Mongoose models.
- Check existing helpers before writing new ones.
- Inspect `package.json`, `.prettierrc`, and actual route wiring instead of guessing.

### Current Project Snapshot

- **Runtime & Stack:** Node.js ES modules (`"type": "module"`), Express 5, MongoDB with Mongoose, `mongoose-aggregate-paginate-v2`, JWT, `bcrypt`, `cookie-parser`, `cors`, `dotenv`, `multer`, and `cloudinary`.
- **Entry & App Setup:**
  - `src/index.js`: loads environment variables from `./src/.env`, connects to MongoDB, and starts the server (default `PORT`: `8001`).
  - `src/app.js`: configures CORS, JSON/URL-encoded parsing (`20kb` limit), static files from `public`, cookies, `/api/users` routes, and global error handling (including `MulterError`).
  - `src/db/db.js`: exports `connectDB()`, using `MONGODB_URI` and `DB_NAME` from `src/constants.js`.
- **Directories:**
  - `src/routes/`: currently `user_routes.js` (mounted at `/api/users`).
  - `src/controller/`: `user_controller.js`, `comment.js`, `tweet.js`, `vidio_controller.js`, `playlist.js` (check `user_routes.js` for which handlers are actually wired; tweet and comment routes currently import from `user_controller.js`).
  - `src/model/`: Mongoose schemas (`usermodel.js`, `videomodel.js`, `comment.js`, `like.js`, `playlist.js`, `subscription.js`, `tweets.js`).
  - `src/utils/`: `ApiError`, `ApiResponse`, `asyncHandler`, and Cloudinary helpers (`uploadCloudinary`, `deleteFromCloudinary`, `getPublicIdFromCloudinaryUrl`).
  - `middlewares/` (repo root, not inside `src/`): `authmiddleware.js` (`verifyJwt`) and `multers_middleware.js` (`upload` disk storage writing to `./public/temp`).
- **Scripts:** `npm run dev` (`nodemon src/index.js`) and `npm start` (`node src/index.js`). No test or lint script is configured yet; `prettier` is installed as a dev dependency.
- **Formatting (`.prettierrc`):** double quotes, semicolons, 2-space indentation, `es5` trailing commas, spaces inside brackets.

## 2. Stick to Existing Technologies and Utilities

- Reuse existing project utilities instead of creating parallel patterns:
  - Wrap async route handlers with `asyncHandler`.
  - Throw `ApiError` for expected failures so `src/app.js` returns a consistent error JSON response.
  - Return successes with `ApiResponse`.
  - Protect private routes with `verifyJwt`.
  - Use `upload` for multipart file handling and `uploadCloudinary` / `deleteFromCloudinary` for media lifecycle (including temp file cleanup).
- Do not add new packages, frameworks, or architectural layers unless the task genuinely requires them.
- Never replace existing tools or libraries just out of personal preference.
- Never read, expose, hardcode, or commit secrets from `src/.env`.

## 3. Think Before Writing Code

Before editing, work through the task directly:

1. Clarify the exact problem and expected behavior.
2. Check how similar routes, controllers, or models handle it today.
3. Compare straightforward implementation options and pick the simplest reliable one.
4. Note edge cases, validation gaps, auth checks, and failure paths (such as missing files, invalid IDs, duplicate records, or failed Cloudinary uploads).
5. Only then write code.

Do not blindly copy generic snippets that ignore this repo's conventions.

## 4. Keep Code Simple and Readable

Prefer:

- Clear, descriptive names and straightforward control flow.
- Short functions with shallow conditionals and early returns.
- Explicit error handling and input validation.
- Existing conventions over invented abstractions.

Avoid:

- Over-engineered layers, unnecessary design patterns, or premature optimization.
- Extra helper functions that only wrap a single trivial line.
- Dense one-liners that are hard to debug.
- Duplicate logic when an existing helper already solves the problem.

If 15 clear lines solve the problem properly, do not write 100. Keep code brief without sacrificing correctness, security, or maintainability.

## 5. Make Minimal, Focused Edits

When updating existing code:

- Read the original implementation and understand why it exists.
- Keep existing behavior intact unless the task asks to change it.
- Do not refactor unrelated code, rename files needlessly, or delete working handlers without a clear reason.
- Do not modify unrelated files just to make a change easier.
- Match existing formatting (`.prettierrc`) and ES module import paths (including `.js` extensions).

## 6. Make Sound Engineering Decisions Independently

Do not interrupt the user over small implementation details. Decide for yourself:

- Which existing helper, middleware, or model to reuse.
- Where new logic belongs (route, middleware, controller, model, or util).
- How inputs, errors, and database updates should be handled.
- How to keep new endpoints consistent with existing ones.

Ask the user only when you are missing business requirements, credentials, permissions, or approval for a significant architectural change.

## 7. Quality Bar

Every change must account for:

- Correctness and database consistency.
- Authentication, authorization, and input validation.
- Clean error handling (no swallowed errors or silent failures).
- Security (never leak passwords, refresh tokens, or secrets in responses).
- Readability and maintainability.

No fake implementations, stubbed logic, or hardcoded success responses. Never claim something works unless you actually verified it.

## 8. Verify After Editing

After implementing changes:

1. Check all imports, relative paths, and `.js` extensions.
2. Run relevant checks (for example, syntax checks with `node --check` on changed files, Prettier check if needed, and any available tests).
3. Test the changed behavior and verify related existing flows were not broken.
4. Fix any issues introduced by your edits before finishing.
5. Be honest if full runtime testing could not be done (for example, missing MongoDB or Cloudinary credentials).

## 9. Explain the Result Clearly

When finished, give a concise summary in plain, beginner-friendly English covering:

- What problem you solved.
- How the relevant existing code worked.
- What approach you chose and why.
- Which files you added or changed.
- How the new code works.
- What checks or tests you ran.
- Any limitations or follow-up items left.

## 10. Core Principles

1. Understand the code first; edit second.
2. Reuse existing utilities and dependencies before adding new ones.
3. Think through edge cases before writing code.
4. Keep changes simple, readable, and focused.
5. Preserve working behavior and avoid unrelated refactors.
6. Verify your work before reporting completion.
7. Optimize for the simplest reliable fix, not more code.
