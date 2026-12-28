import { Router } from "express";
import {
  loginUser,
  logout,
  registerUser,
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
} from "../controller/user_controller.js";
import {
  getAllVideos,
  publishAVideo,
  getVideoById,
} from "../controller/vidio_controller.js";
import { upload } from "../../middlewares/multers_middleware.js";
import { verifyJwt } from "../../middlewares/authmiddleware.js";

const router = Router();

const postMediaUpload = upload.fields([
  { name: "image", maxCount: 1 },
  { name: "video", maxCount: 1 },
]);

router.route("/register").post(
  upload.fields([
    {
      name: "avatar",
      maxCount: 4,
    },
    {
      name: "coverImage",
      maxCount: 1,
    },
  ]),
  registerUser
);

router.route("/login").post(loginUser);
router.route("/logout").post(verifyJwt, logout);
router.route("/refresh-token").post(refreshAceessToken);
router.route("/forgot-password").post(forgotPassword);
router.route("/reset-password").post(resetPassword);
router.route("/change-password").post(verifyJwt, changeCurrentPassword);
router.route("/current-user").get(verifyJwt, getcurrentUser);
router.route("/update-account").patch(verifyJwt, updateAccountDetails);
router
  .route("/avatar")
  .patch(verifyJwt, upload.single("avatar"), updateUserAvatar);
router
  .route("/cover-image")
  .patch(verifyJwt, upload.single("coverImage"), updateUserCoverAvatar);
router.route("/create-tweets").post(verifyJwt, postMediaUpload, createTweet);
router.route("/tweets").get(verifyJwt, getUserTweets);
router
  .route("/tweets/:tweetId")
  .patch(verifyJwt, postMediaUpload, updateTweet)
  .delete(verifyJwt, deleteTweet);
router.route("/tweets/:tweetId/like").post(verifyJwt, toggleTweetLike);
router.route("/feed").get(verifyJwt, getAllTweets);
router.route("/c/:username").get(verifyJwt, getUserChannelProfile);
router.route("/watch-history").get(verifyJwt, getWatchHistory);
router
  .route("/comment-message")
  .post(verifyJwt, createComment)
  .get(verifyJwt, getComment);
router.route("/comment-message/:commentId").delete(verifyJwt, deleteComment);
router
  .route("/videos")
  .get(verifyJwt, getAllVideos)
  .post(verifyJwt, upload.single("videoFile"), publishAVideo);
router.route("/videos/:videoId").get(verifyJwt, getVideoById);

export default router;
