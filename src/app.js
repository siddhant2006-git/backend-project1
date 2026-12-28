import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { MulterError } from "multer";
import userRouter from "./routes/user_routes.js";

const app = express();

const DEFAULT_ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
  "http://localhost:8001",
  "http://127.0.0.1:8001",
];

function getAllowedOrigins() {
  const configured = (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS;
}

app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin / server-to-server requests with no Origin header.
      if (!origin) {
        return callback(null, true);
      }

      const allowedOrigins = getAllowedOrigins();
      if (allowedOrigins.includes(origin) || allowedOrigins.includes("*")) {
        return callback(null, origin);
      }

      return callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: true, limit: "20kb" }));
app.use(express.static("public"));
app.use(cookieParser());

app.use("/api/users", userRouter);

app.use((err, req, res, next) => {
  if (err instanceof MulterError) {
    const message =
      err.code === "LIMIT_UNEXPECTED_FIELD"
        ? `Unexpected file field "${err.field}". Expected "avatar", "coverImage", "videoFile", "image", or "video".`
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

export { app };
