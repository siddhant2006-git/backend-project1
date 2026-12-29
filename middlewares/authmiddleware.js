import { asyncHandler } from "../src/utils/asyncHandler.js";
import { ApiError } from "../src/utils/ApiError.js";
import jwt from "jsonwebtoken";
import { User } from "../src/model/usermodel.js";

// working of next- next can be used to pass the route next controller validation 
export const verifyJwt = asyncHandler(async (req, res, next) => {
  try {
    // An explicit Authorization header wins over the cookie, so a freshly
    // refreshed in-memory token is not shadowed by an expired cookie.

    // bearer - it can make to help tranfer the accesstoken from the browers with refrence of cookie .
    const token =
      req.header("Authorization")?.replace(/^Bearer\s+/i, "") ||
      req.cookies?.accessToken;

    if (!token) {
      throw new ApiError(401, "unauthorised request ");
    }

    // decode - to translate and interprate something to understand themselves
    const decodeToken = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);

    const user = await User.findById(decodeToken?._id).select(
      "-password -refreshToken"
    );

    if (!user) {
      // next vidio :discuss about frontend
      throw new ApiError(401, "invalid access token ");
    }

    req.user = user;
    next();
  } catch (error) {
    throw new ApiError(401, error?.message || "invalid access token");
  }
});
