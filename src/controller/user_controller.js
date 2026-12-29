import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { User } from "../model/usermodel.js";
import { Tweet } from "../model/tweets.js";
import { Comment } from "../model/comment.js";
import { deleteFromCloudinary, uploadCloudinary } from "../utils/cloudinary.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import crypto from "crypto";
import fs from "fs";

const POST_IMAGE_MAX_BYTES = 20 * 1024 * 1024;
const POST_VIDEO_MAX_BYTES = 100 * 1024 * 1024;

function removeTempFile(filePath) {
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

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

function getAuthCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
  };
}

// Object.fromEntries() -it convert into array to object .
//Object.entries - object convert into array 
// req.body - it is object that can be store the value sent by client storw themselves .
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

  const normalizedUsername = username.toLowerCase();
  const normalizedEmail = email.toLowerCase();

  const existingUser = await User.findOne({
    $or: [{ username: normalizedUsername }, { email: normalizedEmail }],
  });

  if (existingUser) {
    throw new ApiError(
      409,
      "An account with this email or username already exists"
    );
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
    username: normalizedUsername,
    email: normalizedEmail,
    password,
    avatar: avatarUpload.url,
    coverImage: coverImageUpload?.url || "",
  });

  const createdUser = await User.findById(user._id).select(
    "-password -refreshToken"
  );

  if (!createdUser) {
    throw new ApiError(500, "Something went wrong while creating user");
  }

  return res
    .status(201)
    .json(new ApiResponse(201, createdUser, "User registered successfully"));
});

const loginUser = asyncHandler(async (req, res) => {
  const { email, username, password } = req.body;

  if ((!username && !email) || !password) {
    throw new ApiError(400, "Username or email and password are required");
  }

  const user = await User.findOne({
    $or: [{ username }, { email }],
  });

  if (!user) {
    throw new ApiError(404, "User does not exist");
  }

  const isPasswordValid = await user.isPasswordCorrect(password);

  if (!isPasswordValid) {
    throw new ApiError(401, "Password is incorrect");
  }

  const { accesstoken, refreshToken } =
    await generateAccessTokenandRefreshToken(user._id);

  const loggedInUser = await User.findById(user._id).select(
    "-password -refreshToken"
  );

  const options = getAuthCookieOptions();

  return res
    .status(200)
    .cookie("accessToken", accesstoken, options)
    .cookie("refreshToken", refreshToken, options)
    .json(
      new ApiResponse(
        200,
        {
          user: loggedInUser,
          accesstoken,
          refreshToken,
        },
        "User logged in successfully"
      )
    );
});

// unset - it can main used to delete the value .
const logout = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(
    req.user._id,
    {
      $unset: {
        refreshToken: 1,
      },
    },
    { new: true }
  );

  const options = getAuthCookieOptions();

  return res
    .status(200)
    .clearCookie("accessToken", options)
    .clearCookie("refreshToken", options)
    .json(new ApiResponse(200, {}, "User logged out"));
});

const refreshAceessToken = asyncHandler(async (req, res) => {
  // Prefer an explicitly supplied token over the cookie so a stale cookie
  // cannot override the freshly rotated token held by the client.
  const incomingRefreshToken =
    req.body?.refreshToken || req.cookies?.refreshToken;

  if (!incomingRefreshToken) {
    throw new ApiError(401, "Unauthorized request");
  }

  let decodedToken;
  try {
    decodedToken = jwt.verify(
      incomingRefreshToken,
      process.env.REFRESH_TOKEN_SECRET
    );
  } catch (error) {
    throw new ApiError(401, error?.message || "Invalid refresh token");
  }

  const user = await User.findById(decodedToken?._id);

  if (!user) {
    throw new ApiError(401, "Invalid refresh token");
  }

  if (incomingRefreshToken !== user?.refreshToken) {
    throw new ApiError(401, "Refresh token is expired");
  }

  // Issue a fresh access token and keep the stored refresh token unchanged.
  // Rotating it here breaks concurrent refreshes (for example multiple tabs):
  // the first call replaces the DB value before the other calls compare it.
  const accesstoken = user.generateAccessToken();
  const options = getAuthCookieOptions();

  return res
    .status(200)
    .cookie("accessToken", accesstoken, options)
    .cookie("refreshToken", incomingRefreshToken, options)
    .json(
      new ApiResponse(
        200,
        { accesstoken, refreshToken: incomingRefreshToken },
        "Access token refreshed successfully"
      )
    );
});

const forgotPassword = asyncHandler(async (req, res) => {
  const email = req.body?.email?.trim().toLowerCase();

  if (!email) {
    throw new ApiError(400, "Email is required");
  }

  const user = await User.findOne({ email });
  const genericMessage =
    "If an account exists for this email, a password reset token has been generated.";

  if (!user) {
    return res.status(200).json(new ApiResponse(200, {}, genericMessage));
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const hashedToken = crypto
    .createHash("sha256")
    .update(rawToken)
    .digest("hex");

  user.resetPasswordToken = hashedToken;
  user.resetPasswordExpiry = new Date(Date.now() + 15 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  const isDev = process.env.NODE_ENV !== "production";
  if (isDev) {
    console.log(`[DEV] Password reset token for ${email}: ${rawToken}`);
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        isDev ? { resetToken: rawToken, expiresInMinutes: 15 } : {},
        genericMessage
      )
    );
});

const resetPassword = asyncHandler(async (req, res) => {
  const token = req.body?.token?.trim();
  const newPassword = req.body?.newPassword;

  if (!token || !newPassword) {
    throw new ApiError(400, "Reset token and new password are required");
  }

  if (newPassword.length < 6) {
    throw new ApiError(400, "New password must be at least 6 characters");
  }

  const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpiry: { $gt: new Date() },
  }).select("+resetPasswordToken +resetPasswordExpiry");

  if (!user) {
    throw new ApiError(400, "Reset token is invalid or has expired");
  }

  user.password = newPassword;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpiry = undefined;
  user.refreshToken = undefined;
  await user.save({ validateBeforeSave: false });

  const options = getAuthCookieOptions();

  return res
    .status(200)
    .clearCookie("accessToken", options)
    .clearCookie("refreshToken", options)
    .json(
      new ApiResponse(
        200,
        {},
        "Password reset successfully. Please sign in with your new password."
      )
    );
});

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

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Password changed successfully"));
});

const getcurrentUser = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(new ApiResponse(200, req.user, "Current user fetched successfully"));
});

const updateAccountDetails = asyncHandler(async (req, res) => {
  const { fullname, email } = req.body;

  if (!fullname || !email) {
    throw new ApiError(400, "Fullname and email are required");
  }

  const user = await User.findByIdAndUpdate(
    req.user?._id,
    {
      $set: {
        fullname,
        email,
      },
    },
    { new: true }
  ).select("-password -refreshToken");

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, user, "Account details updated successfully"));
});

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
    {
      $set: {
        avatar: avatarUpload.url,
      },
    },
    { new: true }
  ).select("-password -refreshToken");

  return res
    .status(200)
    .json(new ApiResponse(200, updatedUser, "Avatar updated successfully"));
});

const updateUserCoverAvatar = asyncHandler(async (req, res) => {
  const coverLocalImage =
    req.file?.path ||
    req.files?.avatar?.[0]?.path ||
    req.files?.coverImage?.[0]?.path;

  if (!coverLocalImage) {
    throw new ApiError(400, "Cover avatar file is missing");
  }

  const user = await User.findById(req.user?._id).select("coverImage");

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  if (user.coverImage) {
    await deleteFromCloudinary(user.coverImage);
  }

  const coverImage = await uploadCloudinary(coverLocalImage);

  if (!coverImage?.url) {
    throw new ApiError(400, "Error uploading the cover image");
  }

  const updatedUser = await User.findByIdAndUpdate(
    req.user?._id,
    {
      $set: {
        coverImage: coverImage.url,
      },
    },
    { new: true }
  ).select("-password -refreshToken");

  return res
    .status(200)
    .json(
      new ApiResponse(200, updatedUser, "Cover image updated successfully")
    );
});

const getUserChannelProfile = asyncHandler(async (req, res) => {
  const { username } = req.params;

  if (!username) {
    throw new ApiError(400, "Username is missing");
  }

  const channel = await User.aggregate([
    {
      $match: {
        username: username.toLowerCase(),
      },
    },
    {
      $lookup: {
        from: "subscription",
        localField: "_id",
        foreignField: "channel",
        as: "subscribers",
      },
    },
    {
      $lookup: {
        from: "subscription",
        localField: "_id",
        foreignField: "subscriber",
        as: "subscribersTo",
      },
    },
    {
      $addFields: {
        subscribersCount: {
          $size: "$subscribers",
        },
        channelsSubscribeToCount: {
          $size: "$subscribersTo",
        },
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
        username: 1,
        fullname: 1,
        email: 1,
        avatar: 1,
        coverImage: 1,
        subscribersCount: 1,
        channelsSubscribeToCount: 1,
        isSubscribed: 1,
      },
    },
  ]);

  if (!channel?.length) {
    throw new ApiError(404, "Channel does not exist");
  }

  return res
    .status(200)
    .json(
      new ApiResponse(200, channel[0], "Channel profile fetched successfully")
    );
});

const getWatchHistory = asyncHandler(async (req, res) => {
  const user = await User.aggregate([
    {
      $match: {
        _id: new mongoose.Types.ObjectId(req.user._id),
      },
    },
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
              pipeline: [
                {
                  $project: {
                    fullname: 1,
                    username: 1,
                    avatar: 1,
                  },
                },
              ],
            },
          },
          {
            $unwind: "$owner",
          },
        ],
      },
    },
    {
      $project: {
        _id: 0,
        watchHistory: 1,
      },
    },
  ]);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        user[0]?.watchHistory || [],
        "Watch history fetched successfully"
      )
    );
});

const createTweet = asyncHandler(async (req, res) => {
  const content = req.body?.content?.trim() || "";
  const imageFile = req.files?.image?.[0];
  const videoFile = req.files?.video?.[0];

  if (!content && !imageFile?.path && !videoFile?.path) {
    throw new ApiError(400, "Post text, an image, or a video is required");
  }

  if (imageFile && imageFile.size > POST_IMAGE_MAX_BYTES) {
    removeTempFile(imageFile.path);
    removeTempFile(videoFile?.path);
    throw new ApiError(400, "Post image must be 20 MB or smaller");
  }

  if (videoFile && videoFile.size > POST_VIDEO_MAX_BYTES) {
    removeTempFile(imageFile?.path);
    removeTempFile(videoFile.path);
    throw new ApiError(400, "Post video must be 100 MB or smaller");
  }

  let imageUrl = "";
  if (imageFile?.path) {
    const uploadedImage = await uploadCloudinary(imageFile.path);
    if (!uploadedImage?.url) {
      removeTempFile(videoFile?.path);
      throw new ApiError(400, "Post image upload failed");
    }
    imageUrl = uploadedImage.url;
  }

  let videoUrl = "";
  let videoThumbnail = "";
  if (videoFile?.path) {
    const uploadedVideo = await uploadCloudinary(videoFile.path, "video");
    if (!uploadedVideo?.url) {
      if (imageUrl) {
        await deleteFromCloudinary(imageUrl);
      }
      throw new ApiError(400, "Post video upload failed");
    }
    videoUrl = uploadedVideo.url;
    videoThumbnail = uploadedVideo.thumbnail_url || "";
  }

  const tweet = await Tweet.create({
    content,
    image: imageUrl,
    video: videoUrl,
    videoThumbnail,
    owner: req.user._id,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, tweet, "Tweet created successfully"));
});

const getUserTweets = asyncHandler(async (req, res) => {
  const tweets = await Tweet.find({ owner: req.user._id })
    .populate("owner", "username fullname avatar")
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(new ApiResponse(200, tweets, "Tweets fetched successfully"));
});

const getAllTweets = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);

  const tweets = await Tweet.find()
    .populate("owner", "username fullname avatar")
    .sort({ createdAt: -1 })
    .limit(limit);

  return res
    .status(200)
    .json(new ApiResponse(200, tweets, "Posts fetched successfully"));
});

const updateTweet = asyncHandler(async (req, res) => {
  const { tweetId } = req.params;

  if (!mongoose.isValidObjectId(tweetId)) {
    throw new ApiError(400, "Invalid tweet id");
  }

  const tweet = await Tweet.findById(tweetId);

  if (!tweet) {
    throw new ApiError(404, "Tweet not found");
  }

  if (tweet.owner?.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "You can only edit your own posts");
  }

  const hasContentField = req.body?.content !== undefined;
  const nextContent = hasContentField
    ? String(req.body.content || "").trim()
    : tweet.content || "";
  const removeImage =
    req.body?.removeImage === true || req.body?.removeImage === "true";
  const removeVideo =
    req.body?.removeVideo === true || req.body?.removeVideo === "true";
  const imageFile = req.files?.image?.[0];
  const videoFile = req.files?.video?.[0];

  if (imageFile && imageFile.size > POST_IMAGE_MAX_BYTES) {
    removeTempFile(imageFile.path);
    removeTempFile(videoFile?.path);
    throw new ApiError(400, "Post image must be 20 MB or smaller");
  }

  if (videoFile && videoFile.size > POST_VIDEO_MAX_BYTES) {
    removeTempFile(imageFile?.path);
    removeTempFile(videoFile.path);
    throw new ApiError(400, "Post video must be 100 MB or smaller");
  }

  const finalImageWillExist = imageFile?.path
    ? true
    : removeImage
      ? false
      : Boolean(tweet.image);
  const finalVideoWillExist = videoFile?.path
    ? true
    : removeVideo
      ? false
      : Boolean(tweet.video);

  if (!nextContent && !finalImageWillExist && !finalVideoWillExist) {
    removeTempFile(imageFile?.path);
    removeTempFile(videoFile?.path);
    throw new ApiError(400, "Post must keep text, an image, or a video");
  }

  let uploadedImage = null;
  if (imageFile?.path) {
    uploadedImage = await uploadCloudinary(imageFile.path);
    if (!uploadedImage?.url) {
      removeTempFile(videoFile?.path);
      throw new ApiError(400, "Post image upload failed");
    }
  }

  let uploadedVideo = null;
  if (videoFile?.path) {
    uploadedVideo = await uploadCloudinary(videoFile.path, "video");
    if (!uploadedVideo?.url) {
      if (uploadedImage?.url) {
        await deleteFromCloudinary(uploadedImage.url);
      }
      throw new ApiError(400, "Post video upload failed");
    }
  }

  let nextImage = tweet.image || "";
  if (uploadedImage) {
    if (tweet.image) {
      await deleteFromCloudinary(tweet.image);
    }
    nextImage = uploadedImage.url;
  } else if (removeImage) {
    if (tweet.image) {
      await deleteFromCloudinary(tweet.image);
    }
    nextImage = "";
  }

  let nextVideo = tweet.video || "";
  let nextVideoThumbnail = tweet.videoThumbnail || "";
  if (uploadedVideo) {
    if (tweet.video) {
      await deleteFromCloudinary(tweet.video, "video");
    }
    nextVideo = uploadedVideo.url;
    nextVideoThumbnail = uploadedVideo.thumbnail_url || "";
  } else if (removeVideo) {
    if (tweet.video) {
      await deleteFromCloudinary(tweet.video, "video");
    }
    nextVideo = "";
    nextVideoThumbnail = "";
  }

  tweet.content = nextContent;
  tweet.image = nextImage;
  tweet.video = nextVideo;
  tweet.videoThumbnail = nextVideoThumbnail;
  await tweet.save();

  const updatedTweet = await Tweet.findById(tweet._id).populate(
    "owner",
    "username fullname avatar"
  );

  return res
    .status(200)
    .json(new ApiResponse(200, updatedTweet, "Tweet updated successfully"));
});

const deleteTweet = asyncHandler(async (req, res) => {
  const { tweetId } = req.params;

  if (!mongoose.isValidObjectId(tweetId)) {
    throw new ApiError(400, "Invalid tweet id");
  }

  const tweet = await Tweet.findById(tweetId);

  if (!tweet) {
    throw new ApiError(404, "Tweet not found");
  }

  if (tweet.owner?.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "You can only delete your own posts");
  }

  if (tweet.image) {
    await deleteFromCloudinary(tweet.image);
  }

  if (tweet.video) {
    await deleteFromCloudinary(tweet.video, "video");
  }

  await Comment.deleteMany({ tweet: tweet._id });
  await Tweet.findByIdAndDelete(tweet._id);

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Tweet deleted successfully"));
});

const toggleTweetLike = asyncHandler(async (req, res) => {
  const { tweetId } = req.params;

  if (!mongoose.isValidObjectId(tweetId)) {
    throw new ApiError(400, "Invalid tweet id");
  }

  const tweet = await Tweet.findById(tweetId);

  if (!tweet) {
    throw new ApiError(404, "Tweet not found");
  }

  if (!Array.isArray(tweet.likes)) {
    tweet.likes = [];
  }

  const userId = req.user._id;
  const alreadyLiked = tweet.likes.some(
    (id) => id.toString() === userId.toString()
  );

  if (alreadyLiked) {
    tweet.likes = tweet.likes.filter(
      (id) => id.toString() !== userId.toString()
    );
  } else {
    tweet.likes.push(userId);
  }

  await tweet.save();

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        liked: !alreadyLiked,
        likesCount: tweet.likes.length,
        likes: tweet.likes,
      },
      alreadyLiked ? "Post unliked" : "Post liked"
    )
  );
});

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

  return res
    .status(201)
    .json(
      new ApiResponse(201, populatedComment, "Comment created successfully")
    );
});

const getComment = asyncHandler(async (req, res) => {
  const { tweetId } = req.query;

  if (!tweetId) {
    throw new ApiError(400, "Tweet id is required");
  }

  const comments = await Comment.find({ tweet: tweetId })
    .populate("owner", "username fullname avatar")
    .sort({ createdAt: -1 });

  return res
    .status(200)
    .json(new ApiResponse(200, comments, "Comments fetched successfully"));
});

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

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Comment deleted successfully"));
});

export {
  registerUser,
  loginUser,
  logout,
  refreshAceessToken,
  forgotPassword,
  resetPassword,
  changeCurrentPassword,
  getcurrentUser,
  updateAccountDetails,
  updateUserAvatar,
  updateUserCoverAvatar,
  getUserChannelProfile,
  getWatchHistory,
  createTweet,
  getUserTweets,
  getAllTweets,
  updateTweet,
  deleteTweet,
  toggleTweetLike,
  createComment,
  getComment,
  deleteComment,
};
