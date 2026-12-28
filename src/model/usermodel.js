import mongoose, { Schema } from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";

const userSchema = new Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    fullname: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    avatar: {
      type: String,
      required: true,
    },
    coverImage: {
      type: String,
    },
    watchHistory: [
      {
        type: Schema.Types.ObjectId,
        ref: "Video",
      },
    ],
    password: {
      type: String,
      required: true,
    },
    refreshToken: {
      type: String,
    },
    resetPasswordToken: {
      type: String,
      select: false,
    },
    resetPasswordExpiry: {
      type: Date,
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

/*

pre-save hook as async function (next) but still called next(). Mongoose treats an async middleware function as promise-based and never supplies a next callback so next was undefined, and every User.create()/.save() threw next is not a function → 500. Fixed by dropping the callback pattern and just returning from the async function.

*/

userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.isPasswordCorrect = async function (password) {
  return await bcrypt.compare(password, this.password);
};

const EXPIRY_UNITS = {
  s: "s",
  sec: "s",
  secs: "s",
  second: "s",
  seconds: "s",
  m: "m",
  min: "m",
  mins: "m",
  mim: "m",
  minute: "m",
  minutes: "m",
  h: "h",
  hr: "h",
  hrs: "h",
  hour: "h",
  hours: "h",
  d: "d",
  day: "d",
  days: "d",
  w: "w",
  week: "w",
  weeks: "w",
  y: "y",
  yr: "y",
  yrs: "y",
  year: "y",
  years: "y",
};

// jsonwebtoken rejects values like "15mim" or "15 minutes" with a 500 error.
// Normalise common spellings and fall back to a safe default instead of crashing.
function normalizeExpiry(value, fallback, name) {
  if (value === undefined || value === null || String(value).trim() === "") {
    return fallback;
  }

  const compact = String(value).trim().toLowerCase().replace(/\s+/g, "");

  if (/^\d+$/.test(compact)) {
    return Number(compact);
  }

  const match = compact.match(/^(\d+(?:\.\d+)?)([a-z]+)$/);
  if (match && EXPIRY_UNITS[match[2]]) {
    return `${match[1]}${EXPIRY_UNITS[match[2]]}`;
  }

  console.warn(`Invalid ${name}="${value}". Falling back to "${fallback}".`);
  return fallback;
}

userSchema.methods.generateAccessToken = function () {
  return jwt.sign(
    {
      _id: this._id,
      email: this.email,
      username: this.username,
    },
    process.env.ACCESS_TOKEN_SECRET,
    {
      expiresIn: normalizeExpiry(
        process.env.ACCESS_TOKEN_EXPIRY,
        "15m",
        "ACCESS_TOKEN_EXPIRY"
      ),
    }
  );
};

// jwt.sign - to make the the refresh token and accesstoken to generate them .

userSchema.methods.generateRefreshToken = function () {
  return jwt.sign(
    {
      _id: this._id,
    },
    process.env.REFRESH_TOKEN_SECRET,
    {
      expiresIn: normalizeExpiry(
        process.env.REFRESH_TOKEN_EXPIRY,
        "10d",
        "REFRESH_TOKEN_EXPIRY"
      ),
    }
  );
};

export const User = mongoose.model("User", userSchema);
