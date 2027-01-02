import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { getAuthCookieOptions } from "../services/session_service.js";

export function createAuthController(authService) {
  const checkEmail = asyncHandler(async (req, res) => {
    const { email } = req.body;
    const exists = await authService.checkEmailExists(email);

    return res
      .status(200)
      .json(
        new ApiResponse(
          200,
          { email, exists },
          exists ? "Email is already registered" : "Email is not registered"
        )
      );
  });

  const sendOtp = asyncHandler(async (req, res) => {
    const { email } = req.body;
    const result = await authService.sendOtp(email);

    return res
      .status(200)
      .json(new ApiResponse(200, result, "OTP sent to your email"));
  });

  const verifyOtp = asyncHandler(async (req, res) => {
    const { email, otp } = req.body;
    const { user, accesstoken, refreshToken } = await authService.verifyOtp(
      email,
      otp
    );
    const options = getAuthCookieOptions();

    return res
      .status(200)
      .cookie("accessToken", accesstoken, options)
      .cookie("refreshToken", refreshToken, options)
      .json(
        new ApiResponse(
          200,
          { user, accesstoken, refreshToken },
          "Signed in successfully"
        )
      );
  });

  return { checkEmail, sendOtp, verifyOtp };
}
